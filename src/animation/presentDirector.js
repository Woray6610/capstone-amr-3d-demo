/**
 * Presentation Mode Director & Live Banner Formatter (inspired by Teardown film.js / live.js)
 *
 * Pure state-driven camera choreography:
 * - Picks the highest-value camera framing directly from live simulation state
 *   (so it stays 100% synchronized across all scenarios, faults, and speeds).
 * - Never fights manual OrbitControls: main.js yields for 12s whenever the presenter drags or zooms.
 */

export const DIRECTOR_EXTRA_CAMERAS = {
  // Order-Picking: close-up of T-EXTRA stopover table & M1 topping up Crystal
  orderStopoverClose: {
    position: [0.45, 3.25, 0.35],
    target: [0.20, 0.85, -2.45],
    fov: 35,
  },
  // Order-Picking: medium hero shot of pulsing 3D red HOLD beacon on M1
  orderHoldClose: {
    position: [-2.15, 3.65, 2.35],
    target: [-4.55, 1.05, -1.25],
    fov: 36,
  },
  // Warehouse: close-up of Out-of-Stock Buffer Spur + Empty Sub-Warehouse sign
  whBufferHoldClose: {
    position: [-1.45, 4.15, 4.85],
    target: [-1.40, 0.72, -0.45],
    fov: 37,
  },
  // Warehouse: arrival hero shot at matching-height Production Line roller infeed
  whLineArrivalClose: {
    position: [3.25, 3.65, 4.10],
    target: [4.85, 0.55, -0.60],
    fov: 35,
  },
};

/**
 * Resolve the recommended director camera shot for the current simulation frame.
 * Returns { id: string, label: string, duration?: number }.
 */
export function selectDirectorShot(activeScene, state, options = {}) {
  if (!state) return { id: 'overview', label: 'ภาพรวม' };

  if (activeScene === 'orderPick') {
    const code = state.phase?.code || '';

    if (state.isHold || code.startsWith('HOLD_')) {
      return { id: 'orderHoldClose', label: 'เจาะจุดค้าง (HOLD)', duration: 1.0 };
    }
    if (state.isHandoffActive || code === 'HUB_BOX_HANDOFF') {
      return { id: 'orderHandoffClose', label: 'สะพานลูกกลิ้งส่งต่อกล่อง', duration: 1.05 };
    }
    if (code === 'UR_PICK_STOPOVER' || code === 'M1_TO_STOPOVER' || code === 'QR_SCAN_STOPOVER') {
      return { id: 'orderStopoverClose', label: 'แวะโต๊ะเสริม (T-EXTRA)', duration: 1.05 };
    }
    if (
      state.cameraScan?.active ||
      code.startsWith('QR_SCAN') ||
      code.startsWith('PICK_BOTTLE') ||
      code === 'UR_PICK_BOTTLE'
    ) {
      return { id: 'orderPickClose', label: 'ใกล้: สแกน QR & หยิบของ', duration: 1.05 };
    }
    if ((state.activeDeliveringAmrs?.length || 0) > 1) {
      return { id: 'orderOverview', label: 'ภาพรวม: รถส่งพร้อมกัน', duration: 1.15 };
    }
    if (code === 'DELIVERY_COMPLETE') {
      return { id: 'orderOverview', label: 'ภาพรวม: ส่งครบแล้ว', duration: 1.15 };
    }
    if (
      (code.includes('DELIVER') || code.includes('ARRIVE')) &&
      options.scenario !== 'urgent' &&
      options.scenario !== 'triple'
    ) {
      return { id: 'orderDeliveryClose', label: 'ใกล้: จุดส่งปลายทาง', duration: 1.05 };
    }
    return { id: 'orderOverview', label: 'ภาพรวมระบบ', duration: 1.15 };
  }

  if (activeScene === 'warehouse') {
    const code = state.phase?.code || '';

    if (state.isOutOfStockHold && (code === 'HOLD_WAIT_STOCK' || state.time >= 3.2)) {
      return { id: 'whBufferHoldClose', label: 'ช่อง Buffer กันสายพานตัน', duration: 1.05 };
    }
    if (
      code === 'STATION_A_UR_LOAD_BOX' ||
      code === 'DISPATCH_AMR_NO_ARM' ||
      code === 'DISPATCH_AMR_WITH_UR'
    ) {
      return { id: 'whStationAClose', label: 'ใกล้: Station A ยกกล่อง', duration: 1.05 };
    }
    if (code === 'SUB_WH_QR_SCAN' || code === 'MOBILE_UR_TOPUP_CRYSTAL') {
      return { id: 'whSubWarehouseClose', label: 'ใกล้: คลังย่อยเติม Crystal', duration: 1.05 };
    }
    if (code === 'LINE_UNLOAD_BOX' || code === 'DELIVERED_PRODUCTION_LINE') {
      return { id: 'whLineArrivalClose', label: 'ใกล้: ถ่ายกล่องลงไลน์ผลิต', duration: 1.05 };
    }
    return { id: 'whOverview', label: 'ภาพรวมโรงงาน', duration: 1.15 };
  }

  if (activeScene === 'stationA') {
    const code = state.phase?.code || '';
    if (code.includes('QC') || code.includes('KIT') || code.includes('PLACE_EMPTY')) {
      return { id: 'stationATop', label: 'มุมบน: ผังจัดชุด & กล้อง QC', duration: 1.05 };
    }
    if (code.includes('SENSOR') || code.includes('MIR') || code.includes('DEPART') || code.includes('HOLD_ARM')) {
      return { id: 'stationASide', label: 'มุมข้าง: แนวเซนเซอร์ & MiR200', duration: 1.05 };
    }
    return { id: 'stationAOblique', label: 'มุมเฉียงสถานี A', duration: 1.1 };
  }

  if (activeScene === 'kitting') {
    const code = state.phase?.code || '';
    if (code.includes('HANDOFF') || code.includes('STATION_B')) {
      return { id: 'stationBHandoff', label: 'ใกล้: ส่งต่อที่สถานี B', duration: 1.05 };
    }
    if (options.transportEnabled && (code.includes('TRANSPORT') || code.includes('MOVE') || code.includes('STATION_C'))) {
      return { id: 'transportOverview', label: 'ภาพรวม A–B–C', duration: 1.1 };
    }
    return { id: 'stationAKitting', label: 'ใกล้: จัดชุด & กล้อง QC', duration: 1.05 };
  }

  // Default: original A-B-C scene
  const code = state.phase?.code || '';
  if (code.includes('STATION_B') || code.includes('HANDOFF') || state.sensors?.stationBConfirmed) {
    return { id: 'stationB', label: 'ใกล้: ส่งต่อที่สถานี B', duration: 1.0 };
  }
  return { id: 'overview', label: 'ภาพรวม A–B–C', duration: 1.1 };
}

/**
 * Format compact, projector-readable narrative subtitle and KPI badge for Present Mode.
 */
export function formatPresentBanner(activeScene, state) {
  if (!state) {
    return {
      subtitle: 'กำลังเตรียมฉากจำลอง…',
      kpiText: 'พร้อมนำเสนอ',
      kpiTone: 'neutral',
      progress: 0,
      timeText: '00.0s',
    };
  }

  const dur = Math.max(0.01, state.totalDuration || 56);
  const progress = Math.max(0, Math.min(1, (state.time || 0) / dur));
  const timeText = `${(state.time || 0).toFixed(1).padStart(4, '0')}s / ${dur.toFixed(1)}s`;
  const subtitle = state.phase?.label || '';

  if (activeScene === 'orderPick') {
    if (state.isHold) {
      return {
        subtitle,
        kpiText: 'HOLD · ค้างก่อนขั้นส่ง',
        kpiTone: 'hold',
        progress,
        timeText,
      };
    }
    if (state.isHandoffActive && state.handoffInfo) {
      return {
        subtitle,
        kpiText: `สะพานส่งต่อ: ${state.handoffInfo.sender} → ${state.handoffInfo.receiver}`,
        kpiTone: 'cyan',
        progress,
        timeText,
      };
    }
    if ((state.activeDeliveringAmrs?.length || 0) > 1) {
      return {
        subtitle,
        kpiText: `ส่งพร้อมกัน: ${state.activeDeliveringAmrs.join(' + ')}`,
        kpiTone: 'mint',
        progress,
        timeText,
      };
    }
    const activeOrd =
      state.orderSummaries?.find((o) => o.statusTone !== 'mint' && o.statusText !== 'รอจัดชุด') ||
      state.orderSummaries?.[state.orderSummaries.length - 1];
    if (activeOrd) {
      const sReq = activeOrd.required.singha;
      const cReq = activeOrd.required.crystal;
      const totalPicked = activeOrd.picked.singha + activeOrd.picked.crystal;
      const totalReq = sReq + cReq;
      const done = state.phase?.code === 'DELIVERY_COMPLETE';
      return {
        subtitle,
        kpiText: done
          ? `ส่งครบแล้ว (${totalPicked}/${totalReq}) · ${activeOrd.courierId}`
          : `${activeOrd.boxId}: ${totalPicked}/${totalReq} ขวด · ${activeOrd.courierId} → ${activeOrd.destLabel}`,
        kpiTone: done ? 'mint' : 'cyan',
        progress,
        timeText,
      };
    }
  }

  if (activeScene === 'warehouse') {
    if (state.isOutOfStockHold) {
      return {
        subtitle,
        kpiText: 'รอสินค้า · แยกพัก Buffer (2/3)',
        kpiTone: 'hold',
        progress,
        timeText,
      };
    }
    const tone =
      state.completenessTone === 'confirmed'
        ? 'mint'
        : state.completenessTone === 'hold'
        ? 'hold'
        : 'cyan';
    return {
      subtitle,
      kpiText: `${state.completenessBadge} · ${state.selectedAmrText}`,
      kpiTone: tone,
      progress,
      timeText,
    };
  }

  if (activeScene === 'stationA') {
    const isHold =
      state.cameraQc?.status === 'HOLD' ||
      state.arm?.blockingMir ||
      state.photoSensor?.status === 'UNCONFIRMED';
    const isDone = state.photoSensor?.status === 'DEPARTED';
    return {
      subtitle,
      kpiText: isHold
        ? 'HOLD · รอเงื่อนไขครบก่อนรถออก'
        : isDone
        ? 'MiR200 ยืนยันครบ · ออกส่งแล้ว'
        : `${state.recipe?.label || 'Set A'} · ${state.mir200?.statusLabel || ''}`,
      kpiTone: isHold ? 'hold' : isDone ? 'mint' : 'cyan',
      progress,
      timeText,
    };
  }

  if (activeScene === 'kitting') {
    const tone =
      state.qc?.status === 'HOLD' ? 'hold' : state.qc?.status === 'PASS' ? 'mint' : 'cyan';
    return {
      subtitle,
      kpiText: state.qc?.badgeText || 'จัดชุด A/B',
      kpiTone: tone,
      progress,
      timeText,
    };
  }

  return {
    subtitle,
    kpiText: state.sensors?.stationBConfirmed
      ? `รอบ ${state.round}/2 · เซนเซอร์ B ยืนยันแล้ว`
      : `รอบ ${state.round}/2 · ผู้รับ ${state.recipientId}`,
    kpiTone: state.sensors?.stationBConfirmed ? 'mint' : 'cyan',
    progress,
    timeText,
  };
}
