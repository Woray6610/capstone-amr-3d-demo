import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './style.css';

import { CAMERAS, COLORS, TIMING } from './config/simulationConfig.js';
import { KITTING_CAMERAS, KITTING_PRESET } from './config/kittingConfig.js';
import { STATION_A_CAMERAS, STATION_A_META } from './config/stationAConfig.js';
import {
  ORDER_PICK_CAMERAS,
  ORDER_PICK_CONFIG,
  ORDER_PICK_META,
} from './config/orderPickConfig.js';
import {
  WAREHOUSE_CAMERAS,
  WAREHOUSE_META,
} from './config/warehouseConfig.js';
import { createMaterials } from './scene/materials.js';
import { buildEnvironment } from './scene/environment.js';
import { createAMR } from './scene/vehicles.js';
import { createRobotArm } from './scene/robotArm.js';
import { createBasket } from './scene/basket.js';
import { buildKittingScene } from './scene/kittingScene.js';
import { buildStationAScene } from './scene/stationAScene.js';
import { buildOrderPickScene } from './scene/orderPickScene.js';
import { buildWarehouseScene } from './scene/warehouseScene.js';
import { evaluateSimulation } from './animation/timeline.js';
import {
  evaluateKittingSimulation,
  getKittingTotalDuration,
} from './animation/kittingTimeline.js';
import {
  evaluateStationASimulation,
  getStationATotalDuration,
} from './animation/stationATimeline.js';
import {
  evaluateOrderPickSimulation,
  getOrderPickTotalDuration,
} from './animation/orderPickTimeline.js';
import {
  evaluateWarehouseSimulation,
  getWarehouseTotalDuration,
} from './animation/warehouseTimeline.js';
import {
  DIRECTOR_EXTRA_CAMERAS,
  selectDirectorShot,
  formatPresentBanner,
} from './animation/presentDirector.js';

// ---------------------------------------------------------------------------
// 1. Renderer, Scene, Camera, Studio Lighting
// ---------------------------------------------------------------------------
const canvas = document.getElementById('scene-canvas');
const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: 'high-performance',
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.background);
scene.fog = new THREE.FogExp2(COLORS.fog, 0.017);

const camera = new THREE.PerspectiveCamera(
  CAMERAS.overview.fov,
  window.innerWidth / window.innerHeight,
  0.1,
  120
);
camera.position.set(...CAMERAS.overview.position);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(...CAMERAS.overview.target);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.screenSpacePanning = true; // Middle/Right drag pans cleanly along Screen X (left/right) & Y (up/down)!
controls.panSpeed = 0.95;
controls.mouseButtons = {
  LEFT: THREE.MOUSE.ROTATE,
  MIDDLE: THREE.MOUSE.PAN,
  RIGHT: THREE.MOUSE.PAN,
};
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 1.4;
controls.maxDistance = 30.0;
controls.update();

// Prevent Windows/Chrome middle-click auto-scroll icon while panning 3D canvas
renderer.domElement.addEventListener('mousedown', (e) => {
  if (e.button === 1) e.preventDefault();
});
renderer.domElement.addEventListener('auxclick', (e) => {
  if (e.button === 1) e.preventDefault();
});

// Studio 3-point + hemisphere illumination matching the dark engineering bench look
const hemiLight = new THREE.HemisphereLight(0x9bc4f0, 0x162235, 0.85);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.05);
keyLight.position.set(-6.5, 14.0, 9.5);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 2;
keyLight.shadow.camera.far = 36;
keyLight.shadow.camera.left = -10;
keyLight.shadow.camera.right = 10;
keyLight.shadow.camera.top = 8;
keyLight.shadow.camera.bottom = -8;
keyLight.shadow.bias = -0.0004;
scene.add(keyLight);

const rimLight = new THREE.DirectionalLight(0x7cc4ff, 1.35);
rimLight.position.set(4.5, 10.5, -10.0);
scene.add(rimLight);

const fillLight = new THREE.DirectionalLight(0xc2dcff, 0.72);
fillLight.position.set(10.0, 6.5, 5.5);
scene.add(fillLight);

// ---------------------------------------------------------------------------
// 2. Build Shared 3D Scene Objects + Kitting & QC Scene Module
// ---------------------------------------------------------------------------
const materials = createMaterials();

const env = buildEnvironment(materials);
scene.add(env.group);

const m1 = createAMR({ id: 'M1', accentMat: materials.amber, mobileArm: true, materials });
const m2 = createAMR({ id: 'M2', accentMat: materials.cyan, mobileArm: false, materials });
const m3 = createAMR({ id: 'M3', accentMat: materials.cyan, mobileArm: false, materials });
scene.add(m1.root, m2.root, m3.root);

const mobileArm = createRobotArm({ name: 'UR_on_M1', materials });
const fixedArmC = createRobotArm({ name: 'UR_at_C', materials });
scene.add(mobileArm.root, fixedArmC.root);

const basket01 = createBasket('B01', materials);
const basket02 = createBasket('B02', materials);
scene.add(basket01.root, basket02.root);

const kittingScene = buildKittingScene(materials);
scene.add(kittingScene.root);

const stationAScene = buildStationAScene(materials);
scene.add(stationAScene.root);

const orderPickScene = buildOrderPickScene(materials);
scene.add(orderPickScene.root);

const warehouseScene = buildWarehouseScene(materials);
scene.add(warehouseScene.root);

// ---------------------------------------------------------------------------
// 3. Smooth Camera Preset Transitions (Unified across all 5 scenes)
// ---------------------------------------------------------------------------
const ALL_CAMERAS = {
  overview: CAMERAS.overview,
  stationB: CAMERAS.stationB,
  stationAKitting: KITTING_CAMERAS.stationAKitting,
  transportOverview: KITTING_CAMERAS.transportOverview,
  stationBHandoff: KITTING_CAMERAS.stationBHandoff,
  stationAOblique: STATION_A_CAMERAS.stationAOblique,
  stationATop: STATION_A_CAMERAS.stationATop,
  stationASide: STATION_A_CAMERAS.stationASide,
  orderOverview: ORDER_PICK_CAMERAS.orderOverview,
  orderPickClose: ORDER_PICK_CAMERAS.orderPickClose,
  orderHandoffClose: ORDER_PICK_CAMERAS.orderHandoffClose,
  orderDeliveryClose: ORDER_PICK_CAMERAS.orderDeliveryClose,
  whOverview: WAREHOUSE_CAMERAS.whOverview,
  whStationAClose: WAREHOUSE_CAMERAS.whStationAClose,
  whSubWarehouseClose: WAREHOUSE_CAMERAS.whSubWarehouseClose,
  ...DIRECTOR_EXTRA_CAMERAS,
};

let activeScene = 'abc'; // 'abc' | 'kitting' | 'stationA' | 'orderPick' | 'warehouse'
let activePreset = 'overview';
let camTransition = null;

// Presentation Mode state (Auto-Tour + Projector Light/Dark Studio)
let presentMode = false;
let autoTourEnabled = true;
let studioTheme = 'dark'; // 'dark' | 'light'
let manualOverrideUntilMs = 0;
let lastDirectorShotId = null;
let lastDirectorShotLabel = 'ภาพรวมระบบ';
let presentEndHoldSec = 0;

function flyCameraTo(presetName, instant = false, duration = 0.75) {
  const preset = ALL_CAMERAS[presetName];
  if (!preset) return;
  activePreset = presetName;
  updateViewButtons();

  const endPos = new THREE.Vector3(...preset.position);
  const endTarget = new THREE.Vector3(...preset.target);

  if (instant) {
    camTransition = null;
    camera.position.copy(endPos);
    controls.target.copy(endTarget);
    camera.fov = preset.fov;
    camera.updateProjectionMatrix();
    controls.update();
    return;
  }

  camTransition = {
    startPos: camera.position.clone(),
    endPos,
    startTarget: controls.target.clone(),
    endTarget,
    startFov: camera.fov,
    endFov: preset.fov,
    elapsed: 0,
    duration,
  };
}

// Cancel camera transition if user manually grabs OrbitControls (and gracefully yield Auto-Tour for 12s)
controls.addEventListener('start', () => {
  camTransition = null;
  if (presentMode && autoTourEnabled) {
    manualOverrideUntilMs = performance.now() + 12000;
    updatePresentShotChip();
  }
});

// ---------------------------------------------------------------------------
// 4. Master Clock, Scene State & UI Bindings
// ---------------------------------------------------------------------------
const ui = {
  sceneTitle: document.getElementById('scene-title'),
  sceneSelector: document.getElementById('scene-selector'),
  simBadge: document.getElementById('sim-badge'),
  btnEnterPresent: document.getElementById('btn-enter-present'),
  btnStorySwap: document.getElementById('btn-story-swap'),
  btnToggleHud: document.getElementById('btn-toggle-hud'),
  btnHudRestore: document.getElementById('btn-hud-restore'),
  presentOverlay: document.getElementById('present-overlay'),
  btnPresentPart1: document.getElementById('btn-present-part1'),
  btnPresentPart2: document.getElementById('btn-present-part2'),
  presentPartBadge: document.getElementById('present-part-badge'),
  presentSceneSelect: document.getElementById('present-scene-select'),
  presentModeSelect: document.getElementById('present-mode-select'),
  btnPresentAutotour: document.getElementById('btn-present-autotour'),
  btnPresentTheme: document.getElementById('btn-present-theme'),
  btnPresentFullscreen: document.getElementById('btn-present-fullscreen'),
  btnExitPresent: document.getElementById('btn-exit-present'),
  presentProgressTrack: document.getElementById('present-progress-track'),
  presentProgressFill: document.getElementById('present-progress-fill'),
  btnPresentPlay: document.getElementById('btn-present-play'),
  btnPresentRestart: document.getElementById('btn-present-restart'),
  btnPresentSpeed: document.getElementById('btn-present-speed'),
  presentShotChip: document.getElementById('present-shot-chip'),
  presentTime: document.getElementById('present-time'),
  presentSubtitle: document.getElementById('present-subtitle'),
  presentKpiPill: document.getElementById('present-kpi-pill'),
  sceneDisclaimer: document.getElementById('scene-disclaimer'),
  legendAbc: document.getElementById('legend-abc'),
  legendKitting: document.getElementById('legend-kitting'),
  legendStationA: document.getElementById('legend-station-a'),
  legendOrderPick: document.getElementById('legend-order-pick'),
  legendWarehouse: document.getElementById('legend-warehouse'),

  viewsAbc: document.getElementById('views-abc'),
  controlsKitting: document.getElementById('controls-kitting'),
  controlsStationA: document.getElementById('controls-station-a'),
  controlsOrderPick: document.getElementById('controls-order-pick'),
  controlsWarehouse: document.getElementById('controls-warehouse'),
  markersAbc: document.getElementById('markers-abc'),
  markersKitting: document.getElementById('markers-kitting'),
  markersStationA: document.getElementById('markers-station-a'),
  markersOrderPick: document.getElementById('markers-order-pick'),
  markersWarehouse: document.getElementById('markers-warehouse'),
  hintShortcuts: document.getElementById('hint-shortcuts'),

  stationAStatusRow: document.getElementById('station-a-status-row'),
  saQcPill: document.getElementById('sa-qc-pill'),
  saSensorPill: document.getElementById('sa-sensor-pill'),
  saArmPill: document.getElementById('sa-arm-pill'),
  opOrdersList: document.getElementById('op-orders-list'),
  whDispatchCard: document.getElementById('wh-dispatch-card'),

  btnOverview: document.getElementById('btn-overview'),
  btnStationB: document.getElementById('btn-station-b'),
  btnBR1: document.getElementById('btn-b-r1'),
  btnBR2: document.getElementById('btn-b-r2'),

  btnKitCamA: document.getElementById('btn-kit-cam-a'),
  btnKitCamOverview: document.getElementById('btn-kit-cam-overview'),
  btnKitCamB: document.getElementById('btn-kit-cam-b'),
  btnOrderA: document.getElementById('btn-order-a'),
  btnOrderB: document.getElementById('btn-order-b'),
  btnFaultNone: document.getElementById('btn-fault-none'),
  btnFaultS3: document.getElementById('btn-fault-s3'),
  chkTransportAmr: document.getElementById('chk-transport-amr'),
  toggleTransportLabel: document.querySelector('label[for="chk-transport-amr"]'),

  btnSaOblique: document.getElementById('btn-sa-oblique'),
  btnSaTop: document.getElementById('btn-sa-top'),
  btnSaSide: document.getElementById('btn-sa-side'),
  btnSaSetA: document.getElementById('btn-sa-set-a'),
  btnSaSetB: document.getElementById('btn-sa-set-b'),
  btnSaFaultNone: document.getElementById('btn-sa-fault-none'),
  btnSaFaultQc: document.getElementById('btn-sa-fault-qc'),
  btnSaFaultArm: document.getElementById('btn-sa-fault-arm'),
  btnSaFaultSensor: document.getElementById('btn-sa-fault-sensor'),

  btnOpOverview: document.getElementById('btn-op-overview'),
  btnOpPick: document.getElementById('btn-op-pick'),
  btnOpHandoff: document.getElementById('btn-op-handoff'),
  btnOpDelivery: document.getElementById('btn-op-delivery'),
  opScenarioSelect: document.getElementById('op-scenario-select'),
  btnOpFaultNone: document.getElementById('btn-op-fault-none'),
  btnOpFaultMissing: document.getElementById('btn-op-fault-missing'),
  btnOpFaultQr: document.getElementById('btn-op-fault-qr'),
  opUrgentBar: document.getElementById('op-urgent-bar'),
  opUrgentSingha: document.getElementById('op-urgent-singha'),
  opUrgentCrystal: document.getElementById('op-urgent-crystal'),
  opUrgentPinReadout: document.getElementById('op-urgent-pin-readout'),
  opStopoverBar: document.getElementById('op-stopover-bar'),
  chkOpStopover: document.getElementById('chk-op-stopover'),

  btnWhOverview: document.getElementById('btn-wh-overview'),
  btnWhStationA: document.getElementById('btn-wh-station-a'),
  btnWhSub: document.getElementById('btn-wh-sub'),
  btnWhSol1: document.getElementById('btn-wh-sol1'),
  btnWhSol2: document.getElementById('btn-wh-sol2'),
  whStockGroup: document.getElementById('wh-stock-group'),
  btnWhStockOk: document.getElementById('btn-wh-stock-ok'),
  btnWhStockEmpty: document.getElementById('btn-wh-stock-empty'),

  btnPlay: document.getElementById('btn-play'),
  btnRestart: document.getElementById('btn-restart'),
  speedButtons: [...document.querySelectorAll('.btn-speed')],
  slider: document.getElementById('timeline-slider'),
  roundPill: document.getElementById('round-pill'),
  sensorPill: document.getElementById('sensor-pill'),
  phaseCode: document.getElementById('phase-code'),
  phaseLabel: document.getElementById('phase-label'),
  carrierText: document.getElementById('carrier-text'),
  timeReadout: document.getElementById('time-readout'),
};

let simTime = 0;
let playing = true;
let playbackSpeed = 1.0;
let isScrubbing = false;

// Kitting scene options initialized from ur-kitting-qc.preset.json initialState
const kittingOptions = {
  order: KITTING_PRESET.initialState.order || 'A',
  fault: KITTING_PRESET.initialState.fault || 'none',
  transportEnabled: Boolean(KITTING_PRESET.initialState.transportEnabled),
};

// Station A scene options (Set A: 3 orange blocks | Set B: 2 orange blocks + 1 blue ring)
const stationAOptions = {
  setKey: 'A',
  fault: 'none', // 'none' | 'qcFail' | 'armNotClear' | 'sensorUnconfirmed'
};

// Scene 4: Order-Picking & Multi-AMR Delivery options
const orderPickOptions = {
  scenario: 'single', // 'single' | 'dual' | 'triple' | 'urgent' | 'stopover'
  fault: 'none',      // 'none' | 'missingItem' | 'qrFail'
  stopoverEnabled: ORDER_PICK_CONFIG.stopoverTableEnabled,
  urgentOrder: { singha: 2, crystal: 1 },
  urgentPin: { ...ORDER_PICK_CONFIG.urgentZone.defaultPin },
};

// Scene 5: Warehouse Factory Application options
const warehouseOptions = {
  solution: 'sol1',            // 'sol1' | 'sol2'
  subWarehouseStock: 'available', // 'available' | 'empty'
};

function getCurrentDuration() {
  if (activeScene === 'kitting') {
    return getKittingTotalDuration(kittingOptions);
  }
  if (activeScene === 'stationA') {
    return getStationATotalDuration(stationAOptions);
  }
  if (activeScene === 'orderPick') {
    return getOrderPickTotalDuration(orderPickOptions);
  }
  if (activeScene === 'warehouse') {
    return getWarehouseTotalDuration(warehouseOptions);
  }
  return TIMING.totalDuration;
}

function updateViewButtons() {
  ui.btnOverview.classList.toggle('active', activePreset === 'overview');
  ui.btnStationB.classList.toggle('active', activePreset === 'stationB');

  ui.btnKitCamA.classList.toggle('active', activePreset === 'stationAKitting');
  ui.btnKitCamOverview.classList.toggle('active', activePreset === 'transportOverview');
  ui.btnKitCamB.classList.toggle('active', activePreset === 'stationBHandoff');

  ui.btnSaOblique.classList.toggle('active', activePreset === 'stationAOblique');
  ui.btnSaTop.classList.toggle('active', activePreset === 'stationATop');
  ui.btnSaSide.classList.toggle('active', activePreset === 'stationASide');

  ui.btnOpOverview.classList.toggle('active', activePreset === 'orderOverview');
  ui.btnOpPick.classList.toggle('active', activePreset === 'orderPickClose');
  ui.btnOpHandoff.classList.toggle('active', activePreset === 'orderHandoffClose');
  ui.btnOpDelivery.classList.toggle('active', activePreset === 'orderDeliveryClose');

  ui.btnWhOverview.classList.toggle('active', activePreset === 'whOverview');
  ui.btnWhStationA.classList.toggle('active', activePreset === 'whStationAClose');
  ui.btnWhSub.classList.toggle('active', activePreset === 'whSubWarehouseClose');
}

function updateWarehouseOptionButtons() {
  ui.btnWhSol1.classList.toggle('active', warehouseOptions.solution === 'sol1');
  ui.btnWhSol2.classList.toggle('active', warehouseOptions.solution === 'sol2');
  ui.btnWhStockOk.classList.toggle('active', warehouseOptions.subWarehouseStock === 'available');
  ui.btnWhStockEmpty.classList.toggle('active-fault', warehouseOptions.subWarehouseStock === 'empty');

  if (activeScene === 'warehouse') {
    const dur = getWarehouseTotalDuration(warehouseOptions);
    ui.slider.max = String(dur);
    if (ui.whStockGroup) {
      ui.whStockGroup.classList.toggle('hidden', warehouseOptions.solution !== 'sol2');
    }
    if (warehouseOptions.solution === 'sol2' && warehouseOptions.subWarehouseStock === 'empty') {
      ui.markersWarehouse.innerHTML = `
        <span style="left: 20%">สายพานคลังหลัก</span>
        <span style="left: 48%" class="marker-b">ตรวจยอด 2/3</span>
        <span style="left: 80%" class="marker-b">รอสินค้า (HOLD)</span>
      `;
    } else if (warehouseOptions.solution === 'sol2') {
      ui.markersWarehouse.innerHTML = `
        <span style="left: 8%">สายพาน</span>
        <span style="left: 22%" class="marker-b">เลือก AMR+UR</span>
        <span style="left: 40%">UR โต๊ะโหลด</span>
        <span style="left: 66%" class="marker-b">คลังย่อยเติม Crystal</span>
        <span style="left: 92%" class="marker-b">ไลน์ผลิต</span>
      `;
    } else {
      ui.markersWarehouse.innerHTML = `
        <span style="left: 10%">สายพาน (3/3)</span>
        <span style="left: 30%" class="marker-b">เลือก AMR ไม่มีแขน</span>
        <span style="left: 55%">UR โต๊ะโหลดกล่อง</span>
        <span style="left: 86%" class="marker-b">วิ่งตรง→ไลน์ผลิต</span>
      `;
    }
  }
}

function updatePlayButton() {
  ui.btnPlay.textContent = playing ? 'หยุด' : 'เล่น';
  if (ui.btnPresentPlay) {
    ui.btnPresentPlay.textContent = playing ? 'หยุด' : 'เล่น';
  }
}

function setStudioTheme(theme) {
  studioTheme = theme === 'light' ? 'light' : 'dark';
  const isLight = studioTheme === 'light';
  document.body.classList.toggle('studio-light', isLight);

  if (isLight) {
    scene.background.setHex(0xe8eef6);
    scene.fog.color.setHex(0xe8eef6);
    scene.fog.density = 0.008;
    materials.backdrop.color.setHex(0xe2eaf4);
    materials.floor.color.setHex(0xc2d0e2);
    materials.floorGrid.color.setHex(0x9fb2ca);
    hemiLight.color.setHex(0xffffff);
    hemiLight.groundColor.setHex(0x94a3b8);
    hemiLight.intensity = 1.15;
    keyLight.intensity = 1.85;
    rimLight.intensity = 0.95;
    fillLight.intensity = 0.85;
    renderer.toneMappingExposure = 1.05;
  } else {
    scene.background.setHex(COLORS.background);
    scene.fog.color.setHex(COLORS.fog);
    scene.fog.density = 0.017;
    materials.backdrop.color.setHex(0x0a111d);
    materials.floor.color.setHex(COLORS.floor);
    materials.floorGrid.color.setHex(COLORS.floorGrid);
    hemiLight.color.setHex(0x9bc4f0);
    hemiLight.groundColor.setHex(0x162235);
    hemiLight.intensity = 0.85;
    keyLight.intensity = 2.05;
    rimLight.intensity = 1.35;
    fillLight.intensity = 0.72;
    renderer.toneMappingExposure = 1.15;
  }

  if (ui.btnPresentTheme) {
    ui.btnPresentTheme.textContent = isLight ? 'สตูดิโอ: สว่าง' : 'สตูดิโอ: มืด';
    ui.btnPresentTheme.classList.toggle('active', isLight);
  }
}

function updatePresentShotChip() {
  if (!ui.presentShotChip) return;
  const now = performance.now();
  if (!autoTourEnabled) {
    ui.presentShotChip.textContent = 'กล้องอิสระ (Auto-Tour ปิด)';
    ui.presentShotChip.className = 'present-shot-chip manual';
  } else if (now < manualOverrideUntilMs) {
    const secs = Math.max(1, Math.ceil((manualOverrideUntilMs - now) / 1000));
    ui.presentShotChip.textContent = `ควบคุมกล้องเอง · คืน Auto-Tour ใน ${secs}s`;
    ui.presentShotChip.className = 'present-shot-chip manual';
  } else {
    ui.presentShotChip.textContent = `Auto-Tour · ${lastDirectorShotLabel}`;
    ui.presentShotChip.className = 'present-shot-chip';
  }
}

function updateAutoTourButton() {
  if (!ui.btnPresentAutotour) return;
  ui.btnPresentAutotour.classList.toggle('active', autoTourEnabled);
  ui.btnPresentAutotour.innerHTML = `<i class="present-dot"></i>Auto-Tour: ${autoTourEnabled ? 'เปิด' : 'ปิด'}`;
  updatePresentShotChip();
}

function syncPresentModeOptions() {
  if (!ui.presentSceneSelect || !ui.presentModeSelect) return;
  ui.presentSceneSelect.value = activeScene;

  if (ui.btnPresentPart1 && ui.btnPresentPart2) {
    ui.btnPresentPart1.className = `present-story-tab${activeScene === 'orderPick' ? ' active-lab' : ''}`;
    ui.btnPresentPart2.className = `present-story-tab${activeScene === 'warehouse' ? ' active-factory' : ''}`;
  }
  if (ui.presentPartBadge) {
    if (activeScene === 'orderPick') {
      ui.presentPartBadge.textContent = 'Part 1 · Lab Prototype (ชั้น 9)';
      ui.presentPartBadge.className = 'present-part-badge';
    } else if (activeScene === 'warehouse') {
      ui.presentPartBadge.textContent = 'Part 2 · Factory Scale-up (โรงงาน)';
      ui.presentPartBadge.className = 'present-part-badge factory';
    } else {
      ui.presentPartBadge.textContent = 'Capstone 3D Demo';
      ui.presentPartBadge.className = 'present-part-badge';
    }
  }

  let choices = [];
  let currentVal = '';

  if (activeScene === 'orderPick') {
    choices = [
      { value: 'single|none', label: '1. ส่งจุดเดียว (A)' },
      { value: 'dual|none', label: '2. ส่งสองจุด (A, B พร้อมกัน)' },
      { value: 'triple|none', label: '3. ส่งสามจุด (A, B, C · 3 คัน)' },
      { value: 'urgent|none', label: '4. งานด่วน (คลิกเลือกจุดรับ)' },
      { value: 'stopover|none', label: '5. แวะโต๊ะเสริม (T2 หมดชั่วคราว)' },
      { value: 'single|missingItem', label: 'ทดสอบ HOLD: ของไม่ครบ' },
      { value: 'single|qrFail', label: 'ทดสอบ HOLD: อ่าน QR ไม่ได้' },
    ];
    currentVal =
      orderPickOptions.fault !== 'none'
        ? `single|${orderPickOptions.fault}`
        : `${orderPickOptions.scenario}|none`;
  } else if (activeScene === 'warehouse') {
    choices = [
      { value: 'sol1|available', label: 'Sol 1 · ครบ 3/3 (AMR ไร้แขน)' },
      { value: 'sol2|available', label: 'Sol 2 · แวะคลังย่อย (AMR ติด UR)' },
      { value: 'sol2|empty', label: 'Sol 2 · คลังย่อยหมด (ช่อง Buffer)' },
    ];
    currentVal = `${warehouseOptions.solution}|${warehouseOptions.subWarehouseStock}`;
  } else if (activeScene === 'stationA') {
    choices = [
      { value: 'A|none', label: 'Set A (ส้ม 3) · ปกติ' },
      { value: 'B|none', label: 'Set B (ส้ม 2+ฟ้า 1) · ปกติ' },
      { value: 'A|qcFail', label: 'ทดสอบ HOLD: QC ไม่ผ่าน' },
      { value: 'A|armNotClear', label: 'ทดสอบ HOLD: แขนไม่พ้นรถ' },
      { value: 'A|sensorUnconfirmed', label: 'ทดสอบ HOLD: เซนเซอร์ไม่ยืนยัน' },
    ];
    currentVal = `${stationAOptions.setKey}|${stationAOptions.fault}`;
  } else if (activeScene === 'kitting') {
    choices = [
      { value: 'A|none|1', label: 'ออเดอร์ A + AMR ส่งต่อ' },
      { value: 'B|none|1', label: 'ออเดอร์ B + AMR ส่งต่อ' },
      { value: 'A|missingS3|0', label: 'ทดสอบ HOLD: ขาดช่อง S3' },
    ];
    currentVal = `${kittingOptions.order}|${kittingOptions.fault}|${kittingOptions.transportEnabled ? '1' : '0'}`;
  } else {
    choices = [{ value: 'abc', label: 'รอบ 1–2 · A → B → C' }];
    currentVal = 'abc';
  }

  ui.presentModeSelect.innerHTML = choices
    .map((c) => `<option value="${c.value}">${c.label}</option>`)
    .join('');
  if (choices.some((c) => c.value === currentVal)) {
    ui.presentModeSelect.value = currentVal;
  }
}

function updatePresentBanner(state) {
  if (!presentMode || !state) return;
  const info = formatPresentBanner(activeScene, state);
  if (ui.presentSubtitle) ui.presentSubtitle.textContent = info.subtitle;
  if (ui.presentTime) ui.presentTime.textContent = info.timeText;
  if (ui.presentProgressFill) {
    ui.presentProgressFill.style.width = `${(info.progress * 100).toFixed(1)}%`;
  }
  if (ui.presentKpiPill) {
    ui.presentKpiPill.textContent = info.kpiText;
    ui.presentKpiPill.className = `present-kpi-pill tone-${info.kpiTone}`;
  }
  updatePresentShotChip();
}

function syncDirectorCamera(state, instant = false) {
  if (!presentMode || !autoTourEnabled || !state) return;
  if (performance.now() < manualOverrideUntilMs) return;

  const activeOpts =
    activeScene === 'orderPick'
      ? orderPickOptions
      : activeScene === 'warehouse'
      ? warehouseOptions
      : activeScene === 'kitting'
      ? kittingOptions
      : {};
  const shot = selectDirectorShot(activeScene, state, activeOpts);
  if (shot.id !== lastDirectorShotId) {
    lastDirectorShotId = shot.id;
    lastDirectorShotLabel = shot.label;
    flyCameraTo(shot.id, instant, shot.duration || 1.05);
    updatePresentShotChip();
  }
}

function setPresentMode(enabled, { startFresh = true } = {}) {
  presentMode = Boolean(enabled);
  document.body.classList.toggle('present-mode', presentMode);
  if (presentMode) {
    document.body.classList.remove('hud-hidden');
    if (ui.btnHudRestore) ui.btnHudRestore.classList.add('hidden');
  }
  if (ui.presentOverlay) {
    ui.presentOverlay.classList.toggle('hidden', !presentMode);
  }
  if (presentMode) {
    manualOverrideUntilMs = 0;
    lastDirectorShotId = null;
    presentEndHoldSec = 0;
    syncPresentModeOptions();
    updateAutoTourButton();
    if (ui.btnPresentSpeed) ui.btnPresentSpeed.textContent = `${playbackSpeed}×`;
    if (startFresh) {
      simTime = 0;
      playing = true;
      updatePlayButton();
    }
    const st = applySimulationState(simTime);
    syncDirectorCamera(st, false);
    updatePresentBanner(st);
  } else {
    lastDirectorShotId = null;
    presentEndHoldSec = 0;
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  }
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    document.documentElement.requestFullscreen?.().catch(() => {});
  } else {
    document.exitFullscreen?.().catch(() => {});
  }
}

function updateOrderPickOptionButtons() {
  ui.opScenarioSelect.value = orderPickOptions.scenario;
  ui.btnOpFaultNone.classList.toggle('active', orderPickOptions.fault === 'none');
  ui.btnOpFaultMissing.classList.toggle('active-fault', orderPickOptions.fault === 'missingItem');
  ui.btnOpFaultQr.classList.toggle('active-fault', orderPickOptions.fault === 'qrFail');

  const isOp = activeScene === 'orderPick';
  ui.opUrgentBar.classList.toggle('hidden', !isOp || orderPickOptions.scenario !== 'urgent');
  ui.opStopoverBar.classList.toggle('hidden', !isOp || orderPickOptions.scenario !== 'stopover');

  ui.opUrgentSingha.value = String(orderPickOptions.urgentOrder.singha);
  ui.opUrgentCrystal.value = String(orderPickOptions.urgentOrder.crystal);
  ui.chkOpStopover.checked = orderPickOptions.stopoverEnabled;
  ui.opUrgentPinReadout.textContent =
    `หมุดปลายทาง: (${orderPickOptions.urgentPin.x.toFixed(1)}, ${orderPickOptions.urgentPin.z.toFixed(1)}) · คลิกในกรอบสีม่วงบนผัง 3D เพื่อย้ายจุดรับ`;

  if (isOp) {
    const dur = getOrderPickTotalDuration(orderPickOptions);
    ui.slider.max = String(dur);
    if (orderPickOptions.fault !== 'none') {
      ui.markersOrderPick.innerHTML = `
        <span style="left: 12%">รับออเดอร์</span>
        <span style="left: 44%">QR + หยิบลงกล่อง</span>
        <span style="left: 84%" class="marker-b">ค้างก่อนขั้นส่ง (HOLD)</span>
      `;
    } else if (orderPickOptions.scenario === 'stopover' && !orderPickOptions.stopoverEnabled) {
      ui.markersOrderPick.innerHTML = `
        <span style="left: 20%">รับออเดอร์ (2/3)</span>
        <span style="left: 78%" class="marker-b">ค้าง: โต๊ะเสริมปิด</span>
      `;
    } else {
      ui.markersOrderPick.innerHTML = `
        <span style="left: 8%">รับออเดอร์</span>
        <span style="left: 28%">QR + หยิบลงกล่อง</span>
        <span style="left: 52%" class="marker-b">ตรวจยอด / ส่งต่อ</span>
        <span style="left: 78%">รถวิ่งส่ง</span>
        <span style="left: 94%" class="marker-b">ถึงจุดรับ</span>
      `;
    }
  }
}

function updateStationAOptionButtons() {
  ui.btnSaSetA.classList.toggle('active', stationAOptions.setKey === 'A');
  ui.btnSaSetB.classList.toggle('active', stationAOptions.setKey === 'B');
  ui.btnSaFaultNone.classList.toggle('active', stationAOptions.fault === 'none');
  ui.btnSaFaultQc.classList.toggle('active-fault', stationAOptions.fault === 'qcFail');
  ui.btnSaFaultArm.classList.toggle('active-fault', stationAOptions.fault === 'armNotClear');
  ui.btnSaFaultSensor.classList.toggle('active-fault', stationAOptions.fault === 'sensorUnconfirmed');

  if (activeScene === 'stationA') {
    const dur = getStationATotalDuration(stationAOptions);
    ui.slider.max = String(dur);
    if (stationAOptions.fault === 'qcFail') {
      ui.markersStationA.innerHTML = `
        <span style="left: 14%">1. ตะกร้า→กลาง</span>
        <span style="left: 48%">2. จัดชุด (ขาด P3)</span>
        <span style="left: 86%" class="marker-b">3. กล้อง QC: HOLD</span>
      `;
    } else {
      ui.markersStationA.innerHTML = `
        <span style="left: 9%">1. ตะกร้า→กลาง</span>
        <span style="left: 31%">2. จัดชุด 3 ชิ้น</span>
        <span style="left: 53%" class="marker-b">3. กล้อง QC บนโต๊ะ</span>
        <span style="left: 70%">4. ยกขึ้น MiR200</span>
        <span style="left: 88%" class="marker-b">5. เซนเซอร์→รถออก</span>
      `;
    }
  }
}

function updateKittingOptionButtons() {
  ui.btnOrderA.classList.toggle('active', kittingOptions.order === 'A');
  ui.btnOrderB.classList.toggle('active', kittingOptions.order === 'B');
  ui.btnFaultNone.classList.toggle('active', kittingOptions.fault === 'none');
  ui.btnFaultS3.classList.toggle('active-fault', kittingOptions.fault === 'missingS3');
  ui.chkTransportAmr.checked = kittingOptions.transportEnabled;
  ui.toggleTransportLabel.classList.toggle('active', kittingOptions.transportEnabled);

  // Update timeline markers when transport is enabled vs kitting-only
  if (activeScene === 'kitting') {
    const dur = getKittingTotalDuration(kittingOptions);
    ui.slider.max = String(dur);
    if (kittingOptions.transportEnabled && kittingOptions.fault === 'none') {
      ui.markersKitting.innerHTML = `
        <span style="left: 10%">จัดชุด S1–S3</span>
        <span style="left: 31%" class="marker-b">กล้อง QC</span>
        <span style="left: 52%">M1 A→B</span>
        <span style="left: 69%" class="marker-b">ส่งต่อ M2 ที่ B</span>
        <span style="left: 91%">M2→C ยกลง</span>
      `;
    } else {
      ui.markersKitting.innerHTML = `
        <span style="left: 14%">S1</span>
        <span style="left: 36%">S2</span>
        <span style="left: 58%">S3</span>
        <span style="left: 83%" class="marker-b">กล้อง QC</span>
      `;
    }
  }
}

function syncSceneVisibility() {
  if (activeScene === 'warehouse') {
    env.group.visible = false;
    kittingScene.root.visible = false;
    stationAScene.root.visible = false;
    orderPickScene.root.visible = false;
    warehouseScene.root.visible = true;
    m1.root.visible = false;
    m2.root.visible = false;
    m3.root.visible = false;
    mobileArm.root.visible = false;
    fixedArmC.root.visible = false;
    basket01.root.visible = false;
    basket02.root.visible = false;
    return;
  }

  warehouseScene.root.visible = false;

  if (activeScene === 'orderPick') {
    env.group.visible = false;
    kittingScene.root.visible = false;
    stationAScene.root.visible = false;
    orderPickScene.root.visible = true;
    m1.root.visible = false;
    m2.root.visible = false;
    m3.root.visible = false;
    mobileArm.root.visible = false;
    fixedArmC.root.visible = false;
    basket01.root.visible = false;
    basket02.root.visible = false;
    return;
  }

  orderPickScene.root.visible = false;

  if (activeScene === 'stationA') {
    env.group.visible = false;
    kittingScene.root.visible = false;
    stationAScene.root.visible = true;
    m1.root.visible = false;
    m2.root.visible = false;
    m3.root.visible = false;
    mobileArm.root.visible = false;
    fixedArmC.root.visible = false;
    basket01.root.visible = false;
    basket02.root.visible = false;
    return;
  }

  env.group.visible = true;
  stationAScene.root.visible = false;

  if (activeScene === 'abc') {
    kittingScene.root.visible = false;
    env.setTransportVisible(true);
    m1.root.visible = true;
    m2.root.visible = true;
    m3.root.visible = true;
    mobileArm.root.visible = true;
    fixedArmC.root.visible = true;
    basket01.root.visible = true;
    basket02.root.visible = true;
  } else {
    kittingScene.root.visible = true;
    basket01.root.visible = false;
    basket02.root.visible = false;
    // M3 is reserved for the original A-B-C scene only; kitting scene uses M1 + M2 when transport is enabled
    m3.root.visible = false;

    const showTransport = kittingOptions.transportEnabled;
    env.setTransportVisible(showTransport);
    m1.root.visible = showTransport;
    m2.root.visible = showTransport;
    mobileArm.root.visible = showTransport;
    fixedArmC.root.visible = showTransport;
  }
}

function switchScene(sceneId, instantCamera = false) {
  if (sceneId === 'warehouse') activeScene = 'warehouse';
  else if (sceneId === 'orderPick') activeScene = 'orderPick';
  else if (sceneId === 'stationA') activeScene = 'stationA';
  else if (sceneId === 'kitting') activeScene = 'kitting';
  else activeScene = 'abc';
  ui.sceneSelector.value = activeScene;

  const isAbc = activeScene === 'abc';
  const isKit = activeScene === 'kitting';
  const isSa = activeScene === 'stationA';
  const isOp = activeScene === 'orderPick';
  const isWh = activeScene === 'warehouse';

  ui.legendAbc.classList.toggle('hidden', !isAbc);
  ui.legendKitting.classList.toggle('hidden', !isKit);
  ui.legendStationA.classList.toggle('hidden', !isSa);
  ui.legendOrderPick.classList.toggle('hidden', !isOp);
  ui.legendWarehouse.classList.toggle('hidden', !isWh);

  ui.viewsAbc.classList.toggle('hidden', !isAbc);
  ui.controlsKitting.classList.toggle('hidden', !isKit);
  ui.controlsStationA.classList.toggle('hidden', !isSa);
  ui.controlsOrderPick.classList.toggle('hidden', !isOp);
  ui.controlsWarehouse.classList.toggle('hidden', !isWh);

  ui.markersAbc.classList.toggle('hidden', !isAbc);
  ui.markersKitting.classList.toggle('hidden', !isKit);
  ui.markersStationA.classList.toggle('hidden', !isSa);
  ui.markersOrderPick.classList.toggle('hidden', !isOp);
  ui.markersWarehouse.classList.toggle('hidden', !isWh);

  ui.stationAStatusRow.classList.toggle('hidden', !isSa);
  ui.opOrdersList.classList.toggle('hidden', !isOp);
  ui.whDispatchCard.classList.toggle('hidden', !isWh);
  ui.sensorPill.classList.toggle('hidden', isSa);

  if (ui.simBadge) {
    ui.simBadge.className = 'sim-badge';
    if (isOp) {
      ui.simBadge.textContent = 'Part 1 · Lab Prototype (ชั้น 9)';
      ui.simBadge.classList.add('badge-lab');
    } else if (isWh) {
      ui.simBadge.textContent = 'Part 2 · Factory Scale-up';
      ui.simBadge.classList.add('badge-factory');
    } else {
      ui.simBadge.textContent = 'ภาพจำลองอธิบาย Flow';
    }
  }
  if (ui.btnStorySwap) {
    const showSwap = isOp || isWh;
    ui.btnStorySwap.classList.toggle('hidden', !showSwap);
    if (isOp) ui.btnStorySwap.textContent = 'ไป Part 2 · โรงงาน →';
    else if (isWh) ui.btnStorySwap.textContent = '← กลับ Part 1 · Lab';
  }

  if (!isOp) {
    ui.opUrgentBar.classList.add('hidden');
    ui.opStopoverBar.classList.add('hidden');
  }

  if (isWh) {
    simTime = 0;
    playing = true;
    ui.sceneTitle.textContent = WAREHOUSE_META.title;
    ui.sceneDisclaimer.classList.add('hidden');
    ui.hintShortcuts.textContent =
      'Space: เล่น/หยุด • P: โหมด Present • H: ซ่อน HUD • 1: ภาพรวม • 2: ใกล้ Station A • 3: ใกล้คลังย่อย';

    updateWarehouseOptionButtons();
    syncSceneVisibility();
    updatePlayButton();
    lastDirectorShotId = null;
    syncPresentModeOptions();
    flyCameraTo('whOverview', instantCamera);
    applySimulationState(simTime);
  } else if (isOp) {
    simTime = 0;
    playing = true;
    ui.sceneTitle.textContent = ORDER_PICK_META.title;
    ui.sceneDisclaimer.classList.add('hidden');
    ui.hintShortcuts.textContent =
      'Space: เล่น/หยุด • P: โหมด Present • H: ซ่อน HUD • 1: ภาพรวม • 2: ใกล้ QR/หยิบ • 3: ส่งต่อ • 4: ปลายทาง';

    updateOrderPickOptionButtons();
    syncSceneVisibility();
    updatePlayButton();
    lastDirectorShotId = null;
    syncPresentModeOptions();
    flyCameraTo('orderOverview', instantCamera);
    applySimulationState(simTime);
  } else if (isSa) {
    simTime = 0;
    playing = true;
    ui.sceneDisclaimer.classList.remove('hidden');
    ui.sceneTitle.textContent = STATION_A_META.title;
    ui.sceneDisclaimer.innerHTML =
      'แยกสถานะกล้อง QC บนโต๊ะกับ Photoelectric Sensor→WISE-4012 • หัวจับ 2 โหมด/ระยะจอด/รุ่นเซนเซอร์ <strong>รอวัดใน Lab</strong> (ปรับใน <code>src/config/stationAConfig.js</code>)';
    ui.hintShortcuts.textContent =
      'Space: เล่น/หยุด • 1: มุมเฉียง • 2: มุมบน (ผังโต๊ะ) • 3: มุมข้าง (แนวเซนเซอร์)';

    updateStationAOptionButtons();
    syncSceneVisibility();
    updatePlayButton();
    lastDirectorShotId = null;
    syncPresentModeOptions();
    flyCameraTo('stationAOblique', instantCamera);
    applySimulationState(simTime);
  } else if (isKit) {
    ui.sceneDisclaimer.classList.remove('hidden');
    // Preset initial state: camera stationAKitting, paused, order A, fault none, transport off
    kittingOptions.order = KITTING_PRESET.initialState.order || 'A';
    kittingOptions.fault = KITTING_PRESET.initialState.fault || 'none';
    kittingOptions.transportEnabled = Boolean(KITTING_PRESET.initialState.transportEnabled);
    simTime = 0;
    playing = presentMode ? true : Boolean(KITTING_PRESET.initialState.playing);

    ui.sceneTitle.textContent = KITTING_PRESET.label;
    ui.sceneDisclaimer.innerHTML =
      'ตรวจด้วยกล้องจำลองจากสถานะช่องจริงในฉาก • ระยะและเวลาเป็นค่าอธิบายแนวคิด (preset: <code>src/config/presets/ur-kitting-qc.preset.json</code>)';
    ui.hintShortcuts.textContent =
      'Space: เล่น/หยุด • P: โหมด Present • 1: จัดชุดที่ A • 2: ภาพรวม A–B–C';

    updateKittingOptionButtons();
    syncSceneVisibility();
    updatePlayButton();
    lastDirectorShotId = null;
    syncPresentModeOptions();
    flyCameraTo(KITTING_PRESET.initialState.camera || 'stationAKitting', instantCamera);
    applySimulationState(simTime);
  } else {
    simTime = 0;
    playing = true;
    ui.sceneDisclaimer.classList.remove('hidden');
    ui.slider.max = String(TIMING.totalDuration);
    ui.sceneTitle.textContent = 'Capstone AMR 3D · A–B–C';
    ui.sceneDisclaimer.innerHTML =
      'ระยะทาง มุมจอด และเวลาเป็นค่าสมมติสำหรับอธิบายการทำงาน (ปรับค่าได้ใน <code>src/config/simulationConfig.js</code>)';
    ui.hintShortcuts.textContent =
      'Space: เล่น/หยุด • P: โหมด Present • 1: ภาพรวม • 2: ดูการส่งต่อที่ B';

    syncSceneVisibility();
    updatePlayButton();
    lastDirectorShotId = null;
    syncPresentModeOptions();
    flyCameraTo('overview', instantCamera);
    applySimulationState(simTime);
  }
}

function resetKittingTimeline() {
  simTime = 0;
  playing = false;
  updateKittingOptionButtons();
  syncSceneVisibility();
  updatePlayButton();
  applySimulationState(simTime);
}

function resetStationATimeline(autoPlay = true) {
  simTime = 0;
  playing = autoPlay;
  updateStationAOptionButtons();
  syncSceneVisibility();
  updatePlayButton();
  applySimulationState(simTime);
}

function resetOrderPickTimeline(autoPlay = true) {
  simTime = 0;
  playing = autoPlay;
  updateOrderPickOptionButtons();
  syncSceneVisibility();
  updatePlayButton();
  applySimulationState(simTime);
}

function resetWarehouseTimeline(autoPlay = true) {
  simTime = 0;
  playing = autoPlay;
  updateWarehouseOptionButtons();
  syncSceneVisibility();
  updatePlayButton();
  applySimulationState(simTime);
}

function applySimulationState(t) {
  if (activeScene === 'warehouse') {
    const wState = evaluateWarehouseSimulation(t, warehouseOptions);
    warehouseScene.applyState(wState);

    ui.roundPill.textContent =
      wState.solution === 'sol1'
        ? 'Sol 1 · ครบ 3/3'
        : 'Sol 2 · แวะคลังย่อย';

    ui.sensorPill.className = 'pill pill-sensor';
    ui.sensorPill.textContent = wState.completenessBadge;
    if (wState.completenessTone === 'confirmed') ui.sensorPill.classList.add('confirmed');
    else if (wState.completenessTone === 'hold') ui.sensorPill.classList.add('hold');
    else if (wState.completenessTone === 'inspecting') ui.sensorPill.classList.add('inspecting');

    ui.whDispatchCard.className = `wh-dispatch-card${wState.isOutOfStockHold ? ' hold' : ''}`;
    ui.whDispatchCard.innerHTML = `
      <div class="wh-row"><span>ออเดอร์ (${wState.order.boxId}):</span><strong>${wState.order.label} → ไลน์ผลิต</strong></div>
      <div class="wh-row"><span>จำนวนในกล่อง:</span><strong>สิงห์ ${wState.counts.singha}/2 · Crystal ${wState.counts.crystal}/1 (${wState.counts.total}/3)</strong></div>
      <div class="wh-row"><span>รถที่ระบบเลือก:</span><strong>${wState.selectedAmrText}</strong></div>
      <div class="wh-row"><span>บทบาทแขนกล:</span><strong>${wState.activeArmRole}</strong></div>
      <div class="wh-reason">เหตุผล: ${wState.dispatchReason}</div>
    `;

    ui.phaseCode.textContent = wState.phase.code;
    ui.phaseCode.className = `phase-code tone-${wState.phase.tone}`;
    ui.phaseLabel.textContent = wState.phase.label;
    ui.carrierText.textContent = `${wState.box.id}: ${wState.box.holder}`;
    ui.timeReadout.textContent = `${wState.time.toFixed(1).padStart(4, '0')}s / ${wState.totalDuration.toFixed(1)}s`;

    if (!isScrubbing) {
      ui.slider.value = wState.time.toFixed(2);
    }
    updatePresentBanner(wState);
    syncDirectorCamera(wState, false);
    return wState;
  }

  if (activeScene === 'orderPick') {
    const oState = evaluateOrderPickSimulation(t, orderPickOptions);
    orderPickScene.applyState(oState);

    const scenarioLabels = {
      single: '1. ส่งจุดเดียว (A)',
      dual: '2. ส่งสองจุด (A, B)',
      triple: '3. ส่งสามจุด (A, B, C)',
      urgent: '4. งานด่วน (คลิกจุดรับ)',
      stopover: '5. แวะโต๊ะระหว่างทาง',
    };
    ui.roundPill.textContent = scenarioLabels[oState.scenario] || oState.scenario;

    ui.sensorPill.className = 'pill pill-sensor';
    if (oState.isHold) {
      ui.sensorPill.textContent = 'HOLD: ค้างก่อนขั้นส่ง';
      ui.sensorPill.classList.add('hold');
    } else if (oState.isHandoffActive && oState.handoffInfo) {
      ui.sensorPill.textContent = `ส่งต่อ ${oState.handoffInfo.sender} → ${oState.handoffInfo.receiver}`;
      ui.sensorPill.classList.add('inspecting');
    } else if (oState.activeDeliveringAmrs.length > 1) {
      ui.sensorPill.textContent = `ส่งพร้อมกัน: ${oState.activeDeliveringAmrs.join(' + ')}`;
      ui.sensorPill.classList.add('confirmed');
    } else if (oState.cameraScan.active) {
      ui.sensorPill.textContent = oState.cameraScan.ok
        ? `สแกน ${oState.cameraScan.qrCode}`
        : `QR FAIL (${oState.cameraScan.tableId})`;
      ui.sensorPill.classList.add(oState.cameraScan.ok ? 'inspecting' : 'hold');
    } else if (oState.phase.code === 'DELIVERY_COMPLETE') {
      ui.sensorPill.textContent = 'ส่งสำเร็จครบทุกออเดอร์';
      ui.sensorPill.classList.add('confirmed');
    } else {
      ui.sensorPill.textContent = 'UR จัดชุดทีละออเดอร์';
    }

    // Live per-order counters synchronized directly with physical bottles inside each box
    ui.opOrdersList.innerHTML = oState.orderSummaries
      .map((ord) => {
        const sReq = ord.required.singha;
        const cReq = ord.required.crystal;
        const countParts = [];
        if (sReq > 0) countParts.push(`สิงห์ ${ord.picked.singha}/${sReq}`);
        if (cReq > 0) countParts.push(`Crystal ${ord.picked.crystal}/${cReq}`);
        return `
          <div class="op-order-card tone-${ord.statusTone}">
            <div class="op-order-top">
              <span>${ord.id} (${ord.boxId}) · รถ ${ord.courierId} → ${ord.destLabel}</span>
            </div>
            <div class="op-order-counts">
              <span>${countParts.join(' · ')}</span>
              <strong>${ord.statusText}</strong>
            </div>
          </div>
        `;
      })
      .join('');

    ui.phaseCode.textContent = oState.phase.code;
    ui.phaseCode.className = `phase-code tone-${oState.phase.tone}`;
    ui.phaseLabel.textContent = oState.phase.label;

    const activeBox = Object.values(oState.boxes).find((b) => b.visible && b.carrier !== 'WAITING');
    ui.carrierText.textContent = oState.isHold
      ? oState.holdReason || 'ค้างก่อนขั้นส่ง'
      : activeBox
      ? `${activeBox.id}: ${activeBox.carrierLabel}`
      : 'รอเริ่มจัดชุด';
    ui.timeReadout.textContent = `${oState.time.toFixed(1).padStart(4, '0')}s / ${oState.totalDuration.toFixed(1)}s`;

    if (!isScrubbing) {
      ui.slider.value = oState.time.toFixed(2);
    }
    updatePresentBanner(oState);
    syncDirectorCamera(oState, false);
    return oState;
  }

  if (activeScene === 'stationA') {
    const sState = evaluateStationASimulation(t, stationAOptions);
    stationAScene.applyState(sState);

    // Top pill: Recipe & Gripper mode
    const gripModeText = sState.arm.gripMode === 'part' ? 'จับชิ้นงาน' : 'ยกตะกร้า';
    ui.roundPill.textContent = `${sState.recipe.label} · โหมดหัวจับ: ${gripModeText}`;

    // Separated Pipeline Pill 1: Overhead Camera QC on table
    ui.saQcPill.textContent = sState.cameraQc.badgeText;
    ui.saQcPill.className = 'pill pill-sensor pill-mini';
    if (sState.cameraQc.status === 'PASS') ui.saQcPill.classList.add('confirmed');
    else if (sState.cameraQc.status === 'HOLD') ui.saQcPill.classList.add('hold');
    else if (sState.cameraQc.status === 'INSPECTING') ui.saQcPill.classList.add('inspecting');

    // Separated Pipeline Pill 2: Side Photoelectric Sensor on MiR200 -> WISE-4012
    ui.saSensorPill.textContent = sState.photoSensor.badgeText;
    ui.saSensorPill.className = 'pill pill-sensor pill-mini';
    if (sState.photoSensor.status === 'CONFIRMED' || sState.photoSensor.status === 'DEPARTED') {
      ui.saSensorPill.classList.add('confirmed');
    } else if (sState.photoSensor.status === 'UNCONFIRMED') {
      ui.saSensorPill.classList.add('hold');
    } else if (sState.photoSensor.status === 'SENSING') {
      ui.saSensorPill.classList.add('inspecting');
    }

    // Separated Pipeline Pill 3: UR Arm Clear of MiR200
    ui.saArmPill.className = 'pill pill-sensor pill-mini';
    if (sState.arm.blockingMir) {
      ui.saArmPill.textContent = 'แขน UR พ้นรถ: ยังไม่พ้น (HOLD)';
      ui.saArmPill.classList.add('hold');
    } else if (sState.arm.clearOfMir) {
      ui.saArmPill.textContent = 'แขน UR พ้นรถ: พ้นแล้ว';
      ui.saArmPill.classList.add('confirmed');
    } else {
      ui.saArmPill.textContent = 'แขน UR พ้นรถ: รอวาง/ถอน';
    }

    ui.phaseCode.textContent = sState.phase.code;
    ui.phaseCode.className = `phase-code tone-${sState.phase.tone}`;
    ui.phaseLabel.textContent = sState.phase.label;
    ui.carrierText.textContent = `MiR200: ${sState.mir200.statusLabel}`;
    ui.timeReadout.textContent = `${sState.time.toFixed(1).padStart(4, '0')}s / ${sState.totalDuration.toFixed(1)}s`;

    if (!isScrubbing) {
      ui.slider.value = sState.time.toFixed(2);
    }
    updatePresentBanner(sState);
    syncDirectorCamera(sState, false);
    return sState;
  }

  if (activeScene === 'kitting') {
    const kState = evaluateKittingSimulation(t, kittingOptions);
    kittingScene.applyKittingVisuals(kState);

    if (kittingOptions.transportEnabled) {
      m1.setPose(kState.vehicles.M1.pos, kState.vehicles.M1.distance);
      m2.setPose(kState.vehicles.M2.pos, kState.vehicles.M2.distance);
      m1.setBeaconState(kState.vehicles.M1.moving ? 'moving' : 'idle');
      m2.setBeaconState(
        kState.vehicles.M2.confirmed ? 'confirmed' : kState.vehicles.M2.moving ? 'moving' : 'idle'
      );

      mobileArm.setPose(
        kState.arms.mobile.basePos,
        kState.arms.mobile.gripPos,
        kState.arms.mobile.jawClosed,
        kState.arms.mobile.yaw
      );
      fixedArmC.setPose(
        kState.arms.fixedC.basePos,
        kState.arms.fixedC.gripPos,
        kState.arms.fixedC.jawClosed,
        kState.arms.fixedC.yaw
      );
    }

    env.setSensorADetected(kState.sensors.stationA);
    env.setSensorBConfirmed(kState.sensors.stationBConfirmed, kState.time);

    // Update HUD Status Panel
    const orderStr = kState.order === 'A' ? 'ออเดอร์ A (แหวน-บล็อก-แหวน)' : 'ออเดอร์ B (บล็อก-แหวน-บล็อก)';
    ui.roundPill.textContent = `${orderStr}${kState.transportEnabled ? ' · AMR เปิด' : ''}`;

    ui.sensorPill.textContent = kState.qc.badgeText;
    ui.sensorPill.className = 'pill pill-sensor';
    if (kState.qc.status === 'PASS') ui.sensorPill.classList.add('confirmed');
    else if (kState.qc.status === 'HOLD') ui.sensorPill.classList.add('hold');
    else if (kState.qc.status === 'INSPECTING') ui.sensorPill.classList.add('inspecting');

    ui.phaseCode.textContent = kState.phase.code;
    ui.phaseCode.className = `phase-code tone-${kState.phase.tone}`;
    ui.phaseLabel.textContent = kState.phase.label;
    ui.carrierText.textContent = kState.carrierLabel;
    ui.timeReadout.textContent = `${kState.time.toFixed(1).padStart(4, '0')}s / ${kState.totalDuration.toFixed(1)}s`;

    if (!isScrubbing) {
      ui.slider.value = kState.time.toFixed(2);
    }
    updatePresentBanner(kState);
    syncDirectorCamera(kState, false);
    return kState;
  }

  // Original A-B-C scene
  const state = evaluateSimulation(t);

  m1.setPose(state.vehicles.M1.pos, state.vehicles.M1.distance);
  m2.setPose(state.vehicles.M2.pos, state.vehicles.M2.distance);
  m3.setPose(state.vehicles.M3.pos, state.vehicles.M3.distance);

  m1.setBeaconState(state.vehicles.M1.moving ? 'moving' : 'idle');
  m2.setBeaconState(
    state.vehicles.M2.confirmed ? 'confirmed' : state.vehicles.M2.moving ? 'moving' : 'idle'
  );
  m3.setBeaconState(
    state.vehicles.M3.confirmed ? 'confirmed' : state.vehicles.M3.moving ? 'moving' : 'idle'
  );

  mobileArm.setPose(
    state.arms.mobile.basePos,
    state.arms.mobile.gripPos,
    state.arms.mobile.jawClosed,
    state.arms.mobile.yaw
  );
  fixedArmC.setPose(
    state.arms.fixedC.basePos,
    state.arms.fixedC.gripPos,
    state.arms.fixedC.jawClosed,
    state.arms.fixedC.yaw
  );

  basket01.setPosition(state.baskets[0]);
  basket02.setPosition(state.baskets[1]);

  env.setSensorADetected(state.sensors.stationA);
  env.setSensorBConfirmed(state.sensors.stationBConfirmed, state.time);

  ui.roundPill.textContent = `รอบ ${state.round} / 2 · ผู้รับ ${state.recipientId}`;
  ui.sensorPill.textContent = state.sensors.stationBConfirmed
    ? 'เซนเซอร์ B: ยืนยันแล้ว'
    : 'เซนเซอร์ B: รอส่งต่อ';
  ui.sensorPill.className = 'pill pill-sensor';
  ui.sensorPill.classList.toggle('confirmed', state.sensors.stationBConfirmed);

  ui.phaseCode.textContent = state.phase.code;
  ui.phaseCode.className = `phase-code tone-${state.phase.tone}`;
  ui.phaseLabel.textContent = state.phase.label;
  ui.carrierText.textContent = state.basketCarrier;
  ui.timeReadout.textContent = `${state.time.toFixed(1).padStart(4, '0')}s / ${TIMING.totalDuration.toFixed(1)}s`;

  if (!isScrubbing) {
    ui.slider.value = state.time.toFixed(2);
  }
  updatePresentBanner(state);
  syncDirectorCamera(state, false);

  return state;
}

// ---------------------------------------------------------------------------
// 5. Event Listeners
// ---------------------------------------------------------------------------
ui.sceneSelector.addEventListener('change', (e) => {
  switchScene(e.target.value, false);
});

// Original ABC buttons
ui.btnOverview.addEventListener('click', () => {
  flyCameraTo('overview');
});

ui.btnStationB.addEventListener('click', () => {
  flyCameraTo('stationB');
  const inRound2 = simTime >= TIMING.roundDuration;
  simTime = inRound2 ? TIMING.stationBJumpRound2 : TIMING.stationBJumpRound1;
  playing = true;
  updatePlayButton();
  applySimulationState(simTime);
});

ui.btnBR1.addEventListener('click', () => {
  flyCameraTo('stationB');
  simTime = TIMING.stationBJumpRound1;
  playing = true;
  updatePlayButton();
  applySimulationState(simTime);
});

ui.btnBR2.addEventListener('click', () => {
  flyCameraTo('stationB');
  simTime = TIMING.stationBJumpRound2;
  playing = true;
  updatePlayButton();
  applySimulationState(simTime);
});

// Kitting Scene camera & option buttons
ui.btnKitCamA.addEventListener('click', () => flyCameraTo('stationAKitting'));
ui.btnKitCamOverview.addEventListener('click', () => flyCameraTo('transportOverview'));
ui.btnKitCamB.addEventListener('click', () => flyCameraTo('stationBHandoff'));

ui.btnOrderA.addEventListener('click', () => {
  kittingOptions.order = 'A';
  resetKittingTimeline();
});

ui.btnOrderB.addEventListener('click', () => {
  kittingOptions.order = 'B';
  resetKittingTimeline();
});

ui.btnFaultNone.addEventListener('click', () => {
  kittingOptions.fault = 'none';
  resetKittingTimeline();
});

ui.btnFaultS3.addEventListener('click', () => {
  kittingOptions.fault = 'missingS3';
  resetKittingTimeline();
});

ui.chkTransportAmr.addEventListener('change', (e) => {
  kittingOptions.transportEnabled = e.target.checked;
  resetKittingTimeline();
});

// Station A Scene camera, Set A/B & fault test buttons
ui.btnSaOblique.addEventListener('click', () => flyCameraTo('stationAOblique'));
ui.btnSaTop.addEventListener('click', () => flyCameraTo('stationATop'));
ui.btnSaSide.addEventListener('click', () => flyCameraTo('stationASide'));

ui.btnSaSetA.addEventListener('click', () => {
  stationAOptions.setKey = 'A';
  resetStationATimeline(true);
});

ui.btnSaSetB.addEventListener('click', () => {
  stationAOptions.setKey = 'B';
  resetStationATimeline(true);
});

ui.btnSaFaultNone.addEventListener('click', () => {
  stationAOptions.fault = 'none';
  resetStationATimeline(true);
});

ui.btnSaFaultQc.addEventListener('click', () => {
  stationAOptions.fault = 'qcFail';
  resetStationATimeline(true);
});

ui.btnSaFaultArm.addEventListener('click', () => {
  stationAOptions.fault = 'armNotClear';
  resetStationATimeline(true);
});

ui.btnSaFaultSensor.addEventListener('click', () => {
  stationAOptions.fault = 'sensorUnconfirmed';
  resetStationATimeline(true);
});

// Order-Picking Scene controls (4 cameras + 5 scenarios + faults + urgent order + stopover toggle)
ui.btnOpOverview.addEventListener('click', () => flyCameraTo('orderOverview'));
ui.btnOpPick.addEventListener('click', () => flyCameraTo('orderPickClose'));
ui.btnOpHandoff.addEventListener('click', () => flyCameraTo('orderHandoffClose'));
ui.btnOpDelivery.addEventListener('click', () => flyCameraTo('orderDeliveryClose'));

ui.opScenarioSelect.addEventListener('change', (e) => {
  orderPickOptions.scenario = e.target.value;
  resetOrderPickTimeline(true);
});

ui.btnOpFaultNone.addEventListener('click', () => {
  orderPickOptions.fault = 'none';
  resetOrderPickTimeline(true);
});

ui.btnOpFaultMissing.addEventListener('click', () => {
  orderPickOptions.fault = 'missingItem';
  resetOrderPickTimeline(true);
});

ui.btnOpFaultQr.addEventListener('click', () => {
  orderPickOptions.fault = 'qrFail';
  resetOrderPickTimeline(true);
});

ui.opUrgentSingha.addEventListener('change', (e) => {
  orderPickOptions.urgentOrder.singha = Number(e.target.value);
  resetOrderPickTimeline(true);
});

ui.opUrgentCrystal.addEventListener('change', (e) => {
  orderPickOptions.urgentOrder.crystal = Number(e.target.value);
  resetOrderPickTimeline(true);
});

ui.chkOpStopover.addEventListener('change', (e) => {
  orderPickOptions.stopoverEnabled = e.target.checked;
  resetOrderPickTimeline(true);
});

// Warehouse Scene controls (3 cameras + Solution 1/2 + Sub-Warehouse stock toggle)
ui.btnWhOverview.addEventListener('click', () => flyCameraTo('whOverview'));
ui.btnWhStationA.addEventListener('click', () => flyCameraTo('whStationAClose'));
ui.btnWhSub.addEventListener('click', () => flyCameraTo('whSubWarehouseClose'));

ui.btnWhSol1.addEventListener('click', () => {
  warehouseOptions.solution = 'sol1';
  warehouseOptions.subWarehouseStock = 'available';
  resetWarehouseTimeline(true);
});

function toggleHudVisibility() {
  if (presentMode) return;
  const hidden = document.body.classList.toggle('hud-hidden');
  if (ui.btnHudRestore) ui.btnHudRestore.classList.toggle('hidden', !hidden);
}
if (ui.btnToggleHud) ui.btnToggleHud.addEventListener('click', toggleHudVisibility);
if (ui.btnHudRestore) ui.btnHudRestore.addEventListener('click', toggleHudVisibility);

// Presentation Mode & Lab↔Factory Storyline controls
if (ui.btnEnterPresent) {
  ui.btnEnterPresent.addEventListener('click', () => setPresentMode(true, { startFresh: true }));
}
if (ui.btnStorySwap) {
  ui.btnStorySwap.addEventListener('click', () => {
    switchScene(activeScene === 'orderPick' ? 'warehouse' : 'orderPick', false);
  });
}
if (ui.btnPresentPart1) {
  ui.btnPresentPart1.addEventListener('click', () => switchScene('orderPick', false));
}
if (ui.btnPresentPart2) {
  ui.btnPresentPart2.addEventListener('click', () => switchScene('warehouse', false));
}
if (ui.btnExitPresent) {
  ui.btnExitPresent.addEventListener('click', () => setPresentMode(false));
}
if (ui.presentSceneSelect) {
  ui.presentSceneSelect.addEventListener('change', (e) => {
    switchScene(e.target.value, false);
  });
}
if (ui.presentModeSelect) {
  ui.presentModeSelect.addEventListener('change', (e) => {
    const val = e.target.value;
    manualOverrideUntilMs = 0;
    lastDirectorShotId = null;
    presentEndHoldSec = 0;
    if (activeScene === 'orderPick') {
      const [scen, fault] = val.split('|');
      orderPickOptions.scenario = scen;
      orderPickOptions.fault = fault;
      orderPickOptions.stopoverEnabled = true;
      resetOrderPickTimeline(true);
    } else if (activeScene === 'warehouse') {
      const [sol, stock] = val.split('|');
      warehouseOptions.solution = sol;
      warehouseOptions.subWarehouseStock = stock;
      resetWarehouseTimeline(true);
    } else if (activeScene === 'stationA') {
      const [setKey, fault] = val.split('|');
      stationAOptions.setKey = setKey;
      stationAOptions.fault = fault;
      resetStationATimeline(true);
    } else if (activeScene === 'kitting') {
      const [ord, fault, tr] = val.split('|');
      kittingOptions.order = ord;
      kittingOptions.fault = fault;
      kittingOptions.transportEnabled = tr === '1';
      simTime = 0;
      playing = true;
      updateKittingOptionButtons();
      syncSceneVisibility();
      updatePlayButton();
      applySimulationState(simTime);
    }
  });
}
if (ui.btnPresentAutotour) {
  ui.btnPresentAutotour.addEventListener('click', () => {
    autoTourEnabled = !autoTourEnabled;
    if (autoTourEnabled) {
      manualOverrideUntilMs = 0;
      lastDirectorShotId = null;
      syncDirectorCamera(applySimulationState(simTime), false);
    }
    updateAutoTourButton();
  });
}
if (ui.btnPresentTheme) {
  ui.btnPresentTheme.addEventListener('click', () => {
    setStudioTheme(studioTheme === 'dark' ? 'light' : 'dark');
  });
}
if (ui.btnPresentFullscreen) {
  ui.btnPresentFullscreen.addEventListener('click', toggleFullscreen);
}
if (ui.btnPresentPlay) {
  ui.btnPresentPlay.addEventListener('click', () => ui.btnPlay.click());
}
if (ui.btnPresentRestart) {
  ui.btnPresentRestart.addEventListener('click', () => {
    presentEndHoldSec = 0;
    manualOverrideUntilMs = 0;
    lastDirectorShotId = null;
    ui.btnRestart.click();
  });
}
if (ui.btnPresentSpeed) {
  const speeds = [1, 1.5, 2, 0.5];
  ui.btnPresentSpeed.addEventListener('click', () => {
    const idx = speeds.indexOf(playbackSpeed);
    playbackSpeed = speeds[(idx + 1) % speeds.length];
    ui.btnPresentSpeed.textContent = `${playbackSpeed}×`;
    ui.speedButtons.forEach((b) =>
      b.classList.toggle('active', parseFloat(b.dataset.speed || '1') === playbackSpeed)
    );
  });
}
if (ui.presentProgressTrack) {
  ui.presentProgressTrack.addEventListener('click', (e) => {
    const rect = ui.presentProgressTrack.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    presentEndHoldSec = 0;
    simTime = frac * getCurrentDuration();
    applySimulationState(simTime);
  });
}
document.addEventListener('fullscreenchange', () => {
  if (ui.btnPresentFullscreen) {
    const isFs = Boolean(document.fullscreenElement);
    ui.btnPresentFullscreen.textContent = isFs ? 'ออกเต็มจอ' : 'เต็มจอ';
    ui.btnPresentFullscreen.classList.toggle('active', isFs);
  }
});

ui.btnWhSol2.addEventListener('click', () => {
  warehouseOptions.solution = 'sol2';
  resetWarehouseTimeline(true);
});

ui.btnWhStockOk.addEventListener('click', () => {
  warehouseOptions.subWarehouseStock = 'available';
  resetWarehouseTimeline(true);
});

ui.btnWhStockEmpty.addEventListener('click', () => {
  warehouseOptions.solution = 'sol2'; // Out-of-stock test applies to Solution 2 detour!
  warehouseOptions.subWarehouseStock = 'empty';
  resetWarehouseTimeline(true);
});

// Interactive Raycaster Click on Allowed Urgent Drop Zone (Scenario 4)
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let pointerDownXY = null;

renderer.domElement.addEventListener('pointerdown', (e) => {
  pointerDownXY = { x: e.clientX, y: e.clientY };
});

renderer.domElement.addEventListener('pointerup', (e) => {
  if (!pointerDownXY) return;
  const dist = Math.hypot(e.clientX - pointerDownXY.x, e.clientY - pointerDownXY.y);
  pointerDownXY = null;
  if (dist > 6) return; // Ignore OrbitControls drag

  if (activeScene !== 'orderPick' || orderPickOptions.scenario !== 'urgent') return;

  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObject(orderPickScene.urgentZoneMesh, false);
  if (hits.length > 0) {
    const pt = hits[0].point;
    const uz = ORDER_PICK_CONFIG.urgentZone;
    const x = Math.max(uz.minX + 0.15, Math.min(uz.maxX - 0.15, pt.x));
    const z = Math.max(uz.minZ + 0.15, Math.min(uz.maxZ - 0.15, pt.z));
    orderPickOptions.urgentPin = { x: Number(x.toFixed(2)), z: Number(z.toFixed(2)) };
    resetOrderPickTimeline(true);
  } else {
    ui.opUrgentPinReadout.textContent =
      `กรุณาคลิกภายในกรอบสีม่วงเท่านั้น (หมุดปัจจุบัน: ${orderPickOptions.urgentPin.x.toFixed(1)}, ${orderPickOptions.urgentPin.z.toFixed(1)})`;
  }
});

// Shared playback buttons
ui.btnPlay.addEventListener('click', () => {
  const dur = getCurrentDuration();
  if (
    !playing &&
    (activeScene === 'kitting' ||
      activeScene === 'stationA' ||
      activeScene === 'orderPick' ||
      activeScene === 'warehouse') &&
    simTime >= dur - 0.05
  ) {
    simTime = 0;
  }
  playing = !playing;
  updatePlayButton();
});

ui.btnRestart.addEventListener('click', () => {
  simTime = 0;
  playing = true;
  updatePlayButton();
  applySimulationState(simTime);
});

ui.speedButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    playbackSpeed = parseFloat(btn.dataset.speed || '1');
    ui.speedButtons.forEach((b) => b.classList.toggle('active', b === btn));
  });
});

ui.slider.addEventListener('pointerdown', () => {
  isScrubbing = true;
});
ui.slider.addEventListener('pointerup', () => {
  isScrubbing = false;
});
ui.slider.addEventListener('input', (e) => {
  simTime = parseFloat(e.target.value);
  applySimulationState(simTime);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !['BUTTON', 'SELECT', 'INPUT'].includes(document.activeElement?.tagName)) {
    e.preventDefault();
    ui.btnPlay.click();
  } else if (e.key === '1') {
    if (activeScene === 'warehouse') flyCameraTo('whOverview');
    else if (activeScene === 'orderPick') flyCameraTo('orderOverview');
    else if (activeScene === 'stationA') flyCameraTo('stationAOblique');
    else flyCameraTo(activeScene === 'kitting' ? 'stationAKitting' : 'overview');
  } else if (e.key === '2') {
    if (activeScene === 'warehouse') {
      flyCameraTo('whStationAClose');
    } else if (activeScene === 'orderPick') {
      flyCameraTo('orderPickClose');
    } else if (activeScene === 'stationA') {
      flyCameraTo('stationATop');
    } else if (activeScene === 'kitting') {
      flyCameraTo('transportOverview');
    } else {
      ui.btnStationB.click();
    }
  } else if (e.key === '3') {
    if (activeScene === 'warehouse') flyCameraTo('whSubWarehouseClose');
    else if (activeScene === 'orderPick') flyCameraTo('orderHandoffClose');
    else if (activeScene === 'stationA') flyCameraTo('stationASide');
  } else if (e.key === 'h' || e.key === 'H') {
    if (!['SELECT', 'INPUT'].includes(document.activeElement?.tagName)) {
      toggleHudVisibility();
    }
  } else if (e.key === 'p' || e.key === 'P') {
    if (!['SELECT', 'INPUT'].includes(document.activeElement?.tagName)) {
      setPresentMode(!presentMode, { startFresh: !presentMode });
    }
  } else if (e.key === 'l' || e.key === 'L') {
    if (!['SELECT', 'INPUT'].includes(document.activeElement?.tagName)) {
      setStudioTheme(studioTheme === 'dark' ? 'light' : 'dark');
    }
  } else if (e.key === 'f' || e.key === 'F') {
    if (!['SELECT', 'INPUT'].includes(document.activeElement?.tagName)) {
      toggleFullscreen();
    }
  } else if ((e.key === 'a' || e.key === 'A') && presentMode) {
    if (!['SELECT', 'INPUT'].includes(document.activeElement?.tagName)) {
      ui.btnPresentAutotour?.click();
    }
  } else if (e.key === 'Escape' && presentMode && !document.fullscreenElement) {
    setPresentMode(false);
  } else if (e.key === '4' && activeScene === 'orderPick') {
    flyCameraTo('orderDeliveryClose');
  }
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Debug & verification API for automated inspection
window.__capstoneSim = {
  setScene(sceneId, instant = true) {
    switchScene(sceneId, instant);
  },
  setKittingOptions(opts = {}) {
    if (opts.order) kittingOptions.order = opts.order;
    if (opts.fault) kittingOptions.fault = opts.fault;
    if (typeof opts.transportEnabled === 'boolean') {
      kittingOptions.transportEnabled = opts.transportEnabled;
    }
    resetKittingTimeline();
  },
  setStationAOptions(opts = {}) {
    if (opts.setKey) stationAOptions.setKey = opts.setKey;
    if (opts.fault) stationAOptions.fault = opts.fault;
    resetStationATimeline(false);
  },
  setOrderPickOptions(opts = {}) {
    if (opts.scenario) orderPickOptions.scenario = opts.scenario;
    if (opts.fault) orderPickOptions.fault = opts.fault;
    if (typeof opts.stopoverEnabled === 'boolean') {
      orderPickOptions.stopoverEnabled = opts.stopoverEnabled;
    }
    if (opts.urgentOrder) {
      orderPickOptions.urgentOrder = { ...orderPickOptions.urgentOrder, ...opts.urgentOrder };
    }
    if (opts.urgentPin) {
      orderPickOptions.urgentPin = { ...opts.urgentPin };
    }
    resetOrderPickTimeline(false);
  },
  setWarehouseOptions(opts = {}) {
    if (opts.solution) warehouseOptions.solution = opts.solution;
    if (opts.subWarehouseStock) warehouseOptions.subWarehouseStock = opts.subWarehouseStock;
    resetWarehouseTimeline(false);
  },
  setTime(t, pauseSim = true) {
    const dur = getCurrentDuration();
    simTime =
      activeScene === 'kitting' ||
      activeScene === 'stationA' ||
      activeScene === 'orderPick' ||
      activeScene === 'warehouse'
        ? Math.max(0, Math.min(dur, t))
        : ((t % dur) + dur) % dur;
    if (pauseSim) {
      playing = false;
      updatePlayButton();
    }
    return applySimulationState(simTime);
  },
  setView(presetName, instant = true) {
    flyCameraTo(presetName, instant);
  },
  setCamera(pos, target, fov = 32) {
    camTransition = null;
    camera.position.set(pos[0], pos[1], pos[2]);
    controls.target.set(target[0], target[1], target[2]);
    camera.fov = fov;
    camera.updateProjectionMatrix();
    controls.update();
  },
  play() {
    playing = true;
    updatePlayButton();
  },
  pause() {
    playing = false;
    updatePlayButton();
  },
  setPresentMode(enabled, startFresh = false) {
    setPresentMode(Boolean(enabled), { startFresh });
  },
  setStudioTheme(theme) {
    setStudioTheme(theme);
  },
  setAutoTour(enabled) {
    autoTourEnabled = Boolean(enabled);
    if (autoTourEnabled) {
      manualOverrideUntilMs = 0;
      lastDirectorShotId = null;
      syncDirectorCamera(applySimulationState(simTime), true);
    }
    updateAutoTourButton();
  },
  getState() {
    if (activeScene === 'warehouse') {
      return evaluateWarehouseSimulation(simTime, warehouseOptions);
    }
    if (activeScene === 'orderPick') {
      return evaluateOrderPickSimulation(simTime, orderPickOptions);
    }
    if (activeScene === 'stationA') {
      return evaluateStationASimulation(simTime, stationAOptions);
    }
    return activeScene === 'kitting'
      ? evaluateKittingSimulation(simTime, kittingOptions)
      : evaluateSimulation(simTime);
  },
};

// ---------------------------------------------------------------------------
// 6. Render Loop
// ---------------------------------------------------------------------------
ui.slider.max = String(TIMING.totalDuration);
syncSceneVisibility();
applySimulationState(simTime);
let lastFrameMs = performance.now();

function animate(nowMs) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (nowMs - lastFrameMs) / 1000);
  lastFrameMs = nowMs;

  if (playing && !isScrubbing) {
    const dur = getCurrentDuration();
    if (
      activeScene === 'kitting' ||
      activeScene === 'stationA' ||
      activeScene === 'orderPick' ||
      activeScene === 'warehouse'
    ) {
      simTime += dt * playbackSpeed;
      if (simTime >= dur) {
        simTime = dur;
        if (presentMode && autoTourEnabled) {
          presentEndHoldSec += dt;
          if (presentEndHoldSec >= 3.0) {
            presentEndHoldSec = 0;
            simTime = 0;
            lastDirectorShotId = null;
          }
        } else {
          playing = false;
          updatePlayButton();
        }
      }
      applySimulationState(simTime);
    } else {
      simTime = (simTime + dt * playbackSpeed) % TIMING.totalDuration;
      applySimulationState(simTime);
    }
  }

  if (camTransition) {
    camTransition.elapsed += dt;
    const rawU = Math.min(1, camTransition.elapsed / camTransition.duration);
    const ease = rawU * rawU * (3 - 2 * rawU);
    camera.position.lerpVectors(camTransition.startPos, camTransition.endPos, ease);
    controls.target.lerpVectors(camTransition.startTarget, camTransition.endTarget, ease);
    camera.fov = THREE.MathUtils.lerp(camTransition.startFov, camTransition.endFov, ease);
    camera.updateProjectionMatrix();
    if (rawU >= 1) {
      camTransition = null;
    }
  }

  controls.update();
  renderer.render(scene, camera);
}

requestAnimationFrame(animate);
