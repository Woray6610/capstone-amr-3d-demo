/**
 * Realistic Differential-Drive AMR Path & Fillet-Arc Motion Utility
 *
 * Eliminates "crab-walking / sideways drifting / snapping at 90° corners":
 * - Replaces sharp polyline vertices with true rounded Bezier/fillet arcs (default radius 0.55 m)
 * - Samples arc-length-parameterized (x, z) and exact forward tangent heading atan2(-dz, dx)
 * - Supports optional reverse driving (heading = tangent + PI) for crisp straight backing into docks
 * - Never blends an arbitrary 180° endYaw while sliding forward; use an explicit stationary pivot!
 */

export function smoothstep(edge0, edge1, x) {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const u = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return u * u * (3 - 2 * u);
}

export function lerp(a, b, u) {
  return a + (b - a) * u;
}

export function lerpAngle(a, b, u) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * u;
}

/**
 * Remove duplicate/collinear consecutive points and replace sharp corners with smooth rounded fillets.
 */
export function buildFilletPoints(rawPts, radius = 0.55, arcSteps = 10) {
  if (!rawPts || rawPts.length <= 2) return rawPts ? rawPts.map((p) => ({ x: p.x, z: p.z })) : [];

  // 1. Deduplicate near-identical consecutive points
  const pts = [{ x: rawPts[0].x, z: rawPts[0].z }];
  for (let i = 1; i < rawPts.length; i++) {
    const prev = pts[pts.length - 1];
    if (Math.hypot(rawPts[i].x - prev.x, rawPts[i].z - prev.z) > 0.03) {
      pts.push({ x: rawPts[i].x, z: rawPts[i].z });
    }
  }
  if (pts.length <= 2) return pts;

  // 2. Round every interior corner with a smooth quadratic fillet curve tangent to both legs
  const out = [{ x: pts[0].x, z: pts[0].z }];
  for (let i = 1; i < pts.length - 1; i++) {
    const pPrev = pts[i - 1];
    const pCurr = pts[i];
    const pNext = pts[i + 1];

    const v1x = pCurr.x - pPrev.x;
    const v1z = pCurr.z - pPrev.z;
    const len1 = Math.hypot(v1x, v1z);

    const v2x = pNext.x - pCurr.x;
    const v2z = pNext.z - pCurr.z;
    const len2 = Math.hypot(v2x, v2z);

    if (len1 < 1e-4 || len2 < 1e-4) continue;

    const u1x = v1x / len1;
    const u1z = v1z / len1;
    const u2x = v2x / len2;
    const u2z = v2z / len2;

    // Skip nearly collinear points
    const dot = u1x * u2x + u1z * u2z;
    if (dot > 0.995) {
      out.push({ x: pCurr.x, z: pCurr.z });
      continue;
    }

    const trim = Math.min(radius, len1 * 0.44, len2 * 0.44);
    const pA = { x: pCurr.x - u1x * trim, z: pCurr.z - u1z * trim };
    const pB = { x: pCurr.x + u2x * trim, z: pCurr.z + u2z * trim };

    for (let s = 0; s <= arcSteps; s++) {
      const k = s / arcSteps;
      const inv = 1 - k;
      // Quadratic Bezier tangent to leg1 at pA and leg2 at pB -> C1 smooth heading!
      out.push({
        x: inv * inv * pA.x + 2 * inv * k * pCurr.x + k * k * pB.x,
        z: inv * inv * pA.z + 2 * inv * k * pCurr.z + k * k * pB.z,
      });
    }
  }
  out.push({ x: pts[pts.length - 1].x, z: pts[pts.length - 1].z });
  return out;
}

/**
 * Sample an arc-length-parameterized smooth fillet curve.
 * Heading is ALWAYS the true geometric tangent of motion (zero sideways crabbing!).
 * Set `reverse: true` for smooth straight backing into a dock.
 */
export function sampleFilletPath(rawPts, u, { radius = 0.55, reverse = false, fallbackYaw = 0 } = {}) {
  const pts = buildFilletPoints(rawPts, radius, 10);
  if (pts.length === 0) return { x: 0, z: 0, yaw: fallbackYaw, dist: 0 };
  if (pts.length === 1) return { x: pts[0].x, z: pts[0].z, yaw: fallbackYaw, dist: 0 };

  const cum = [0];
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    total += Math.hypot(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z);
    cum.push(total);
  }
  if (total < 1e-5) return { x: pts[0].x, z: pts[0].z, yaw: fallbackYaw, dist: 0 };

  const evalAtDist = (d) => {
    const target = Math.max(0, Math.min(total, d));
    for (let i = 0; i < cum.length - 1; i++) {
      if (cum[i + 1] >= target || i === cum.length - 2) {
        const segLen = cum[i + 1] - cum[i];
        const loc = segLen > 1e-6 ? (target - cum[i]) / segLen : 1;
        return {
          x: lerp(pts[i].x, pts[i + 1].x, loc),
          z: lerp(pts[i].z, pts[i + 1].z, loc),
        };
      }
    }
    return { x: pts[pts.length - 1].x, z: pts[pts.length - 1].z };
  };

  const clampedU = Math.max(0, Math.min(1, u));
  const dist = clampedU * total;
  const pos = evalAtDist(dist);

  // Finite-difference tangent over ±0.04 m for rock-solid C1 smooth heading
  const eps = Math.min(0.04, total * 0.25);
  const pBack = evalAtDist(Math.max(0, dist - eps));
  const pFwd = evalAtDist(Math.min(total, dist + eps));
  const dx = pFwd.x - pBack.x;
  const dz = pFwd.z - pBack.z;

  let yaw = Math.hypot(dx, dz) > 1e-6 ? Math.atan2(-dz, dx) : fallbackYaw;
  if (reverse) yaw += Math.PI;

  return { x: pos.x, z: pos.z, yaw, dist };
}
