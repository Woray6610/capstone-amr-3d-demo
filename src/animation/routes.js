import { ROUTES } from '../config/simulationConfig.js';

function straight(x0, z0, x1, z1) {
  const dx = x1 - x0;
  const dz = z1 - z0;
  const yaw = -Math.atan2(dz, dx);
  return {
    length: Math.hypot(dx, dz),
    pose: (u) => ({ x: x0 + dx * u, y: 0, z: z0 + dz * u, yaw }),
  };
}

function corner(x, z, radius, angle0) {
  return {
    length: radius * Math.PI / 2,
    pose(u) {
      const angle = angle0 - u * Math.PI / 2;
      return {
        x: x + radius * Math.cos(angle),
        y: 0,
        z: z + radius * Math.sin(angle),
        yaw: Math.PI / 2 - angle,
      };
    },
  };
}

function makeLeg(segments) {
  const length = segments.reduce((sum, segment) => sum + segment.length, 0);
  return {
    length,
    pose(progress) {
      let remaining = Math.max(0, Math.min(1, progress)) * length;
      for (const segment of segments) {
        if (remaining <= segment.length) return segment.pose(remaining / segment.length);
        remaining -= segment.length;
      }
      return segments.at(-1).pose(1);
    },
  };
}

function makeLoop({ left, right, upperZ, lowerZ, radius }) {
  const l = left.x;
  const r = right.x;
  const upperCorner = upperZ + radius;
  const lowerCorner = lowerZ - radius;
  return {
    lower: makeLeg([
      straight(l, left.z, l, lowerCorner),
      corner(l + radius, lowerCorner, radius, Math.PI),
      straight(l + radius, lowerZ, r - radius, lowerZ),
      corner(r - radius, lowerCorner, radius, Math.PI / 2),
      straight(r, lowerCorner, r, right.z),
    ]),
    upper: makeLeg([
      straight(r, right.z, r, upperCorner),
      corner(r - radius, upperCorner, radius, 0),
      straight(r - radius, upperZ, l + radius, upperZ),
      corner(l + radius, upperCorner, radius, -Math.PI / 2),
      straight(l, upperCorner, l, left.z),
    ]),
  };
}

// The floor markings and animation sample the same two one-way paths.
export const LOOPS = {
  mobile: makeLoop(ROUTES.mobile),
  transport: makeLoop(ROUTES.transport),
};

export function localPoint(pose, x, y, z) {
  const cos = Math.cos(pose.yaw);
  const sin = Math.sin(pose.yaw);
  return {
    x: pose.x + x * cos + z * sin,
    y: pose.y + y,
    z: pose.z - x * sin + z * cos,
  };
}
