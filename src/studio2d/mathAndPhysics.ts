import type {
  CameraKeyframe25D,
  EaseMode,
  IKTargetsState,
  PuppetKeyframe,
  SmartBonesState,
} from "./studioTypes";

/* -------------------------------------------------------------------------- */
/* Keyframe Curve Easing & Interpolation                                      */
/* -------------------------------------------------------------------------- */

export function applyEase(t: number, mode: EaseMode): number {
  const x = Math.max(0, Math.min(1, t));
  switch (mode) {
    case "step":
      return x >= 1 ? 1 : 0;
    case "linear":
      return x;
    case "overshoot": {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      const xm = x - 1;
      return 1 + c3 * xm * xm * xm + c1 * xm * xm;
    }
    case "bounce": {
      const n1 = 7.5625;
      const d1 = 2.75;
      if (x < 1 / d1) return n1 * x * x;
      if (x < 2 / d1) {
        const x2 = x - 1.5 / d1;
        return n1 * x2 * x2 + 0.75;
      }
      if (x < 2.5 / d1) {
        const x3 = x - 2.25 / d1;
        return n1 * x3 * x3 + 0.9375;
      }
      const x4 = x - 2.625 / d1;
      return n1 * x4 * x4 + 0.984375;
    }
    case "easeInOut":
    default:
      return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function lerpSmart(a: SmartBonesState, b: SmartBonesState, f: number): SmartBonesState {
  return {
    headTurn: lerp(a.headTurn, b.headTurn, f),
    headTilt: lerp(a.headTilt, b.headTilt, f),
    bodyTurn: lerp(a.bodyTurn, b.bodyTurn, f),
    eyeLookX: lerp(a.eyeLookX, b.eyeLookX, f),
    eyeLookY: lerp(a.eyeLookY, b.eyeLookY, f),
    browMood: lerp(a.browMood, b.browMood, f),
    smile: lerp(a.smile, b.smile, f),
    mouthOpen: lerp(a.mouthOpen, b.mouthOpen, f),
    blinkL: lerp(a.blinkL, b.blinkL, f),
    blinkR: lerp(a.blinkR, b.blinkR, f),
  };
}

function lerpIK(a: IKTargetsState, b: IKTargetsState, f: number): IKTargetsState {
  return {
    enabled: f < 0.5 ? a.enabled : b.enabled,
    handL: [lerp(a.handL[0], b.handL[0], f), lerp(a.handL[1], b.handL[1], f)],
    handR: [lerp(a.handR[0], b.handR[0], f), lerp(a.handR[1], b.handR[1], f)],
    footL: [lerp(a.footL[0], b.footL[0], f), lerp(a.footL[1], b.footL[1], f)],
    footR: [lerp(a.footR[0], b.footR[0], f), lerp(a.footR[1], b.footR[1], f)],
  };
}

export function evaluatePuppetAt(keyframes: PuppetKeyframe[], time: number): PuppetKeyframe {
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  if (sorted.length === 0) {
    throw new Error("Puppet must have at least 1 keyframe");
  }
  if (time <= sorted[0].time) return sorted[0];
  if (time >= sorted[sorted.length - 1].time) return sorted[sorted.length - 1];

  let prev = sorted[0];
  let next = sorted[sorted.length - 1];
  for (let i = 0; i < sorted.length - 1; i++) {
    if (time >= sorted[i].time && time <= sorted[i + 1].time) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, next.time - prev.time);
  const f = applyEase((time - prev.time) / span, next.ease);

  const ffd: [number, number][] = prev.ffd.map((p, idx) => {
    const q = next.ffd[idx] ?? [0, 0];
    return [lerp(p[0], q[0], f), lerp(p[1], q[1], f)];
  });

  return {
    id: prev.id,
    time,
    ease: next.ease,
    x: lerp(prev.x, next.x, f),
    y: lerp(prev.y, next.y, f),
    scale: lerp(prev.scale, next.scale, f),
    squashX: lerp(prev.squashX, next.squashX, f),
    squashY: lerp(prev.squashY, next.squashY, f),
    facing: f < 0.5 ? prev.facing : next.facing,
    smart: lerpSmart(prev.smart, next.smart, f),
    ik: lerpIK(prev.ik, next.ik, f),
    ffd,
    handL: f < 0.5 ? prev.handL : next.handL,
    handR: f < 0.5 ? prev.handR : next.handR,
    viseme: f < 0.5 ? prev.viseme : next.viseme,
    say: prev.say,
  };
}

export function evaluateCameraAt(keyframes: CameraKeyframe25D[], time: number): CameraKeyframe25D {
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  if (sorted.length === 0) {
    return { id: "cam0", time: 0, ease: "easeInOut", x: 0, y: 0, zoom: 1, tilt: 0, parallax: 1 };
  }
  if (time <= sorted[0].time) return sorted[0];
  if (time >= sorted[sorted.length - 1].time) return sorted[sorted.length - 1];

  let prev = sorted[0];
  let next = sorted[sorted.length - 1];
  for (let i = 0; i < sorted.length - 1; i++) {
    if (time >= sorted[i].time && time <= sorted[i + 1].time) {
      prev = sorted[i];
      next = sorted[i + 1];
      break;
    }
  }
  const span = Math.max(0.001, next.time - prev.time);
  const f = applyEase((time - prev.time) / span, next.ease);
  return {
    id: prev.id,
    time,
    ease: next.ease,
    x: lerp(prev.x, next.x, f),
    y: lerp(prev.y, next.y, f),
    zoom: lerp(prev.zoom, next.zoom, f),
    tilt: lerp(prev.tilt, next.tilt, f),
    parallax: lerp(prev.parallax, next.parallax, f),
  };
}

/* -------------------------------------------------------------------------- */
/* 2-Bone Analytical Inverse Kinematics Solver                                */
/* -------------------------------------------------------------------------- */

export interface IKJointResult {
  root: [number, number];
  mid: [number, number];
  end: [number, number];
}

export function solve2BoneIK(
  rootX: number,
  rootY: number,
  targetX: number,
  targetY: number,
  L1: number,
  L2: number,
  bendSign: 1 | -1 = 1,
): IKJointResult {
  const dx = targetX - rootX;
  const dy = targetY - rootY;
  const maxReach = Math.max(4, L1 + L2 - 1.5);
  const minReach = Math.max(4, Math.abs(L1 - L2) + 2);
  let dist = Math.hypot(dx, dy);
  if (dist < 0.001) dist = 0.001;
  const clamped = Math.max(minReach, Math.min(maxReach, dist));

  const baseAngle = Math.atan2(dy, dx);
  const cosA = Math.max(-1, Math.min(1, (L1 * L1 + clamped * clamped - L2 * L2) / (2 * L1 * clamped)));
  const angleA = Math.acos(cosA);
  const theta1 = baseAngle + bendSign * angleA;

  const midX = rootX + Math.cos(theta1) * L1;
  const midY = rootY + Math.sin(theta1) * L1;
  const endX = rootX + (dx / dist) * clamped;
  const endY = rootY + (dy / dist) * clamped;

  return {
    root: [rootX, rootY],
    mid: [midX, midY],
    end: [endX, endY],
  };
}

/* -------------------------------------------------------------------------- */
/* Real-Time Damped Spring Simulation (Hair, Hat, Scarf Follow-Through)       */
/* -------------------------------------------------------------------------- */

export interface SpringNodeState {
  px: number;
  py: number;
  vx: number;
  vy: number;
}

const springMemory = new Map<string, SpringNodeState>();

export function stepSpringNode(
  key: string,
  targetX: number,
  targetY: number,
  dt: number,
  stiffness = 140,
  damping = 9,
): { dx: number; dy: number } {
  const safeDt = Math.max(0.001, Math.min(0.04, dt));
  let s = springMemory.get(key);
  if (!s) {
    s = { px: targetX, py: targetY, vx: 0, vy: 0 };
    springMemory.set(key, s);
  }
  const ax = (targetX - s.px) * stiffness - s.vx * damping;
  const ay = (targetY - s.py) * stiffness - s.vy * damping;
  s.vx += ax * safeDt;
  s.vy += ay * safeDt;
  s.px += s.vx * safeDt;
  s.py += s.vy * safeDt;
  // Clamp lag so huge teleports don't explode
  const dx = Math.max(-45, Math.min(45, s.px - targetX));
  const dy = Math.max(-45, Math.min(45, s.py - targetY));
  return { dx, dy };
}

/* -------------------------------------------------------------------------- */
/* 4x4 Free-Form Deformation (FFD) Triangle Mesh Texture Warper               */
/* -------------------------------------------------------------------------- */

function sampleBilinearGrid(
  ffd: [number, number][],
  u: number,
  v: number,
  w: number,
  h: number,
): [number, number] {
  const gx = u * 3;
  const gy = v * 3;
  const ix = Math.min(2, Math.floor(gx));
  const iy = Math.min(2, Math.floor(gy));
  const tx = gx - ix;
  const ty = gy - iy;

  const p00 = ffd[iy * 4 + ix] ?? [0, 0];
  const p10 = ffd[iy * 4 + (ix + 1)] ?? [0, 0];
  const p01 = ffd[(iy + 1) * 4 + ix] ?? [0, 0];
  const p11 = ffd[(iy + 1) * 4 + (ix + 1)] ?? [0, 0];

  const dx = lerp(lerp(p00[0], p10[0], tx), lerp(p01[0], p11[0], tx), ty);
  const dy = lerp(lerp(p00[1], p10[1], tx), lerp(p01[1], p11[1], tx), ty);
  return [u * w + dx, v * h + dy];
}

function drawTexturedTriangle(
  ctx: CanvasRenderingContext2D,
  img: HTMLCanvasElement,
  sx0: number,
  sy0: number,
  sx1: number,
  sy1: number,
  sx2: number,
  sy2: number,
  dx0: number,
  dy0: number,
  dx1: number,
  dy1: number,
  dx2: number,
  dy2: number,
) {
  const denom = sx0 * (sy1 - sy2) - sy0 * (sx1 - sx2) + (sx1 * sy2 - sx2 * sy1);
  if (Math.abs(denom) < 0.001) return;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(dx0, dy0);
  ctx.lineTo(dx1, dy1);
  ctx.lineTo(dx2, dy2);
  ctx.closePath();
  ctx.clip();

  const a = (dx0 * (sy1 - sy2) - sy0 * (dx1 - dx2) + (dx1 * sy2 - dx2 * sy1)) / denom;
  const b = (dy0 * (sy1 - sy2) - sy0 * (dy1 - dy2) + (dy1 * sy2 - dy2 * sy1)) / denom;
  const c = (sx0 * (dx1 - dx2) - dx0 * (sx1 - sx2) + (sx1 * dx2 - sx2 * dx1)) / denom;
  const d = (sx0 * (dy1 - dy2) - dy0 * (sx1 - sx2) + (sx1 * dy2 - sx2 * dy1)) / denom;
  const e = (sx0 * (sy1 * dx2 - sy2 * dx1) - sy0 * (sx1 * dx2 - sx2 * dx1) + dx0 * (sx1 * sy2 - sx2 * sy1)) / denom;
  const f = (sx0 * (sy1 * dy2 - sy2 * dy1) - sy0 * (sx1 * dy2 - sx2 * dy1) + dy0 * (sx1 * sy2 - sx2 * sy1)) / denom;

  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(img, 0, 0);
  ctx.restore();
}

export function renderFFDWarp(
  targetCtx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  ffd: [number, number][],
  subdivisions = 7,
) {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const hasWarp = ffd.some(([dx, dy]) => Math.abs(dx) > 0.25 || Math.abs(dy) > 0.25);
  if (!hasWarp) {
    targetCtx.drawImage(sourceCanvas, 0, 0);
    return;
  }

  for (let row = 0; row < subdivisions; row++) {
    const v0 = row / subdivisions;
    const v1 = (row + 1) / subdivisions;
    for (let col = 0; col < subdivisions; col++) {
      const u0 = col / subdivisions;
      const u1 = (col + 1) / subdivisions;

      const sx0 = u0 * w;
      const sy0 = v0 * h;
      const sx1 = u1 * w;
      const sy1 = v1 * h;

      const [dx00, dy00] = sampleBilinearGrid(ffd, u0, v0, w, h);
      const [dx10, dy10] = sampleBilinearGrid(ffd, u1, v0, w, h);
      const [dx01, dy01] = sampleBilinearGrid(ffd, u0, v1, w, h);
      const [dx11, dy11] = sampleBilinearGrid(ffd, u1, v1, w, h);

      drawTexturedTriangle(targetCtx, sourceCanvas, sx0, sy0, sx1, sy0, sx0, sy1, dx00, dy00, dx10, dy10, dx01, dy01);
      drawTexturedTriangle(targetCtx, sourceCanvas, sx1, sy0, sx1, sy1, sx0, sy1, dx10, dy10, dx11, dy11, dx01, dy01);
    }
  }
}
