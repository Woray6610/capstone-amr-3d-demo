# Capstone AMR 3D Demo (`capstone-amr-3d-demo`)

Interactive Three.js + Vite 3D simulation for Smart Factory Capstone presentation, featuring 5 selectable scenes, Presentation Mode with Auto-Tour, Projector-friendly Light/Dark Studio themes, CAD-style middle-mouse panning, and automated 0.1s-step physical collision verification.

## Scenes Included
1. **ส่งตะกร้า A–B–C** (`abc`) — Multi-AMR one-way loops with Station B handoff sensor
2. **UR จัดชุด A/B + ตรวจด้วยกล้อง** (`kitting`) — Table kitting & simulated camera QC
3. **สถานี A · จัดชุดและรับตะกร้าขึ้น MiR200** (`stationA`) — Separated table QC vs MiR200 photoelectric sensor → WISE-4012
4. **Part 1 · หยิบตามออเดอร์และส่งถึงจุดรับ (Lab ชั้น 9)** (`orderPick`) — Side-picking mobile UR (`M1`) across tables `T1–T5`, Powered Roller Bridge handoff to `M2/M3`, Empty Box Dispenser, Urgent drop zone, Stopover table, and Fault HOLD states
5. **Part 2 · Warehouse · ส่งกล่องตามออเดอร์ (ขยายผลโรงงาน)** (`warehouse`) — Main warehouse conveyor, inline completeness gate, Solution 1 (`AMR-T` direct) vs Solution 2 (`AMR-UR` detour to Sub-Warehouse with QR scan), Pneumatic Side Pusher → Buffer Spur on out-of-stock, and flush Production Line roller unload

## Quick Start
```bash
npm install
npm run dev
```

## Build & Collision Audit
```bash
node scripts/collisionAudit.mjs
npm run build
```

## Controls & Presentation Shortcuts
- **Left Drag**: Orbit 360°
- **Middle Drag / Right Drag**: Pan X/Y (screen space)
- **Scroll Wheel**: Zoom
- **`P`**: Toggle Presentation Mode (`Auto-Tour` + clean subtitle/KPI banner + 1-click `Lab ↔ โรงงาน` switcher)
- **`L`**: Toggle Dark Studio / Light Studio (projector-friendly)
- **`A`**: Toggle Auto-Tour (in Presentation Mode)
- **`F`**: Toggle Fullscreen
- **`H`**: Hide/Show HUD (in Normal Mode)
- **`Space`**: Play / Pause
