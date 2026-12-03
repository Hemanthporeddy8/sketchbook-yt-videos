import { renderFFDWarp, solve2BoneIK, stepSpringNode, type IKJointResult } from "./mathAndPhysics";
import type {
  CameraKeyframe25D,
  DrawStroke,
  HandSwitch,
  LightingSettings,
  OnionSkinSettings,
  PuppetKeyframe,
  SceneEnvId,
  StudioPuppet,
  VisemeSwitch,
} from "./studioTypes";

export interface PuppetCatalogTemplate {
  kind: StudioPuppet["kind"];
  name: string;
  tagline: string;
  colors: StudioPuppet["colors"];
}

export const PUPPET_TEMPLATES: PuppetCatalogTemplate[] = [
  {
    kind: "luna",
    name: "Luna",
    tagline: "2.5D Moho Heroine · Flowing Hair",
    colors: {
      skin: "#d89268",
      hair: "#f6df6e",
      primary: "#14161f",
      secondary: "#f43f8e",
      accent: "#fbbf24",
      eyes: "#10b981",
    },
  },
  {
    kind: "kai",
    name: "Kai",
    tagline: "Disney-Style Boy · Spring Scarf",
    colors: {
      skin: "#eab68e",
      hair: "#2b1d14",
      primary: "#2563eb",
      secondary: "#1e293b",
      accent: "#f59e0b",
      eyes: "#0f172a",
    },
  },
  {
    kind: "pepper",
    name: "Pepper",
    tagline: "Expressive Teen · Twin Tails",
    colors: {
      skin: "#f1c29b",
      hair: "#dc2626",
      primary: "#0d9488",
      secondary: "#1e293b",
      accent: "#fde047",
      eyes: "#0284c7",
    },
  },
  {
    kind: "rex",
    name: "Rex Dino",
    tagline: "FFD Squash & Stretch Creature",
    colors: {
      skin: "#65a30d",
      hair: "#bef264",
      primary: "#4d7c0f",
      secondary: "#ecfccb",
      accent: "#fde047",
      eyes: "#0f172a",
    },
  },
  {
    kind: "frosty",
    name: "Frosty",
    tagline: "Spring Physics Hat & Scarf",
    colors: {
      skin: "#f8fafc",
      hair: "#18181b",
      primary: "#ef4444",
      secondary: "#22c55e",
      accent: "#f97316",
      eyes: "#0f172a",
    },
  },
  {
    kind: "hopper",
    name: "Hopper Frog",
    tagline: "Live Mocap Cartoon Puppet",
    colors: {
      skin: "#22c55e",
      hair: "#facc15",
      primary: "#16a34a",
      secondary: "#fef08a",
      accent: "#fb923c",
      eyes: "#09090b",
    },
  },
];

export const SCENE_PRESETS: { id: SceneEnvId; name: string; desc: string }[] = [
  { id: "sunset-cabin", name: "Warm Sunset Cabin", desc: "00:00 Golden blinds & rim-light bloom" },
  { id: "moon-cliff", name: "Moonlit Cliff 2.5D", desc: "Deep blue parallax cliffs & mist" },
  { id: "pastel-sky", name: "Pastel Flight Sky", desc: "Pink dusk cabin clouds parallax" },
  { id: "meadow-stage", name: "Disney Storybook", desc: "Layered green hills & sun shafts" },
  { id: "cel-white", name: "Studio Lightboard", desc: "Crisp white drawing & rig sheet" },
];

/* -------------------------------------------------------------------------- */
/* Multi-Plane 2.5D Environments                                              */
/* -------------------------------------------------------------------------- */

export function draw25DBackground(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  envId: SceneEnvId,
  cam: CameraKeyframe25D,
  time: number,
  lighting: LightingSettings,
) {
  const px = (depth: number) => -cam.x * cam.parallax * depth;
  const py = (depth: number) => -cam.y * cam.parallax * depth;

  ctx.save();

  if (envId === "sunset-cabin") {
    // Rich warm amber/brown interior inspired by 00:00-00:05 video opening
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#3b0a03");
    bg.addColorStop(0.45, "#7c1d07");
    bg.addColorStop(1, "#2a0802");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(cam.zoom * 0.96 + 0.04, cam.zoom * 0.96 + 0.04);
    ctx.rotate((cam.tilt * Math.PI) / 180 * 0.4);
    ctx.translate(-W / 2 + px(0.35), -H / 2 + py(0.35));

    // Perspective cabin wall slats
    ctx.strokeStyle = "rgba(35, 6, 2, 0.55)";
    ctx.lineWidth = 4;
    for (let i = -3; i <= 10; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 150, 0);
      ctx.lineTo(i * 175 - 80, H);
      ctx.stroke();
    }

    // Glowing slatted blinds window on left
    ctx.save();
    ctx.translate(W * 0.05, H * 0.25);
    ctx.rotate(-0.12);
    ctx.fillStyle = "#fff7ed";
    ctx.shadowColor = "#fb923c";
    ctx.shadowBlur = 35 * Math.max(0.4, lighting.bloom);
    for (let s = 0; s < 10; s++) {
      ctx.fillRect(0, s * 28, W * 0.28, 16);
    }
    ctx.restore();

    // Glowing overhead skylight bar on right (matches 00:04 composite shot)
    ctx.save();
    ctx.translate(W * 0.55, H * 0.04);
    ctx.rotate(0.28);
    ctx.fillStyle = "#fffbeb";
    ctx.shadowColor = "#f59e0b";
    ctx.shadowBlur = 45 * Math.max(0.5, lighting.bloom);
    ctx.fillRect(0, 0, W * 0.55, 62);
    ctx.restore();

    // Golden sun shaft wash
    const shaft = ctx.createRadialGradient(W * 0.72, H * 0.22, 20, W * 0.6, H * 0.5, W * 0.7);
    shaft.addColorStop(0, "rgba(253, 186, 116, 0.34)");
    shaft.addColorStop(0.5, "rgba(234, 88, 12, 0.14)");
    shaft.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = shaft;
    ctx.fillRect(-200, -200, W + 400, H + 400);
    ctx.restore();
  } else if (envId === "moon-cliff") {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, "#090826");
    sky.addColorStop(0.55, "#1e1b5e");
    sky.addColorStop(1, "#312e81");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Stars (far plane z=0.1)
    ctx.fillStyle = "#e0e7ff";
    for (let i = 0; i < 45; i++) {
      const sx = ((i * 197) % W) + px(0.1);
      const sy = ((i * 89) % (H * 0.65)) + py(0.1);
      const r = (i % 3 === 0 ? 2.2 : 1.1) * (0.7 + 0.3 * Math.sin(time * 2 + i));
      ctx.beginPath();
      ctx.arc((sx + W) % W, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glowing Crescent Moon (z=0.15)
    ctx.save();
    ctx.translate(W * 0.52 + px(0.15), H * 0.24 + py(0.15));
    ctx.fillStyle = "#fef9c3";
    ctx.shadowColor = "#93c5fd";
    ctx.shadowBlur = 32 * lighting.bloom;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#161448";
    ctx.beginPath();
    ctx.arc(16, -6, 38, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Distant Mountains (z=0.35)
    ctx.fillStyle = "#1e295b";
    ctx.beginPath();
    ctx.moveTo(-200, H);
    for (let x = -200; x <= W + 200; x += 120) {
      const mh = H * 0.52 + Math.sin(x * 0.008) * 65 + Math.cos(x * 0.02) * 28;
      ctx.lineTo(x + px(0.35), mh + py(0.35));
    }
    ctx.lineTo(W + 200, H);
    ctx.closePath();
    ctx.fill();

    // Mid Rock Cliffs (z=0.7)
    ctx.fillStyle = "#0f172a";
    ctx.beginPath();
    ctx.moveTo(-200, H);
    ctx.lineTo(-200 + px(0.7), H * 0.36);
    ctx.lineTo(W * 0.16 + px(0.7), H * 0.42);
    ctx.lineTo(W * 0.22 + px(0.7), H * 0.78);
    ctx.lineTo(W * 0.78 + px(0.7), H * 0.78);
    ctx.lineTo(W * 0.84 + px(0.7), H * 0.34);
    ctx.lineTo(W + 200 + px(0.7), H * 0.28);
    ctx.lineTo(W + 200, H);
    ctx.closePath();
    ctx.fill();

    // Cyan rim highlight on rock floor
    ctx.fillStyle = "#082f49";
    ctx.fillRect(-100, H * 0.76 + py(0.85), W + 200, H * 0.3);
  } else if (envId === "pastel-sky") {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#c084fc");
    g.addColorStop(0.55, "#fbcfe8");
    g.addColorStop(1, "#fef3c7");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // Clouds at multiple Z planes
    [0.2, 0.45, 0.75].forEach((z, layerIdx) => {
      ctx.fillStyle = layerIdx === 2 ? "rgba(255,255,255,0.85)" : "rgba(255,241,242,0.55)";
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 260 + time * 14 * z) % (W + 300)) - 150 + px(z);
        const cy = H * (0.25 + layerIdx * 0.2) + py(z);
        ctx.beginPath();
        ctx.ellipse(cx, cy, 110 + layerIdx * 20, 34 + layerIdx * 8, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  } else if (envId === "meadow-stage") {
    const sky = ctx.createLinearGradient(0, 0, 0, H * 0.75);
    sky.addColorStop(0, "#38bdf8");
    sky.addColorStop(1, "#e0f2fe");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Sun glow
    ctx.save();
    ctx.fillStyle = "#fef08a";
    ctx.shadowColor = "#facc15";
    ctx.shadowBlur = 40 * lighting.bloom;
    ctx.beginPath();
    ctx.arc(W * 0.8 + px(0.15), H * 0.18 + py(0.15), 52, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Far hills (z=0.35)
    ctx.fillStyle = "#86efac";
    ctx.beginPath();
    ctx.moveTo(-200, H);
    for (let x = -200; x <= W + 200; x += 80) {
      ctx.lineTo(x + px(0.35), H * 0.62 + Math.sin(x * 0.006) * 42 + py(0.35));
    }
    ctx.lineTo(W + 200, H);
    ctx.fill();

    // Mid grassy hill (z=0.75)
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.moveTo(-200, H);
    for (let x = -200; x <= W + 200; x += 80) {
      ctx.lineTo(x + px(0.75), H * 0.76 + Math.cos(x * 0.005) * 24 + py(0.75));
    }
    ctx.lineTo(W + 200, H);
    ctx.fill();
  } else {
    // cel-white studio lightboard
    ctx.fillStyle = "#f8fafc";
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(148, 163, 184, 0.22)";
    ctx.lineWidth = 1;
    const step = 48;
    for (let x = (px(0.8) % step + step) % step; x < W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = (py(0.8) % step + step) % step; y < H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    // Baseline floor shadow line
    ctx.strokeStyle = "rgba(15, 23, 42, 0.15)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, H * 0.8 + py(0.8));
    ctx.lineTo(W, H * 0.8 + py(0.8));
    ctx.stroke();
  }

  // Optional drifting dust motes for atmosphere
  if (lighting.dust && envId !== "cel-white") {
    ctx.fillStyle = "rgba(255, 248, 220, 0.42)";
    for (let i = 0; i < 24; i++) {
      const mx = ((i * 157 + time * (12 + (i % 5) * 3)) % W) + px(1.1);
      const my = ((i * 93 + Math.sin(time * 1.4 + i) * 22) % H) + py(1.1);
      ctx.beginPath();
      ctx.arc((mx + W) % W, (my + H) % H, 1.4 + (i % 3) * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export function applyPostCompositor(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  lighting: LightingSettings,
) {
  if (lighting.vignette > 0.02) {
    const v = ctx.createRadialGradient(W / 2, H / 2, W * 0.28, W / 2, H / 2, W * 0.68);
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, lighting.vignette * 0.72)})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);
  }
}

/* -------------------------------------------------------------------------- */
/* Pro Switch Layers: Mouth Visemes + Hand Poses                              */
/* -------------------------------------------------------------------------- */

function resolveViseme(viseme: VisemeSwitch, mouthOpen: number, smile: number): VisemeSwitch {
  if (viseme !== "auto") return viseme;
  if (mouthOpen < 0.08) return "rest";
  if (mouthOpen < 0.25) return smile > 0.2 ? "E" : "MBP";
  if (mouthOpen < 0.55) return smile > 0 ? "AI" : "O";
  return "O";
}

function drawMouthSwitch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pose: PuppetKeyframe,
  turnScale: number,
) {
  const v = resolveViseme(pose.viseme, pose.smart.mouthOpen, pose.smart.smile);
  const open = Math.max(pose.smart.mouthOpen, v === "AI" ? 0.6 : v === "O" ? 0.8 : v === "E" ? 0.35 : v === "U" ? 0.45 : 0);
  const smile = pose.smart.smile;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(Math.max(0.55, 1 - Math.abs(turnScale) * 0.35), 1);

  if (v === "rest" && open < 0.08) {
    ctx.strokeStyle = "#7c2d12";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-11, 0);
    ctx.quadraticCurveTo(0, smile * 9, 11, -smile * 2);
    ctx.stroke();
  } else if (v === "U") {
    ctx.fillStyle = "#7f1d1d";
    ctx.strokeStyle = "#be185d";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 2, 6, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (v === "FV") {
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#9f1239";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-10, -2, 20, 6, 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const w = v === "O" ? 10 : v === "E" ? 15 : 13;
    const h = Math.max(4, open * 16 + (v === "O" ? 4 : 0));
    ctx.fillStyle = "#7f1d1d";
    ctx.strokeStyle = "#be185d";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 2, w, h, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Teeth + Tongue clip
    ctx.save();
    ctx.clip();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(-w, 2 - h, w * 2, Math.min(5.5, h * 0.65));
    ctx.fillStyle = "#f472b6";
    ctx.beginPath();
    ctx.ellipse(0, h + 1, w * 0.72, h * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawHandSwitch(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  pose: HandSwitch,
  skin: string,
  side: 1 | -1,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(side, 1);

  ctx.fillStyle = skin;
  ctx.strokeStyle = "rgba(15, 23, 42, 0.45)";
  ctx.lineWidth = 1.6;

  if (pose === "fist") {
    ctx.beginPath();
    ctx.roundRect(-7, -6, 14, 14, 5);
    ctx.fill();
    ctx.stroke();
  } else if (pose === "point") {
    ctx.beginPath();
    ctx.roundRect(-6, -4, 12, 12, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(1, -18, 4.5, 16, 2);
    ctx.fill();
    ctx.stroke();
  } else if (pose === "peace") {
    ctx.beginPath();
    ctx.roundRect(-6, -4, 12, 12, 4);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-5, -17, 4, 14, 2);
    ctx.roundRect(2, -17, 4, 14, 2);
    ctx.fill();
    ctx.stroke();
  } else if (pose === "open") {
    ctx.beginPath();
    ctx.ellipse(0, 1, 7.5, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    [-5, -1.5, 2, 5.5].forEach((fx) => {
      ctx.beginPath();
      ctx.roundRect(fx - 1.5, -14, 3, 12, 1.5);
      ctx.fill();
      ctx.stroke();
    });
  } else {
    // relaxed cartoon hand
    ctx.beginPath();
    ctx.ellipse(0, 3, 6.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(-7.5, -1, 3.5, 7.5, 1.8);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

/* -------------------------------------------------------------------------- */
/* Complete Puppet Rig Renderer + FFD Warp Buffer                             */
/* -------------------------------------------------------------------------- */

const offscreenCache = new Map<string, HTMLCanvasElement>();

function getOffscreen(id: string, w = 480, h = 520): HTMLCanvasElement {
  let c = offscreenCache.get(id);
  if (!c) {
    c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    offscreenCache.set(id, c);
  }
  return c;
}

function drawLimbSegment(
  ctx: CanvasRenderingContext2D,
  j: IKJointResult,
  upperColor: string,
  lowerColor: string,
  w1: number,
  w2: number,
  outline = "rgba(15, 23, 42, 0.35)",
) {
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Outline pass
  ctx.strokeStyle = outline;
  ctx.lineWidth = w1 + 3;
  ctx.beginPath();
  ctx.moveTo(j.root[0], j.root[1]);
  ctx.lineTo(j.mid[0], j.mid[1]);
  ctx.stroke();

  ctx.lineWidth = w2 + 3;
  ctx.beginPath();
  ctx.moveTo(j.mid[0], j.mid[1]);
  ctx.lineTo(j.end[0], j.end[1]);
  ctx.stroke();

  // Fill pass
  ctx.strokeStyle = upperColor;
  ctx.lineWidth = w1;
  ctx.beginPath();
  ctx.moveTo(j.root[0], j.root[1]);
  ctx.lineTo(j.mid[0], j.mid[1]);
  ctx.stroke();

  ctx.strokeStyle = lowerColor;
  ctx.lineWidth = w2;
  ctx.beginPath();
  ctx.moveTo(j.mid[0], j.mid[1]);
  ctx.lineTo(j.end[0], j.end[1]);
  ctx.stroke();
}

export interface ComputedPuppetRig {
  armL: IKJointResult;
  armR: IKJointResult;
  legL: IKJointResult;
  legR: IKJointResult;
  cx: number;
  cy: number;
}

export function computePuppetIK(puppet: StudioPuppet, pose: PuppetKeyframe): ComputedPuppetRig {
  const bt = pose.smart.bodyTurn;
  const shoulderW = 28 * (1 - Math.abs(bt) * 0.28);
  const hipW = 16 * (1 - Math.abs(bt) * 0.25);

  const lShX = -shoulderW + bt * 10;
  const rShX = shoulderW + bt * 10;
  const shY = -88;

  const lHipX = -hipW + bt * 5;
  const rHipX = hipW + bt * 5;
  const hipY = 6;

  const isRex = puppet.kind === "rex";
  const uArm = isRex ? 32 : 48;
  const lArm = isRex ? 28 : 44;
  const uLeg = isRex ? 42 : 60;
  const lLeg = isRex ? 40 : 58;

  const armL = solve2BoneIK(lShX, shY, pose.ik.handL[0], pose.ik.handL[1], uArm, lArm, -1);
  const armR = solve2BoneIK(rShX, shY, pose.ik.handR[0], pose.ik.handR[1], uArm, lArm, 1);
  const legL = solve2BoneIK(lHipX, hipY, pose.ik.footL[0], pose.ik.footL[1], uLeg, lLeg, 1);
  const legR = solve2BoneIK(rHipX, hipY, pose.ik.footR[0], pose.ik.footR[1], uLeg, lLeg, -1);

  return { armL, armR, legL, legR, cx: 240, cy: 270 };
}

export function renderPuppet(
  stageCtx: CanvasRenderingContext2D,
  puppet: StudioPuppet,
  pose: PuppetKeyframe,
  dt: number,
  lighting: LightingSettings,
) {
  const buf = getOffscreen(puppet.id, 480, 520);
  const ctx = buf.getContext("2d");
  if (!ctx) return;

  ctx.clearRect(0, 0, buf.width, buf.height);
  const cx = 240;
  const cy = 270;

  // Damped springs driven by world position
  const hairSpring = stepSpringNode(
    `${puppet.id}_hair`,
    pose.x,
    pose.y,
    dt,
    puppet.springs.stiffness,
    puppet.springs.damping,
  );
  const hatSpring = stepSpringNode(
    `${puppet.id}_hat`,
    pose.x,
    pose.y,
    dt,
    puppet.springs.stiffness * 1.15,
    puppet.springs.damping * 0.8,
  );

  const ik = computePuppetIK(puppet, pose);
  const c = puppet.colors;
  const ht = pose.smart.headTurn;
  const bt = pose.smart.bodyTurn;
  const gx = pose.smart.eyeLookX * 4;
  const gy = pose.smart.eyeLookY * 3;
  const blinkL = pose.smart.blinkL;
  const blinkR = pose.smart.blinkR;
  const brow = pose.smart.browMood;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(pose.facing * pose.squashX, pose.squashY);

  // Drop shadow on floor
  ctx.fillStyle = "rgba(0,0,0,0.2)";
  ctx.beginPath();
  ctx.ellipse(0, 134, 46, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Back hair flow (Luna / Pepper) with Spring Physics
  if (puppet.kind === "luna" || puppet.kind === "pepper") {
    const sx = -hairSpring.dx * 0.55 * puppet.springs.hairBounce;
    const sy = Math.max(-18, -hairSpring.dy * 0.35 * puppet.springs.hairBounce);
    ctx.save();
    ctx.translate(ht * 8, -142);
    ctx.rotate((pose.smart.headTilt * Math.PI) / 180);
    ctx.fillStyle = c.hair;
    ctx.beginPath();
    if (puppet.kind === "luna") {
      ctx.moveTo(-36, -10);
      ctx.bezierCurveTo(-58 + sx, 45, -52 + sx * 1.3, 120 + sy, -22 + sx * 1.1, 145 + sy);
      ctx.quadraticCurveTo(0, 128 + sy, 32 + sx * 0.9, 136 + sy);
      ctx.bezierCurveTo(54 + sx, 80, 48, 25, 36, -10);
    } else {
      // Twin-tails
      ctx.ellipse(-38 + sx, 42 + sy, 16, 44, 0.25, 0, Math.PI * 2);
      ctx.ellipse(38 + sx, 42 + sy, 16, 44, -0.25, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.restore();
  }

  // Rex Tail
  if (puppet.kind === "rex") {
    ctx.fillStyle = c.skin;
    ctx.strokeStyle = "rgba(15,23,42,0.45)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-22, 6);
    ctx.quadraticCurveTo(-98 - hairSpring.dx * 0.4, 20, -118 - hairSpring.dx * 0.6, -24);
    ctx.quadraticCurveTo(-76, 36, -10, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Far Leg + Arm
  const pantCol = puppet.kind === "luna" || puppet.kind === "pepper" ? c.skin : puppet.kind === "frosty" ? c.skin : c.secondary;
  drawLimbSegment(ctx, ik.legL, pantCol, c.skin, 17, 15);
  drawLimbSegment(ctx, ik.armL, puppet.kind === "kai" ? c.primary : c.skin, c.skin, 14, 12);

  // Shoes
  [ik.legL.end, ik.legR.end].forEach((foot) => {
    ctx.fillStyle = puppet.kind === "frosty" ? "#334155" : puppet.kind === "rex" || puppet.kind === "hopper" ? c.skin : "#18181b";
    ctx.beginPath();
    ctx.ellipse(foot[0] + 6, foot[1] + 5, 16, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
  });

  // Torso (Painterly Cel-Shading Gradient)
  ctx.save();
  ctx.translate(bt * 6, 0);
  if (puppet.kind === "frosty") {
    const grad = ctx.createRadialGradient(-10, -45, 8, 0, -40, 52);
    grad.addColorStop(0, "#ffffff");
    grad.addColorStop(1, "#cbd5e1");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, -18, 44, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -76, 32, 30, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const tGrad = ctx.createLinearGradient(-34, -95, 34, 12);
    tGrad.addColorStop(0, c.primary);
    tGrad.addColorStop(1, "#0f172a");
    ctx.fillStyle = c.primary;
    ctx.beginPath();
    ctx.moveTo(-30, -94);
    ctx.quadraticCurveTo(0, -99, 30, -94);
    ctx.lineTo(22, 10);
    ctx.lineTo(-22, 10);
    ctx.closePath();
    ctx.fill();

    // Rim highlight on right edge (matches 00:00 warm glow look)
    if (lighting.rimLight > 0.05) {
      ctx.strokeStyle = lighting.rimColor;
      ctx.globalAlpha = Math.min(0.85, lighting.rimLight * 0.75);
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(28, -90);
      ctx.lineTo(21, 8);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Skirt / Shorts / Vest detail
    if (puppet.kind === "luna" || puppet.kind === "pepper") {
      ctx.fillStyle = c.secondary;
      ctx.beginPath();
      ctx.moveTo(-22, 6);
      ctx.lineTo(22, 6);
      ctx.lineTo(32, 42);
      ctx.quadraticCurveTo(0, 48, -32, 42);
      ctx.closePath();
      ctx.fill();
    } else if (puppet.kind === "rex" || puppet.kind === "hopper") {
      ctx.fillStyle = c.secondary;
      ctx.beginPath();
      ctx.ellipse(bt * 8, -42, 18, 38, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Kai's Spring Scarf (matches cartoon physics!)
  if (puppet.kind === "kai" || puppet.kind === "frosty") {
    ctx.fillStyle = c.accent;
    ctx.beginPath();
    ctx.roundRect(-24, -104, 48, 16, 8);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, -94);
    ctx.quadraticCurveTo(22 - hairSpring.dx * 0.5, -62, 14 - hairSpring.dx * 0.85, -34 - hairSpring.dy * 0.4);
    ctx.lineTo(2 - hairSpring.dx * 0.65, -38 - hairSpring.dy * 0.4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Near Leg
  drawLimbSegment(ctx, ik.legR, pantCol, c.skin, 18, 16);

  // HEAD (Smart Bone 2.5D Turn + Expressions)
  ctx.save();
  ctx.translate(bt * 8, -105);
  ctx.rotate((pose.smart.headTilt * Math.PI) / 180);

  // Neck
  ctx.fillStyle = c.skin;
  ctx.fillRect(-9, -12, 18, 22);

  // Head Shape
  const headW = puppet.kind === "rex" ? 42 : puppet.kind === "hopper" ? 46 : 36;
  const headH = puppet.kind === "rex" ? 36 : puppet.kind === "hopper" ? 34 : 42;
  const headShift = ht * 15;

  const hGrad = ctx.createRadialGradient(headShift - 8, -44, 6, 0, -38, 52);
  hGrad.addColorStop(0, c.skin);
  hGrad.addColorStop(1, c.skin);
  ctx.fillStyle = hGrad;
  ctx.beginPath();
  ctx.ellipse(0, -40, headW, headH, 0, 0, Math.PI * 2);
  ctx.fill();
  if (puppet.kind === "rex" || puppet.kind === "hopper") {
    ctx.strokeStyle = "rgba(15,23,42,0.5)";
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }

  // Rim highlight on face
  if (lighting.rimLight > 0.05) {
    ctx.strokeStyle = lighting.rimColor;
    ctx.globalAlpha = Math.min(0.8, lighting.rimLight * 0.7);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -40, headW - 1, -0.9, 0.8);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Expressive Eyes (Smart Turn offset + Blinks + Eye Look)
  const eyeGap = 14 * (1 - Math.abs(ht) * 0.25);
  const eyeY = -44;
  [
    { ex: headShift - eyeGap, blink: blinkL, r: 9.5 },
    { ex: headShift + eyeGap, blink: blinkR, r: 9.5 },
  ].forEach((eye, idx) => {
    const scaleX = idx === 0 && ht > 0.4 ? 0.7 : idx === 1 && ht < -0.4 ? 0.7 : 1;
    const openY = Math.max(0.1, 1 - eye.blink);

    ctx.save();
    ctx.translate(eye.ex, eyeY);
    ctx.scale(scaleX, openY);
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.ellipse(0, 0, eye.r, eye.r * 1.15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(15,23,42,0.4)";
    ctx.lineWidth = 1.4;
    ctx.stroke();

    if (openY > 0.25) {
      ctx.fillStyle = c.eyes;
      ctx.beginPath();
      ctx.arc(gx * 0.9, gy * 0.9, eye.r * 0.54, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#09090b";
      ctx.beginPath();
      ctx.arc(gx * 0.95, gy * 0.95, eye.r * 0.28, 0, Math.PI * 2);
      ctx.fill();

      // Disney catchlight sparkle!
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(gx * 0.7 + 2.4, gy * 0.7 - 2.6, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Expressive Eyebrows (browMood -1 angry .. +1 surprised)
    ctx.strokeStyle = puppet.kind === "luna" ? "#c2922c" : c.hair;
    ctx.lineWidth = 3.2;
    ctx.lineCap = "round";
    const lift = -brow * 6;
    const tilt = idx === 0 ? -brow * 4 : brow * 4;
    ctx.beginPath();
    ctx.moveTo(eye.ex - 9, eyeY - 15 - lift + tilt);
    ctx.quadraticCurveTo(eye.ex, eyeY - 19 - lift, eye.ex + 9, eyeY - 15 - lift - tilt);
    ctx.stroke();
  });

  // Nose (shifts smoothly with Smart Bone Head Turn!)
  if (puppet.kind === "frosty") {
    // Carrot nose
    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.moveTo(headShift, -36);
    ctx.lineTo(headShift + ht * 24 + 6, -32);
    ctx.lineTo(headShift, -29);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = "rgba(120, 53, 15, 0.45)";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(headShift, -40);
    ctx.quadraticCurveTo(headShift + ht * 10, -32, headShift + ht * 4, -29);
    ctx.stroke();
  }

  // Mouth Switch Layer
  drawMouthSwitch(ctx, headShift, -17, pose, ht);

  // Front Hair / Hat with Spring Physics!
  if (puppet.kind === "luna") {
    ctx.fillStyle = c.hair;
    ctx.beginPath();
    ctx.moveTo(-36, -54);
    ctx.bezierCurveTo(-18, -94, 24, -92, 38, -50);
    ctx.bezierCurveTo(42, -20, 44 + hairSpring.dx * 0.4, 22, 24 + hairSpring.dx * 0.5, 42);
    ctx.quadraticCurveTo(32, -25, 16, -56);
    ctx.quadraticCurveTo(-8, -68, -28, -42);
    ctx.quadraticCurveTo(-38, -20, -34, 20);
    ctx.closePath();
    ctx.fill();
  } else if (puppet.kind === "kai" || puppet.kind === "pepper") {
    ctx.fillStyle = c.hair;
    ctx.beginPath();
    ctx.arc(0, -52, 36, Math.PI, 0);
    ctx.lineTo(28, -56);
    ctx.lineTo(14, -74);
    ctx.lineTo(0, -60);
    ctx.lineTo(-16, -76);
    ctx.lineTo(-34, -52);
    ctx.closePath();
    ctx.fill();
  } else if (puppet.kind === "frosty") {
    // Spring-Physics Top Hat (matches 00:42 snowman shot!)
    ctx.save();
    ctx.translate(-hatSpring.dx * 0.65 * puppet.springs.hatBounce, -76 - Math.abs(hatSpring.dy) * 0.55 * puppet.springs.hatBounce);
    ctx.rotate(-hatSpring.dx * 0.015 * puppet.springs.hatBounce);
    ctx.fillStyle = "#18181b";
    ctx.beginPath();
    ctx.ellipse(0, 0, 34, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-20, -38, 40, 38, 4);
    ctx.fill();
    ctx.fillStyle = "#dc2626";
    ctx.fillRect(-20, -10, 40, 7);
    ctx.restore();
  }

  ctx.restore(); // end head

  // Near Arm + Switch Layer Hands
  drawLimbSegment(ctx, ik.armR, puppet.kind === "kai" ? c.primary : c.skin, c.skin, 15, 13);

  const lHandAngle = Math.atan2(ik.armL.end[1] - ik.armL.mid[1], ik.armL.end[0] - ik.armL.mid[0]) + Math.PI / 2;
  const rHandAngle = Math.atan2(ik.armR.end[1] - ik.armR.mid[1], ik.armR.end[0] - ik.armR.mid[0]) + Math.PI / 2;
  drawHandSwitch(ctx, ik.armL.end[0], ik.armL.end[1], lHandAngle, pose.handL, c.skin, -1);
  drawHandSwitch(ctx, ik.armR.end[0], ik.armR.end[1], rHandAngle, pose.handR, c.skin, 1);

  ctx.restore();

  // Now composite the puppet buffer into stageCtx through the 4x4 FFD Mesh Warper!
  stageCtx.save();
  stageCtx.translate(pose.x - cx * pose.scale, pose.y - cy * pose.scale);
  stageCtx.scale(pose.scale, pose.scale);
  renderFFDWarp(stageCtx, buf, pose.ffd, 7);
  stageCtx.restore();

  // Speech bubble above puppet head if present
  if (pose.say && pose.say.trim()) {
    stageCtx.save();
    stageCtx.translate(pose.x, pose.y - 210 * pose.scale);
    stageCtx.font = "bold 16px Inter, system-ui, sans-serif";
    const textW = Math.min(340, Math.max(120, stageCtx.measureText(pose.say).width + 32));
    stageCtx.fillStyle = "#ffffff";
    stageCtx.strokeStyle = "#0f172a";
    stageCtx.lineWidth = 2.5;
    stageCtx.beginPath();
    stageCtx.roundRect(-textW / 2, -46, textW, 40, 14);
    stageCtx.fill();
    stageCtx.stroke();
    stageCtx.fillStyle = "#0f172a";
    stageCtx.textAlign = "center";
    stageCtx.textBaseline = "middle";
    stageCtx.fillText(pose.say.slice(0, 44), 0, -26);
    stageCtx.restore();
  }
}

/* -------------------------------------------------------------------------- */
/* Frame-by-Frame Sketching + Red/Green Onion Skin Renderer                   */
/* -------------------------------------------------------------------------- */

function drawStrokes(ctx: CanvasRenderingContext2D, strokes: DrawStroke[], tintColor?: string, alphaMult = 1) {
  for (const s of strokes) {
    if (s.points.length < 2) continue;
    ctx.save();
    if (s.tool === "eraser" && !tintColor) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "#000000";
    } else {
      if (s.tool === "eraser") {
        ctx.restore();
        continue;
      }
      ctx.strokeStyle = tintColor ?? s.color;
    }
    ctx.globalAlpha = s.opacity * alphaMult;
    ctx.lineWidth = s.tool === "brush" ? s.width * 1.8 : s.width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    ctx.beginPath();
    ctx.moveTo(s.points[0][0], s.points[0][1]);
    for (let i = 1; i < s.points.length - 1; i++) {
      const mx = (s.points[i][0] + s.points[i + 1][0]) / 2;
      const my = (s.points[i][1] + s.points[i + 1][1]) / 2;
      ctx.quadraticCurveTo(s.points[i][0], s.points[i][1], mx, my);
    }
    const last = s.points[s.points.length - 1];
    ctx.lineTo(last[0], last[1]);
    ctx.stroke();
    ctx.restore();
  }
}

export function renderDrawLayer(
  ctx: CanvasRenderingContext2D,
  drawFrames: Record<number, DrawStroke[]>,
  currentFrame: number,
  onion: OnionSkinSettings,
  activeStroke: DrawStroke | null,
) {
  if (onion.enabled) {
    // Previous frames in translucent Red (Krita/FlipaClip style)
    for (let i = onion.prevCount; i >= 1; i--) {
      const f = drawFrames[currentFrame - i];
      if (f && f.length) drawStrokes(ctx, f, "#ef4444", (onion.opacity / i) * 0.85);
    }
    // Next frames in translucent Green
    for (let i = onion.nextCount; i >= 1; i--) {
      const f = drawFrames[currentFrame + i];
      if (f && f.length) drawStrokes(ctx, f, "#22c55e", (onion.opacity / i) * 0.85);
    }
  }

  const cur = drawFrames[currentFrame];
  if (cur && cur.length) drawStrokes(ctx, cur);
  if (activeStroke && activeStroke.points.length >= 2) drawStrokes(ctx, [activeStroke]);
}
