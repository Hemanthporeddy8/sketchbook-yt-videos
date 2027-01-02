import { useEffect, useRef } from "react";
import { bsVal, livePerf, useMocapLab } from "./livePerformance";
import type { SculptedActorPalette } from "./sculptedRig";
import type { ActionPreset, StageCastItem, StagePropItem, StageSetId } from "./stageExtras";
import {
  liveDirectorTimeline,
  liveStageMove,
  resolveClipActionAtTime,
  useStudioDirector,
  type ArtStyle2D,
  type GreenScreenMode,
} from "./studioDirectorStore";

/* -------------------------------------------------------------------------- */
/* Option 3 — Live-Puppet 2D Comedy & Storytime Studio (Pro Multi-Cast)       */
/* Hand-crafted vector illustration puppets on retina Canvas2D:               */
/*  - Full 52-blendshape asymmetric face + crisp geometric lip sync           */
/*  - Multi-character cast with custom outfits, glasses, warrior crown        */
/*  - Active actor controlled by live webcam + WASD/Arrow walk & actions      */
/*  - Matching 2D illustrated sets, custom Photo BG, 2D props & animals       */
/* -------------------------------------------------------------------------- */

export interface Director2DActorSpec {
  slotId: string;
  name: string;
  palette: SculptedActorPalette;
  x: number;
  z: number;
  facing: number;
  action: ActionPreset;
}

export interface Style2DPuppetProps {
  /** Optional ref callback so the studio can record this exact 2D canvas */
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
  /** Optional quick comedic expression override for instant hotkeys */
  hotkeyFx?: "none" | "shock" | "rage" | "smirk" | "blush";
  /** Optional multi-character custom cast from Studio Director */
  directorCast?: Director2DActorSpec[];
  activeSlotId?: string;
  /** 'folk2d' (Krish Trish & Baltiboy painted Indian folk art) | 'classic2d' */
  artStyle2D?: ArtStyle2D;
  /** Stage set background & custom uploaded image/video + green screen */
  stageSet?: StageSetId;
  customBgUrl?: string | null;
  customBgKind?: "image" | "video";
  greenScreen?: boolean;
  greenScreenMode?: GreenScreenMode;
  screenMediaUrl?: string | null;
  screenMediaKind?: "image" | "video";
  stageProps?: StagePropItem[];
  stageAnimals?: StageCastItem[];
  bodyFraming?: "half" | "full";
}

const DEFAULT_PALETTE: SculptedActorPalette = {
  skin: "#f4be96",
  skinShadow: "#eab087",
  hair: "#1a1d2b",
  iris: "#2563eb",
  lip: "#c25d62",
  outfitMain: "#f97316",
  outfitAccent: "#fde68a",
  trimMetal: "#e2e8f0",
};

function solve2BoneIK(
  sx: number,
  sy: number,
  tx: number,
  ty: number,
  l1: number,
  l2: number,
  bendDir: 1 | -1,
): { ex: number; ey: number; hx: number; hy: number } {
  const dx = tx - sx;
  const dy = ty - sy;
  const maxR = (l1 + l2) * 0.985;
  const minR = Math.abs(l1 - l2) + 2;
  const dist = Math.max(minR, Math.min(maxR, Math.hypot(dx, dy) || 1));
  const baseAng = Math.atan2(dy, dx);
  const cosA = Math.max(-1, Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)));
  const ang1 = baseAng + bendDir * Math.acos(cosA);
  const ex = sx + Math.cos(ang1) * l1;
  const ey = sy + Math.sin(ang1) * l1;
  const hx = sx + (dx / (Math.hypot(dx, dy) || 1)) * dist;
  const hy = sy + (dy / (Math.hypot(dx, dy) || 1)) * dist;
  return { ex, ey, hx, hy };
}

function drawStatic2DBackgroundToCtx(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scale: number,
  stageSet: StageSetId,
  artStyle2D: ArtStyle2D,
) {
  const safeScale = Math.max(0.2, scale);
  const ink = "#1a0e09";
  if (stageSet === "palace" || artStyle2D === "folk2d" && stageSet === "studio") {
    // Authentic Krish Trish & Baltiboy Painted Chamber / Palace Mural Backdrop
    ctx.fillStyle = stageSet === "palace" ? "#d6b26a" : "#c79a4b";
    ctx.fillRect(0, 0, w, h);

    // Subtle parchment grain wash stripes (guarded step >= 8)
    ctx.fillStyle = "rgba(120, 53, 15, 0.05)";
    const stripeStep = Math.max(8, 48 * safeScale);
    for (let x = 0; x < w; x += stripeStep) {
      ctx.fillRect(x, 0, 18 * safeScale, h);
    }

    // Terracotta wainscoting / dado wall & floor
    const wallY = h * 0.68;
    ctx.fillStyle = "#914624";
    ctx.fillRect(0, wallY, w, h - wallY);
    ctx.fillStyle = "#723217";
    ctx.fillRect(0, wallY, w, 10 * safeScale);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, wallY);
    ctx.lineTo(w, wallY);
    ctx.stroke();

    // Repeating white lotus-bud / flame frieze along dado rail
    const step = Math.max(8, 34 * safeScale);
    for (let x = 16 * safeScale; x < w - 10; x += step) {
      ctx.fillStyle = "#fef3c7";
      ctx.strokeStyle = ink;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(x, wallY);
      ctx.quadraticCurveTo(x - 10 * safeScale, wallY - 16 * safeScale, x, wallY - 30 * safeScale);
      ctx.quadraticCurveTo(x + 10 * safeScale, wallY - 16 * safeScale, x, wallY);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.ellipse(x, wallY - 12 * safeScale, 2.6 * safeScale, 5 * safeScale, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Upper-right sunlit palace alcove / window ringed with white petals
    const wx = w * 0.84;
    const wy = h * 0.06;
    const ww = 128 * safeScale;
    const wh = 82 * safeScale;
    ctx.fillStyle = "#9a4a24";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(wx - 10 * safeScale, wy - 10 * safeScale, ww + 20 * safeScale, wh + 20 * safeScale, 8 * safeScale);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fef9ec";
    ctx.fillRect(wx, wy, ww, wh);
    ctx.strokeRect(wx, wy, ww, wh);
    // Sunburst petals below alcove
    for (let i = 0; i < 6; i++) {
      const px = wx + i * 24 * safeScale;
      const py = wy + wh + 22 * safeScale;
      ctx.fillStyle = "#fef3c7";
      ctx.beginPath();
      ctx.moveTo(px, py - 8 * safeScale);
      ctx.lineTo(px - 6 * safeScale, py + 8 * safeScale);
      ctx.lineTo(px + 6 * safeScale, py + 8 * safeScale);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    return;
  }

  if (stageSet === "coconut") {
    // Authentic KTB Outdoor Sky, Puff Clouds & Stylized Coconut Palm Groves
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.78);
    sky.addColorStop(0, "#3b82f6");
    sky.addColorStop(1, "#7dd3fc");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Soft white puff clouds
    ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
    const drawCloud = (cx: number, cy: number, cs: number) => {
      ctx.beginPath();
      ctx.arc(cx, cy, 24 * cs, 0, Math.PI * 2);
      ctx.arc(cx + 22 * cs, cy - 8 * cs, 28 * cs, 0, Math.PI * 2);
      ctx.arc(cx + 48 * cs, cy, 22 * cs, 0, Math.PI * 2);
      ctx.fill();
    };
    drawCloud(w * 0.14, h * 0.18, scale);
    drawCloud(w * 0.56, h * 0.13, scale * 0.9);
    drawCloud(w * 0.82, h * 0.24, scale * 0.85);

    // Lush rolling hills & courtyard ground
    const floorY = h * 0.76;
    ctx.fillStyle = "#4d7c0f";
    ctx.beginPath();
    ctx.moveTo(0, floorY);
    ctx.quadraticCurveTo(w * 0.28, floorY - 56 * scale, w * 0.55, floorY - 12 * scale);
    ctx.quadraticCurveTo(w * 0.8, floorY - 48 * scale, w, floorY - 8 * scale);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = "#84cc16";
    ctx.fillRect(0, floorY + 8, w, h - floorY);

    // Tall segmented KTB Coconut Trees left & right
    const paintPalm = (px: number, py: number, lean: number, sc: number) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(sc, sc);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 3.2;
      // Segmented trunk
      for (let i = 0; i < 8; i++) {
        const y0 = -i * 28;
        const x0 = lean * i * 3.5;
        ctx.fillStyle = i % 2 === 0 ? "#ca8a04" : "#a16207";
        ctx.beginPath();
        ctx.roundRect(x0 - 11 + i * 0.5, y0 - 30, 22 - i * 1.0, 30, 4);
        ctx.fill();
        ctx.stroke();
      }
      const topX = lean * 24;
      const topY = -224;
      // Pale cream coconuts & yellow blossoms
      ctx.fillStyle = "#facc15";
      ctx.beginPath();
      ctx.arc(topX - 10, topY + 12, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fef3c7";
      for (const [nx, ny] of [[-12, 2], [0, 6], [12, 2]]) {
        ctx.beginPath();
        ctx.arc(topX + nx, topY + ny, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Veined dark-green geometric palm fronds
      for (const ang of [-2.4, -1.7, -0.9, -0.2, 0.5, 1.2]) {
        ctx.save();
        ctx.translate(topX, topY);
        ctx.rotate(ang);
        ctx.fillStyle = "#166534";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(46, -24, 96, 8);
        ctx.quadraticCurveTo(46, 22, 0, 0);
        ctx.fill();
        ctx.stroke();
        ctx.lineWidth = 1.6;
        for (let vx = 18; vx < 82; vx += 14) {
          ctx.beginPath();
          ctx.moveTo(vx, -2);
          ctx.lineTo(vx + 6, -12);
          ctx.moveTo(vx, 2);
          ctx.lineTo(vx + 6, 12);
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.restore();
    };
    paintPalm(w * 0.1, floorY + 14, 0.6, scale * 1.15);
    paintPalm(w * 0.9, floorY + 14, -0.6, scale * 1.1);
    return;
  }

  if (stageSet === "farm" || artStyle2D === "folk2d") {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, stageSet === "farm" ? "#0284c7" : "#78350f");
    sky.addColorStop(0.55, stageSet === "farm" ? "#bae6fd" : "#b45309");
    sky.addColorStop(1, stageSet === "farm" ? "#4d7c0f" : "#451a03");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    const horizonY = h * 0.72;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(0, horizonY);
    ctx.quadraticCurveTo(w * 0.25, horizonY - 82 * scale, w * 0.52, horizonY - 18 * scale);
    ctx.quadraticCurveTo(w * 0.78, horizonY - 90 * scale, w, horizonY - 10 * scale);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = stageSet === "farm" ? "#3f6212" : "#5c2d16";
    ctx.fill();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.stroke();
    ctx.restore();

    ctx.fillStyle = stageSet === "farm" ? "#4d7c0f" : "#6b381d";
    ctx.fillRect(0, horizonY + 12, w, h - horizonY);
    if (stageSet === "farm") {
      ctx.fillStyle = "rgba(56, 189, 248, 0.55)";
      ctx.fillRect(0, horizonY + 18, w, 24 * scale);
    }

    // Thatched Mud Cottage on left
    const hutX = w * 0.14;
    const hutY = horizonY + 14;
    ctx.fillStyle = "#8a4221";
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.fillRect(hutX - 54 * scale, hutY - 88 * scale, 108 * scale, 88 * scale);
    ctx.strokeRect(hutX - 54 * scale, hutY - 88 * scale, 108 * scale, 88 * scale);
    ctx.fillStyle = "#2d160c";
    ctx.fillRect(hutX - 16 * scale, hutY - 58 * scale, 32 * scale, 58 * scale);
    ctx.strokeRect(hutX - 16 * scale, hutY - 58 * scale, 32 * scale, 58 * scale);
    ctx.fillStyle = "#a16207";
    ctx.beginPath();
    ctx.moveTo(hutX - 74 * scale, hutY - 82 * scale);
    ctx.quadraticCurveTo(hutX, hutY - 152 * scale, hutX + 74 * scale, hutY - 82 * scale);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    return;
  }

  const palettes: Record<StageSetId, [string, string, string, string]> = {
    studio: ["#1c1f2b", "#25293b", "#161822", "rgba(251, 191, 36, 0.22)"],
    palace: ["#92400e", "#d6b26a", "#723217", "rgba(254, 243, 199, 0.2)"],
    coconut: ["#1d4ed8", "#60a5fa", "#3f6212", "rgba(254, 249, 195, 0.22)"],
    podcast: ["#1f1829", "#34223a", "#17111f", "rgba(245, 158, 11, 0.24)"],
    temple: ["#26121b", "#4f1e24", "#1b0d12", "rgba(255, 122, 24, 0.28)"],
    street: ["#181d2b", "#2b2438", "#12131d", "rgba(253, 230, 138, 0.2)"],
    park: ["#1f4e70", "#4da1a9", "#214e34", "rgba(254, 240, 138, 0.26)"],
    farm: ["#5aa9e6", "#bae6fd", "#3f7d20", "rgba(254, 249, 195, 0.32)"],
  };
  const [c0, c1, c2, glow] = palettes[stageSet];

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, c0);
  bg.addColorStop(0.62, c1);
  bg.addColorStop(1, c2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const spot = ctx.createRadialGradient(w * 0.5, h * 0.44, 20 * scale, w * 0.5, h * 0.46, 320 * scale);
  spot.addColorStop(0, glow);
  spot.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = spot;
  ctx.fillRect(0, 0, w, h);

  const floorY = h * 0.78;
  if (stageSet === "park") {
    ctx.fillStyle = "#2b633c";
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.beginPath();
    ctx.arc(w * 0.2, h * 0.18, 36 * scale, 0, Math.PI * 2);
    ctx.arc(w * 0.25, h * 0.16, 44 * scale, 0, Math.PI * 2);
    ctx.fill();
  } else if (stageSet === "temple") {
    ctx.fillStyle = "#2b1c1c";
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.fillStyle = "rgba(70,45,38,0.72)";
    for (const px of [w * 0.12, w * 0.88]) {
      ctx.fillRect(px - 26 * scale, h * 0.08, 52 * scale, floorY - h * 0.08);
    }
  } else if (stageSet === "street") {
    ctx.fillStyle = "#1c1f2b";
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    for (let y = 24; y < floorY; y += 26) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  } else if (stageSet === "podcast") {
    ctx.fillStyle = "#221a2b";
    ctx.fillRect(0, floorY, w, h - floorY);
    ctx.strokeStyle = "rgba(245,158,11,0.08)";
    ctx.lineWidth = 4;
    for (let x = 20; x < w; x += 38) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, floorY);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = "rgba(255,255,255,0.035)";
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
  }
}

function draw2DBackground(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  scale: number,
  stageSet: StageSetId,
  artStyle2D: ArtStyle2D,
  bgImg: HTMLImageElement | null,
  bgVideo: HTMLVideoElement | null,
  greenScreenMode: GreenScreenMode,
  screenImg: HTMLImageElement | null,
  screenVideo: HTMLVideoElement | null,
  bgCache: HTMLCanvasElement,
  cacheKeyRef: { current: string },
  dpr: number,
) {
  const paintMediaCover = (
    media: HTMLImageElement | HTMLVideoElement,
    mw: number,
    mh: number,
    x: number,
    y: number,
    bw: number,
    bh: number,
  ) => {
    const sc = Math.max(bw / mw, bh / mh);
    const dw = mw * sc;
    const dh = mh * sc;
    ctx.drawImage(media, x + (bw - dw) * 0.5, y + (bh - dh) * 0.5, dw, dh);
  };

  if (greenScreenMode === "full") {
    if (screenVideo && screenVideo.readyState >= 2 && screenVideo.videoWidth > 0) {
      paintMediaCover(screenVideo, screenVideo.videoWidth, screenVideo.videoHeight, 0, 0, w, h);
      return;
    }
    if (screenImg && screenImg.complete && screenImg.naturalWidth > 0) {
      paintMediaCover(screenImg, screenImg.naturalWidth, screenImg.naturalHeight, 0, 0, w, h);
      return;
    }
    ctx.fillStyle = "#00b140";
    ctx.fillRect(0, 0, w, h);
    return;
  }

  let drewBg = false;
  if (bgVideo && bgVideo.readyState >= 2 && bgVideo.videoWidth > 0) {
    paintMediaCover(bgVideo, bgVideo.videoWidth, bgVideo.videoHeight, 0, 0, w, h);
    ctx.fillStyle = "rgba(10,12,20,0.16)";
    ctx.fillRect(0, 0, w, h);
    drewBg = true;
  } else if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    paintMediaCover(bgImg, bgImg.naturalWidth, bgImg.naturalHeight, 0, 0, w, h);
    ctx.fillStyle = "rgba(10,12,20,0.22)";
    ctx.fillRect(0, 0, w, h);
    drewBg = true;
  }

  if (!drewBg) {
    // Blit pre-rendered static background canvas in <0.1ms (zero per-frame gradient allocation!)
    const key = `${w}x${h}@${dpr}:${stageSet}:${artStyle2D}`;
    if (cacheKeyRef.current !== key) {
      cacheKeyRef.current = key;
      bgCache.width = Math.max(1, Math.round(w * dpr));
      bgCache.height = Math.max(1, Math.round(h * dpr));
      const bCtx = bgCache.getContext("2d");
      if (bCtx) {
        bCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
        drawStatic2DBackgroundToCtx(bCtx, w, h, scale, stageSet, artStyle2D);
      }
    }
    ctx.drawImage(bgCache, 0, 0, w, h);
  }

  // Physical Green Screen Board behind 2D puppets when greenScreenMode === "board"
  if (greenScreenMode === "board") {
    const bw = Math.min(w * 0.66, 520 * scale);
    const bh = bw * (9 / 16);
    const bx = (w - bw) * 0.5;
    const by = h * 0.14;
    ctx.save();
    ctx.fillStyle = "#141822";
    ctx.fillRect(bx + 24, by + bh, 12, h * 0.8 - (by + bh));
    ctx.fillRect(bx + bw - 36, by + bh, 12, h * 0.8 - (by + bh));
    ctx.fillStyle = "#111827";
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(bx - 10, by - 10, bw + 20, bh + 20, 12);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.rect(bx, by, bw, bh);
    ctx.clip();
    if (screenVideo && screenVideo.readyState >= 2 && screenVideo.videoWidth > 0) {
      paintMediaCover(screenVideo, screenVideo.videoWidth, screenVideo.videoHeight, bx, by, bw, bh);
    } else if (screenImg && screenImg.complete && screenImg.naturalWidth > 0) {
      paintMediaCover(screenImg, screenImg.naturalWidth, screenImg.naturalHeight, bx, by, bw, bh);
    } else {
      ctx.fillStyle = "#00b140";
      ctx.fillRect(bx, by, bw, bh);
    }
    ctx.restore();
  }
}

function draw2DProp(
  ctx: CanvasRenderingContext2D,
  item: StagePropItem,
  idx: number,
  w: number,
  h: number,
  sc: number,
  t: number,
) {
  const baseX = item.slot === "left" ? w * 0.16 + idx * 36 * sc : item.slot === "right" ? w * 0.84 - idx * 36 * sc : w * 0.5 + (idx - 0.5) * 70 * sc;
  const baseY = h * 0.8;
  const ink = "#13151f";
  ctx.save();
  ctx.translate(baseX, baseY);
  ctx.scale(sc, sc);
  ctx.lineWidth = 4.5;
  ctx.strokeStyle = ink;
  ctx.lineJoin = "round";

  if (item.kind === "tree") {
    ctx.fillStyle = "#6b4226";
    ctx.fillRect(-16, -150, 32, 150);
    ctx.strokeRect(-16, -150, 32, 150);
    ctx.fillStyle = "#2f855a";
    const sway = Math.sin(t * 1.6 + idx) * 4;
    ctx.beginPath();
    ctx.arc(sway, -185, 62, 0, Math.PI * 2);
    ctx.arc(-44 + sway, -155, 42, 0, Math.PI * 2);
    ctx.arc(44 + sway, -155, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (item.kind === "sofa") {
    ctx.fillStyle = "#3b4d71";
    ctx.beginPath();
    ctx.roundRect(-78, -68, 156, 68, 14);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#526b99";
    ctx.beginPath();
    ctx.roundRect(-64, -108, 128, 46, 12);
    ctx.fill();
    ctx.stroke();
  } else if (item.kind === "desk") {
    ctx.fillStyle = "#7c4a2a";
    ctx.fillRect(-72, -88, 144, 16);
    ctx.strokeRect(-72, -88, 144, 16);
    ctx.fillStyle = "#1e293b";
    ctx.fillRect(-62, -72, 12, 72);
    ctx.fillRect(50, -72, 12, 72);
    ctx.fillStyle = "#38bdf8";
    ctx.fillRect(-26, -126, 52, 36);
    ctx.strokeRect(-26, -126, 52, 36);
  } else if (item.kind === "lamp") {
    ctx.fillStyle = "#1f2433";
    ctx.fillRect(-6, -240, 12, 240);
    ctx.fillStyle = "#fde68a";
    ctx.beginPath();
    ctx.arc(0, -246, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (item.kind === "crate") {
    ctx.fillStyle = "#925e36";
    ctx.fillRect(-38, -76, 76, 76);
    ctx.strokeRect(-38, -76, 76, 76);
    ctx.beginPath();
    ctx.moveTo(-38, -76);
    ctx.lineTo(38, 0);
    ctx.stroke();
  } else if (item.kind === "brazier") {
    ctx.fillStyle = "#473c35";
    ctx.beginPath();
    ctx.roundRect(-34, -82, 68, 28, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-10, -54, 20, 54);
    ctx.fillStyle = "#ff7a18";
    ctx.beginPath();
    ctx.moveTo(-24, -82);
    ctx.quadraticCurveTo(0, -144 - Math.sin(t * 14) * 10, 24, -82);
    ctx.fill();
  } else if (item.kind === "phone") {
    ctx.fillStyle = "#151924";
    ctx.beginPath();
    ctx.roundRect(-42, -162, 84, 152, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#2563eb";
    ctx.fillRect(-34, -148, 68, 124);
  } else if (item.kind === "coconut") {
    ctx.lineWidth = 3.5;
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? "#ca8a04" : "#a16207";
      ctx.fillRect(-10 + i * 0.6, -28 * (i + 1), 20 - i * 1.2, 28);
      ctx.strokeRect(-10 + i * 0.6, -28 * (i + 1), 20 - i * 1.2, 28);
    }
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.arc(-10, -162, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fef3c7";
    for (const [nx, ny] of [[-8, -168], [6, -168], [0, -162]]) {
      ctx.beginPath();
      ctx.arc(nx, ny, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    for (const ang of [-2.3, -1.6, -0.8, -0.1, 0.7]) {
      ctx.save();
      ctx.translate(0, -172);
      ctx.rotate(ang);
      ctx.fillStyle = "#166534";
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(36, -18, 72, 6);
      ctx.quadraticCurveTo(36, 16, 0, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (item.kind === "carpet") {
    ctx.fillStyle = "#b45309";
    ctx.beginPath();
    ctx.roundRect(-165, -42, 330, 86, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#facc15";
    ctx.beginPath();
    ctx.roundRect(-150, -32, 300, 66, 6);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 2.5;
    for (let dx = -120; dx <= 120; dx += 40) {
      ctx.beginPath();
      ctx.moveTo(dx, -22);
      ctx.lineTo(dx + 16, 0);
      ctx.lineTo(dx, 22);
      ctx.lineTo(dx - 16, 0);
      ctx.closePath();
      ctx.stroke();
    }
  } else if (item.kind === "basket") {
    // Round woven rice basket with green leaf trim & white rice mound
    ctx.fillStyle = "#ca8a04";
    ctx.beginPath();
    ctx.moveTo(-48, -32);
    ctx.lineTo(48, -32);
    ctx.lineTo(34, 4);
    ctx.lineTo(-34, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#16a34a";
    ctx.beginPath();
    ctx.ellipse(0, -34, 52, 10, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fefce8";
    ctx.beginPath();
    ctx.moveTo(-42, -34);
    ctx.quadraticCurveTo(0, -76, 42, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (item.kind === "cutlery") {
    ctx.fillStyle = "#cbd5e1";
    ctx.lineWidth = 3.5;
    // Fork
    ctx.save();
    ctx.translate(-16, -24);
    ctx.rotate(-0.18);
    ctx.fillRect(-5, -48, 10, 90);
    ctx.strokeRect(-5, -48, 10, 90);
    ctx.fillRect(-16, -86, 32, 40);
    ctx.strokeRect(-16, -86, 32, 40);
    ctx.restore();
    // Knife
    ctx.save();
    ctx.translate(16, -24);
    ctx.rotate(0.18);
    ctx.fillRect(-5, -36, 10, 78);
    ctx.strokeRect(-5, -36, 10, 78);
    ctx.beginPath();
    ctx.moveTo(-6, -36);
    ctx.lineTo(10, -36);
    ctx.quadraticCurveTo(14, -90, -6, -98);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (item.kind === "hut") {
    ctx.fillStyle = "#9a4a24";
    ctx.fillRect(-56, -90, 112, 90);
    ctx.strokeRect(-56, -90, 112, 90);
    ctx.fillStyle = "#2d160c";
    ctx.fillRect(-16, -58, 32, 58);
    ctx.strokeRect(-16, -58, 32, 58);
    ctx.fillStyle = "#a16207";
    ctx.beginPath();
    ctx.moveTo(-74, -84);
    ctx.quadraticCurveTo(0, -152, 74, -84);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (item.kind === "pot") {
    ctx.fillStyle = "#b45309";
    ctx.beginPath();
    ctx.ellipse(0, -30, 32, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#78350f";
    ctx.beginPath();
    ctx.roundRect(-16, -68, 32, 14, 5);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = "#64748b";
    ctx.beginPath();
    ctx.ellipse(0, -26, 48, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function draw2DAnimal(
  ctx: CanvasRenderingContext2D,
  item: StageCastItem,
  idx: number,
  w: number,
  h: number,
  sc: number,
  t: number,
) {
  const x = item.slot === "left" ? w * 0.2 + idx * 54 * sc : w * 0.8 - idx * 54 * sc;
  const y = item.kind === "bird" ? h * 0.3 : h * 0.82;
  const ink = "#13151f";
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc * (item.slot === "right" ? -1 : 1), sc);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.lineCap = "round";

  if (item.kind === "dog") {
    const hop = Math.abs(Math.sin(t * 5)) * livePerf.lipOpen * 10;
    ctx.translate(0, -hop);
    // Wagging tail
    ctx.strokeStyle = "#d49152";
    ctx.lineWidth = 11;
    ctx.beginPath();
    ctx.moveTo(-36, -42);
    ctx.lineTo(-56, -64 + Math.sin(t * 12) * 14);
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.5;
    ctx.fillStyle = "#d49152";
    ctx.beginPath();
    ctx.roundRect(-42, -56, 82, 40, 18);
    ctx.fill();
    ctx.stroke();
    // Legs
    ctx.fillRect(-30, -20, 12, 24);
    ctx.fillRect(18, -20, 12, 24);
    // Head
    ctx.beginPath();
    ctx.arc(34, -74, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#8f5528";
    ctx.beginPath();
    ctx.ellipse(18, -70, 9, 18, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(44, -78, 4.5, 0, Math.PI * 2);
    ctx.arc(58, -70, 5.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.kind === "cat") {
    ctx.strokeStyle = "#f97316";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(-22, -24);
    ctx.quadraticCurveTo(-52, -54 + Math.sin(t * 3.5) * 12, -38, -76);
    ctx.stroke();
    ctx.strokeStyle = ink;
    ctx.lineWidth = 4.5;
    ctx.fillStyle = "#f1f5f9";
    ctx.beginPath();
    ctx.ellipse(0, -34, 26, 36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(4, -76, 23, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f97316";
    for (const ex of [-10, 18]) {
      ctx.beginPath();
      ctx.moveTo(ex - 7, -92);
      ctx.lineTo(ex, -112);
      ctx.lineTo(ex + 7, -92);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = "#22c55e";
    ctx.beginPath();
    ctx.arc(-3, -78, 4, 0, Math.PI * 2);
    ctx.arc(13, -78, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.kind === "horse") {
    ctx.fillStyle = "#6e4328";
    ctx.beginPath();
    ctx.roundRect(-64, -108, 128, 56, 22);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-52, -56, 16, 56);
    ctx.fillRect(36, -56, 16, 56);
    ctx.beginPath();
    ctx.roundRect(38, -162, 34, 72, 12);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(52, -168, 46, 28, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.beginPath();
    ctx.arc(76, -156, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (item.kind === "bird") {
    const bob = Math.sin(t * 4.5) * 14;
    const flap = Math.sin(t * 10) * 26;
    ctx.translate(0, bob);
    ctx.fillStyle = "#0ea5e9";
    ctx.beginPath();
    ctx.ellipse(0, 0, 28, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#0369a1";
    ctx.beginPath();
    ctx.moveTo(-6, -4);
    ctx.lineTo(-42, -24 + flap);
    ctx.lineTo(12, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#f59e0b";
    ctx.beginPath();
    ctx.moveTo(26, -4);
    ctx.lineTo(42, 2);
    ctx.lineTo(26, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function Style2DPuppet({
  onCanvasReady,
  hotkeyFx = "none",
  directorCast,
  activeSlotId,
  stageSet = "studio",
  artStyle2D = "folk2d",
  customBgUrl = null,
  customBgKind = "image",
  greenScreen = false,
  greenScreenMode = greenScreen ? "full" : "off",
  screenMediaUrl = null,
  screenMediaKind = "image",
  stageProps = [],
  stageAnimals = [],
  bodyFraming = "half",
}: Style2DPuppetProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenImgRef = useRef<HTMLImageElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const greenModeRef = useRef<GreenScreenMode>(greenScreenMode);
  greenModeRef.current = greenScreenMode;
  const artStyleRef = useRef<ArtStyle2D>(artStyle2D);
  artStyleRef.current = artStyle2D;
  const customObjImgsRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const propsRef = useRef({
    hotkeyFx,
    directorCast,
    activeSlotId,
    stageSet,
    stageProps,
    stageAnimals,
    bodyFraming,
  });
  propsRef.current = {
    hotkeyFx,
    directorCast,
    activeSlotId,
    stageSet,
    stageProps,
    stageAnimals,
    bodyFraming,
  };

  useEffect(() => {
    if (bgVideoRef.current) {
      bgVideoRef.current.pause();
      bgVideoRef.current.src = "";
      bgVideoRef.current = null;
    }
    if (!customBgUrl) {
      bgImgRef.current = null;
      return;
    }
    if (customBgKind === "video") {
      bgImgRef.current = null;
      const vid = document.createElement("video");
      vid.src = customBgUrl;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      bgVideoRef.current = vid;
      vid.play().catch(() => {});
      return () => {
        vid.pause();
        vid.src = "";
      };
    }
    const img = new Image();
    img.src = customBgUrl;
    bgImgRef.current = img;
  }, [customBgUrl, customBgKind]);

  useEffect(() => {
    if (screenVideoRef.current) {
      screenVideoRef.current.pause();
      screenVideoRef.current.src = "";
      screenVideoRef.current = null;
    }
    if (!screenMediaUrl) {
      screenImgRef.current = null;
      return;
    }
    if (screenMediaKind === "video") {
      screenImgRef.current = null;
      const vid = document.createElement("video");
      vid.src = screenMediaUrl;
      vid.loop = true;
      vid.muted = true;
      vid.playsInline = true;
      screenVideoRef.current = vid;
      vid.play().catch(() => {});
      return () => {
        vid.pause();
        vid.src = "";
      };
    }
    const img = new Image();
    img.src = screenMediaUrl;
    screenImgRef.current = img;
  }, [screenMediaUrl, screenMediaKind]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    onCanvasReady?.(canvas);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let prevTime = performance.now();
    let currentDpr = 1;
    let lastTimelineUiSync = 0;
    const bgCacheCanvas = document.createElement("canvas");
    const bgCacheKeyRef = { current: "" };
    let dragSlotId: string | null = null;
    let dragOffsetX = 0;
    let dragOffsetZ = 0;

    const spring = {
      hairLagX: 0,
      hairVelX: 0,
      headX: 0,
      headY: 0,
      headRot: 0,
      squash: 1,
      lHandX: -120,
      lHandY: 95,
      rHandX: 120,
      rHandY: 95,
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const w = Math.max(1, parent.clientWidth);
      const h = Math.max(1, parent.clientHeight);
      currentDpr = Math.min(window.devicePixelRatio || 1, w > 1100 ? 1.25 : 1.5);
      canvas.width = Math.round(w * currentDpr);
      canvas.height = Math.round(h * currentDpr);
      ctx.setTransform(currentDpr, 0, 0, currentDpr, 0, 0);
      bgCacheKeyRef.current = "";
    };
    resize();
    const ro = new ResizeObserver(resize);
    if (canvas.parentElement) ro.observe(canvas.parentElement);

    const onPointerDown = (e: PointerEvent) => {
      const cast = propsRef.current.directorCast;
      if (!cast || cast.length === 0) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const w = rect.width || 1;
      const h = rect.height || 1;
      const isFull = propsRef.current.bodyFraming === "full";
      const cyBase = isFull ? h * 0.52 : h * 0.65;
      let bestId: string | null = null;
      let bestDist = Infinity;
      for (const actor of cast) {
        const rt = liveStageMove.positions.get(actor.slotId) ?? { x: actor.x, z: actor.z, facing: actor.facing, isWalking: false };
        const ax = w * 0.5 + rt.x * (w * 0.24);
        const ay = cyBase + rt.z * 18;
        const d = Math.hypot(px - ax, py - ay);
        if (d < 130 && d < bestDist) {
          bestDist = d;
          bestId = actor.slotId;
        }
      }
      if (bestId) {
        dragSlotId = bestId;
        useStudioDirector.getState().setActiveActorSlot(bestId);
        const rt = liveStageMove.positions.get(bestId)!;
        dragOffsetX = px - (w * 0.5 + rt.x * (w * 0.24));
        dragOffsetZ = py - (cyBase + rt.z * 18);
        canvas.setPointerCapture(e.pointerId);
        canvas.style.cursor = "grabbing";
      }
    };
    const onPointerMove = (e: PointerEvent) => {
      if (!dragSlotId) return;
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left - dragOffsetX;
      const py = e.clientY - rect.top - dragOffsetZ;
      const w = rect.width || 1;
      const h = rect.height || 1;
      const isFull = propsRef.current.bodyFraming === "full";
      const cyBase = isFull ? h * 0.52 : h * 0.65;
      const rt = liveStageMove.positions.get(dragSlotId);
      if (rt) {
        rt.x = Math.max(-2.1, Math.min(2.1, (px - w * 0.5) / (w * 0.24)));
        rt.z = Math.max(-0.9, Math.min(0.8, (py - cyBase) / 18));
      }
    };
    const onPointerUp = () => {
      dragSlotId = null;
      canvas.style.cursor = "grab";
    };
    canvas.style.cursor = "grab";
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);

    const drawPuppet = (
      cx: number,
      cy: number,
      pScale: number,
      palette: SculptedActorPalette,
      isActive: boolean,
      action: ActionPreset,
      ex: number,
      fx: "none" | "shock" | "rage" | "smirk" | "blush",
      showLegs: boolean,
      t: number,
    ) => {
      const archetype = palette.folkArchetype ?? "standard";
      const isKtbChar = archetype !== "standard";
      const isFolk = isKtbChar || artStyleRef.current === "folk2d";
      const ink = isFolk ? "#160d09" : "#13151f";
      const archScale = archetype === "rakshas" ? 1.24 : archetype === "king" ? 0.9 : 1;
      ctx.save();
      ctx.translate(cx, cy + (archetype === "king" ? 18 : archetype === "rakshas" ? -18 : 0) * pScale);
      ctx.scale(pScale * archScale, pScale * archScale);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Compute facial & body signals (active actor mirrors live camera; co-stars react naturally!)
      const pBlinkCycle = (t + 1.3) % 3.8;
      const autoBlink = pBlinkCycle < 0.13 ? Math.sin((pBlinkCycle / 0.13) * Math.PI) : 0;

      const blinkL = isActive ? bsVal("eyeBlinkLeft", 1.15) : autoBlink;
      const blinkR = isActive ? bsVal("eyeBlinkRight", 1.15) : autoBlink;
      const wideL = isActive ? Math.max(bsVal("eyeWideLeft", ex), fx === "shock" ? 0.95 : 0) : bsVal("eyeWideLeft", 0.5);
      const wideR = isActive ? Math.max(bsVal("eyeWideRight", ex), fx === "shock" ? 0.95 : 0) : bsVal("eyeWideRight", 0.5);
      const squintL = isActive ? Math.max(bsVal("eyeSquintLeft", ex), bsVal("cheekSquintLeft", ex) * 0.7) : 0.12;
      const squintR = isActive ? Math.max(bsVal("eyeSquintRight", ex), bsVal("cheekSquintRight", ex) * 0.7) : 0.12;

      const lookX = isActive
        ? Math.max(-1, Math.min(1, (bsVal("eyeLookOutLeft", 1) - bsVal("eyeLookInLeft", 1) + bsVal("eyeLookInRight", 1) - bsVal("eyeLookOutRight", 1)) * 0.95))
        : Math.sin(t * 0.8) * 0.2;
      const lookY = isActive
        ? Math.max(-1, Math.min(1, (bsVal("eyeLookUpLeft", 1) + bsVal("eyeLookUpRight", 1) - bsVal("eyeLookDownLeft", 1) - bsVal("eyeLookDownRight", 1)) * 0.75))
        : 0;

      const browInnerUp = isActive ? Math.max(bsVal("browInnerUp", ex), fx === "shock" ? 0.9 : 0) : bsVal("eyeWideLeft", 0.5);
      const browOuterUpL = isActive ? Math.max(bsVal("browOuterUpLeft", ex), fx === "smirk" ? 0.85 : 0) : 0.12;
      const browOuterUpR = isActive ? bsVal("browOuterUpRight", ex) : 0.12;
      const browDownL = isActive ? Math.max(bsVal("browDownLeft", ex), fx === "rage" ? 0.95 : 0) : 0;
      const browDownR = isActive ? Math.max(bsVal("browDownRight", ex), fx === "rage" ? 0.95 : 0) : 0;

      const jawOpen = isActive ? Math.max(bsVal("jawOpen", ex), fx === "shock" ? 0.85 : 0) : 0;
      const smileL = isActive
        ? Math.max(bsVal("mouthSmileLeft", ex), fx === "smirk" ? 0.95 : fx === "blush" ? 0.8 : 0)
        : 0.35 + bsVal("mouthSmileLeft", 0.35);
      const smileR = isActive
        ? Math.max(bsVal("mouthSmileRight", ex), fx === "blush" ? 0.8 : 0)
        : 0.35 + bsVal("mouthSmileRight", 0.35);
      const frownL = isActive ? Math.max(bsVal("mouthFrownLeft", ex), fx === "rage" ? 0.75 : 0) : 0;
      const frownR = isActive ? Math.max(bsVal("mouthFrownRight", ex), fx === "rage" ? 0.75 : 0) : 0;
      const pucker = isActive ? bsVal("mouthPucker", ex) : 0;
      const funnel = isActive ? Math.max(bsVal("mouthFunnel", ex), fx === "shock" ? 0.55 : 0) : 0;
      const cheekPuff = isActive ? bsVal("cheekPuff", ex) : 0;
      const tongueOut = isActive ? bsVal("tongueOut", ex) : 0;

      // Action animation offsets (walk, run, wave, dance, jump, hero, sit)
      let bounceY = 0;
      let swayX = 0;
      let torsoRot = isActive ? livePerf.torsoRoll * 0.45 : Math.sin(t * 1.1) * 0.03;
      let lLegSwing = 0;
      let rLegSwing = 0;
      let lHX = isActive ? spring.lHandX : -95;
      let lHY = isActive ? spring.lHandY : 122 + Math.sin(t * 2) * 5;
      let rHX = isActive ? spring.rHandX : 95;
      let rHY = isActive ? spring.rHandY : 122 + Math.cos(t * 2) * 5;

      if (action === "walk") {
        const cyc = t * 6.0;
        bounceY = -Math.abs(Math.cos(cyc)) * 14;
        lLegSwing = Math.sin(cyc) * 32;
        rLegSwing = -Math.sin(cyc) * 32;
        lHX = -92 + Math.sin(cyc) * 26;
        lHY = 112;
        rHX = 92 - Math.sin(cyc) * 26;
        rHY = 112;
      } else if (action === "run") {
        const cyc = t * 10.5;
        bounceY = -Math.abs(Math.cos(cyc)) * 26;
        torsoRot += 0.1;
        lLegSwing = Math.sin(cyc) * 46;
        rLegSwing = -Math.sin(cyc) * 46;
        lHX = -76 + Math.sin(cyc) * 42;
        lHY = 78;
        rHX = 76 - Math.sin(cyc) * 42;
        rHY = 78;
      } else if (action === "wave") {
        rHX = 128 + Math.sin(t * 10) * 28;
        rHY = -75 + Math.cos(t * 10) * 14;
        lHX = -95;
        lHY = 125;
      } else if (action === "dance") {
        const b = t * 6.8;
        swayX = Math.sin(b) * 20;
        bounceY = -Math.abs(Math.sin(b)) * 18;
        torsoRot = -Math.sin(b) * 0.14;
        lHX = -112;
        lHY = 18 + Math.sin(b) * 58;
        rHX = 112;
        rHY = 18 - Math.sin(b) * 58;
      } else if (action === "jump") {
        const c = (t * 1.45) % 1;
        const air = c > 0.25 && c < 0.82 ? Math.sin(((c - 0.25) / 0.57) * Math.PI) : 0;
        bounceY = -air * 92;
        lHX = -118;
        lHY = 90 - air * 145;
        rHX = 118;
        rHY = 90 - air * 145;
      } else if (action === "hero") {
        rHX = 122;
        rHY = -65;
        lHX = -86;
        lHY = 92;
      } else if (action === "sit") {
        bounceY = 48;
      } else if (action === "explain" || action === "talk") {
        lHX = -104 + Math.sin(t * 4.2) * 24;
        lHY = 78 + Math.cos(t * 3.1) * 18;
        rHX = 104 - Math.cos(t * 4.2) * 24;
        rHY = 78 - Math.sin(t * 3.1) * 18;
      } else if (action === "point") {
        rHX = 138;
        rHY = 14 + Math.sin(t * 4) * 8;
      } else if (action === "namaste") {
        lHX = -18;
        lHY = 66;
        rHX = 18;
        rHY = 66;
      } else if (action === "salute") {
        rHX = 76;
        rHY = -72;
      } else if (action === "think") {
        rHX = 24;
        rHY = -18;
      } else if (action === "clap") {
        const d = Math.abs(Math.sin(t * 10)) * 34;
        lHX = -14 - d;
        lHY = 74;
        rHX = 14 + d;
        rHY = 74;
      } else if (action === "thumbsup") {
        rHX = 112;
        rHY = 8 + Math.sin(t * 4) * 10;
      } else if (action === "laugh") {
        bounceY = -Math.abs(Math.sin(t * 11)) * 12;
        lHX = -74;
        lHY = 64;
        rHX = 74;
        rHY = 64;
      } else if (action === "shock") {
        lHX = -92;
        lHY = -28;
        rHX = 92;
        rHY = -28;
      } else if (action === "angry") {
        lHX = -114;
        lHY = 82;
        rHX = 114;
        rHY = 82;
      } else if (action === "sad") {
        bounceY = 12;
        lHX = -78;
        lHY = 134;
        rHX = 78;
        rHY = 134;
      } else if (action === "bhangra") {
        const b = t * 7.2;
        swayX = Math.sin(b) * 18;
        bounceY = -Math.abs(Math.sin(b)) * 24;
        lLegSwing = Math.max(0, Math.sin(b)) * 32;
        rLegSwing = -Math.max(0, -Math.sin(b)) * 32;
        lHX = -124 + Math.sin(b) * 16;
        lHY = -68;
        rHX = 124 - Math.sin(b) * 16;
        rHY = -68;
      } else if (action === "march") {
        const s = Math.sin(t * 6.2);
        bounceY = -Math.abs(s) * 14;
        lLegSwing = s * 34;
        rLegSwing = -s * 34;
        lHX = -95 - s * 32;
        lHY = 78;
        rHX = 95 + s * 32;
        rHY = 78;
      } else if (action === "kick") {
        rLegSwing = Math.max(12, Math.abs(Math.sin(t * 4.5)) * 68);
        rHX = 118;
        rHY = 42;
      } else if (action === "punch") {
        const p = Math.sin(t * 8.2);
        rHX = 95 + Math.max(0, -p) * 55;
        rHY = 56;
        lHX = -95 - Math.max(0, p) * 55;
        lHY = 56;
      }

      const headX = isActive ? spring.headX : Math.sin(t * 0.9) * 5;
      const headY = isActive ? spring.headY : Math.sin(t * 3.5) * livePerf.lipOpen * 6;
      const headRot = isActive ? spring.headRot : Math.sin(t * 0.8) * 0.05;
      const hairLag = isActive ? spring.hairLagX : Math.sin(t * 1.4) * 3;
      const squash = isActive ? spring.squash : 1;

      // Ground contact shadow
      ctx.fillStyle = "rgba(0,0,0,0.32)";
      ctx.beginPath();
      ctx.ellipse(swayX, showLegs ? 286 : 182, showLegs ? 98 : 138, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(swayX, bounceY);

      // Comic shock burst lines behind head
      const shockAmt = (wideL + wideR) * 0.5;
      if (isActive && shockAmt > 0.45) {
        ctx.save();
        ctx.translate(headX, -98 + headY);
        ctx.strokeStyle = `rgba(251, 191, 36, ${Math.min(0.85, (shockAmt - 0.4) * 1.4)})`;
        ctx.lineWidth = 4;
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2 + t * 0.6;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 118, Math.sin(a) * 118);
          ctx.lineTo(Math.cos(a) * 155, Math.sin(a) * 155);
          ctx.stroke();
        }
        ctx.restore();
      }

      const actorForm = palette.actorForm ?? "human";
      const isNonHuman = actorForm !== "human";

      // Animated 2D Legs when in Full Body / Walking (Bare Muscular Feet for KTB Rakshas/King, Shoes for Standard)
      if (showLegs && actorForm !== "planet") {
        const drawLeg = (lx: number, swing: number) => {
          if (isKtbChar && !isNonHuman) {
            // Muscular bare legs & feet with KTB gold anklets + 5 toes
            ctx.strokeStyle = ink;
            ctx.lineWidth = archetype === "rakshas" ? 36 : 34;
            ctx.beginPath();
            ctx.moveTo(lx, 170);
            ctx.lineTo(lx + swing, 258);
            ctx.stroke();

            ctx.strokeStyle = palette.skin;
            ctx.lineWidth = archetype === "rakshas" ? 26 : 24;
            ctx.beginPath();
            ctx.moveTo(lx, 170);
            ctx.lineTo(lx + swing, 258);
            ctx.stroke();

            // Anklet band (gold/orange beaded)
            ctx.fillStyle = palette.trimMetal;
            ctx.strokeStyle = ink;
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.roundRect(lx + swing - 16, 244, 32, 11, 4);
            ctx.fill();
            ctx.stroke();

            // Bare foot with subtle toe lines
            ctx.fillStyle = palette.skin;
            ctx.beginPath();
            ctx.ellipse(lx + swing + 8, 268, 25, 11, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.lineWidth = 2;
            for (const tx of [14, 20, 25]) {
              ctx.beginPath();
              ctx.moveTo(lx + swing + tx, 264);
              ctx.lineTo(lx + swing + tx, 273);
              ctx.stroke();
            }
          } else {
            ctx.strokeStyle = ink;
            ctx.lineWidth = isNonHuman ? 24 : 34;
            ctx.beginPath();
            ctx.moveTo(lx, isNonHuman ? 105 : 174);
            ctx.lineTo(lx + swing, isNonHuman ? 195 : 266);
            ctx.stroke();

            ctx.strokeStyle = palette.outfitAccent;
            ctx.lineWidth = isNonHuman ? 14 : 22;
            ctx.beginPath();
            ctx.moveTo(lx, isNonHuman ? 105 : 174);
            ctx.lineTo(lx + swing, isNonHuman ? 195 : 266);
            ctx.stroke();

            ctx.fillStyle = palette.hair;
            ctx.strokeStyle = ink;
            ctx.lineWidth = 5;
            ctx.beginPath();
            ctx.ellipse(lx + swing + 8, isNonHuman ? 202 : 274, isNonHuman ? 20 : 24, isNonHuman ? 11 : 13, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        };
        drawLeg(-34, lLegSwing);
        drawLeg(34, rLegSwing);
      }

      // Torso / Body (KTB Bare Chest + Dhoti / Rani Saree / Standard Hoodie)
      ctx.save();
      ctx.rotate(torsoRot);

      if (!isNonHuman && isKtbChar) {
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5;
        if (archetype === "rakshas" || archetype === "king") {
          const isKing = archetype === "king";
          const torsoW = isKing ? 86 : 80;
          // Bare chest skin silhouette (broad or potbellied)
          ctx.fillStyle = palette.skin;
          ctx.beginPath();
          ctx.moveTo(-torsoW + 10, 128);
          ctx.quadraticCurveTo(-torsoW - (isKing ? 18 : 6), 68, -60, 20);
          ctx.quadraticCurveTo(0, 6, 60, 20);
          ctx.quadraticCurveTo(torsoW + (isKing ? 18 : 6), 68, torsoW - 10, 128);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Soft pectoral / potbelly contour lines
          ctx.strokeStyle = palette.skinShadow;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          if (isKing) {
            ctx.arc(0, 96, 36, 0.25, Math.PI - 0.25);
          } else {
            ctx.arc(-24, 58, 22, 0.3, Math.PI * 0.85);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(24, 58, 22, Math.PI * 0.15, Math.PI * 0.7);
          }
          ctx.stroke();

          // Diagonal sacred/decorative chest sash on Rakshas OR hanging double-strand gold necklace on King
          ctx.strokeStyle = ink;
          ctx.lineWidth = 3.5;
          if (!isKing) {
            ctx.fillStyle = palette.outfitAccent;
            ctx.beginPath();
            ctx.moveTo(-54, 24);
            ctx.lineTo(-26, 20);
            ctx.lineTo(66, 124);
            ctx.lineTo(42, 130);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else {
            // Bright yellow-gold crescent collar + hanging double-strand chain on King
            ctx.fillStyle = palette.trimMetal;
            ctx.beginPath();
            ctx.ellipse(0, 28, 44, 18, 0, 0, Math.PI);
            ctx.fill();
            ctx.stroke();
            ctx.strokeStyle = palette.trimMetal;
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.arc(0, 56, 34, 0.15, Math.PI - 0.15);
            ctx.stroke();
            ctx.strokeStyle = ink;
            ctx.lineWidth = 2;
            ctx.stroke();
          }

          // Neck collar necklace
          ctx.fillStyle = palette.trimMetal;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.roundRect(-28, 12, 56, 14, 7);
          ctx.fill();
          ctx.stroke();

          // Pleated/Striped Folk Dhoti Lower Garment + Ornate Waistband
          ctx.fillStyle = palette.outfitMain;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(-torsoW + 10, 122);
          ctx.lineTo(torsoW - 10, 122);
          ctx.lineTo(torsoW + 2, 190);
          ctx.lineTo(-torsoW - 2, 190);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Fine vertical dhoti pleats & trim border
          ctx.strokeStyle = ink;
          ctx.lineWidth = 2;
          for (let sx = -torsoW + 26; sx <= torsoW - 26; sx += 18) {
            ctx.beginPath();
            ctx.moveTo(sx, 126);
            ctx.lineTo(sx + (sx > 0 ? 4 : -4), 186);
            ctx.stroke();
          }
          ctx.fillStyle = palette.outfitAccent;
          ctx.lineWidth = 3.5;
          ctx.fillRect(-torsoW + 8, 118, (torsoW - 8) * 2, 15);
          ctx.strokeRect(-torsoW + 8, 118, (torsoW - 8) * 2, 15);
          // Gold hem on King's dark brown dhoti
          if (isKing) {
            ctx.fillStyle = palette.trimMetal;
            ctx.fillRect(-torsoW - 1, 180, torsoW * 2 + 2, 10);
            ctx.strokeRect(-torsoW - 1, 180, torsoW * 2 + 2, 10);
          }
        } else {
          // Rani / Villager Traditional Folk Kurta or Saree Drape with Decorative Border
          ctx.fillStyle = palette.outfitMain;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.moveTo(-76, 186);
          ctx.quadraticCurveTo(-88, 72, -60, 22);
          ctx.quadraticCurveTo(0, 6, 60, 22);
          ctx.quadraticCurveTo(88, 72, 76, 186);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Zari / Folk Sash Diagonal Drape (Saree Pallu for Rani / Gamcha Scarf for Villager)
          ctx.fillStyle = palette.outfitAccent;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(-54, 22);
          ctx.lineTo(-28, 22);
          ctx.lineTo(64, 150);
          ctx.lineTo(38, 154);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = palette.trimMetal;
          ctx.beginPath();
          ctx.ellipse(0, 24, 46, 18, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Neck
        ctx.fillStyle = palette.skinShadow;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.roundRect(-22, -26, 44, 52, 14);
        ctx.fill();
        ctx.stroke();
      } else if (!isNonHuman) {
        ctx.fillStyle = palette.outfitMain;
        ctx.strokeStyle = ink;
        ctx.lineWidth = isFolk ? 5 : 6;
        ctx.beginPath();
        ctx.moveTo(-78, 182);
        ctx.quadraticCurveTo(-92, 72, -62, 22);
        ctx.quadraticCurveTo(0, 4, 62, 22);
        ctx.quadraticCurveTo(92, 72, 78, 182);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Subtle torso rim highlight & collar depth without altering silhouette
        ctx.fillStyle = "rgba(255,255,255,0.12)";
        ctx.beginPath();
        ctx.ellipse(-26, 72, 22, 54, 0.12, 0, Math.PI * 2);
        ctx.fill();

        // Collar
        ctx.fillStyle = palette.outfitAccent;
        ctx.beginPath();
        ctx.ellipse(0, 24, 48, 22, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Soft chin-to-neck cast shadow
        ctx.fillStyle = "rgba(15, 23, 42, 0.18)";
        ctx.beginPath();
        ctx.ellipse(0, 16, 36, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        // Mythic armor chest emblem if warrior
        if (palette.warriorArmor) {
          ctx.fillStyle = palette.trimMetal;
          ctx.beginPath();
          ctx.moveTo(0, 52);
          ctx.lineTo(28, 92);
          ctx.lineTo(0, 128);
          ctx.lineTo(-28, 92);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          // Drawstrings
          ctx.strokeStyle = "#fef3c7";
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.moveTo(-18, 36);
          ctx.quadraticCurveTo(-22 + hairLag * 0.25, 68, -16 + hairLag * 0.35, 92);
          ctx.moveTo(18, 36);
          ctx.quadraticCurveTo(22 + hairLag * 0.25, 68, 16 + hairLag * 0.35, 92);
          ctx.stroke();
        }

        // Neck
        ctx.fillStyle = palette.skinShadow;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.roundRect(-22, -26, 44, 54, 14);
        ctx.fill();
        ctx.stroke();
      }

      // 2-Bone IK Arms (Bare skin + gold armlets/wristbands for KTB Rakshas/King, Sleeves for Standard/Villager)
      const drawIKArm = (side: -1 | 1, handX: number, handY: number) => {
        const sx = side * 66;
        const sy = 44 - (isActive ? (side === -1 ? livePerf.shoulderLiftL : livePerf.shoulderLiftR) * 16 : 0);
        const ik = solve2BoneIK(sx, sy, handX, handY, 68, 64, side === -1 ? -1 : 1);
        const bareArm = isKtbChar && (archetype === "rakshas" || archetype === "king");

        ctx.strokeStyle = ink;
        ctx.lineWidth = bareArm ? 32 : 34;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ik.ex, ik.ey);
        ctx.lineTo(ik.hx, ik.hy);
        ctx.stroke();

        ctx.strokeStyle = bareArm ? palette.skin : palette.outfitMain;
        ctx.lineWidth = bareArm ? 22 : 22;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ik.ex, ik.ey);
        ctx.lineTo(ik.hx, ik.hy);
        ctx.stroke();

        if (isKtbChar) {
          // Gold armlet (baju-band) & wristband bangles
          ctx.fillStyle = palette.trimMetal;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc((sx + ik.ex) * 0.5, (sy + ik.ey) * 0.5, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(ik.hx * 0.85 + ik.ex * 0.15, ik.hy * 0.85 + ik.ey * 0.15, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        if (isFolk) {
          // Expressive 5-Fingered Kalighat Hand (Thumb + 4 tapered fingers)
          ctx.save();
          ctx.translate(ik.hx, ik.hy);
          const armAng = Math.atan2(ik.hy - ik.ey, ik.hx - ik.ex);
          ctx.rotate(armAng);
          ctx.fillStyle = palette.skin;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 4;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.ellipse(4, 0, 15, 13, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          const fSpecs: Array<[number, number, number, number, number]> = [
            [-2, -9 * side, 11, -18 * side, 6.5],
            [11, -8, 25, -10, 5.5],
            [14, -2, 29, -2, 5.5],
            [14, 4, 27, 5, 5.5],
            [11, 9, 23, 12, 5],
          ];
          for (const [fx0, fy0, fx1, fy1, lw] of fSpecs) {
            ctx.strokeStyle = ink;
            ctx.lineWidth = lw + 4;
            ctx.beginPath();
            ctx.moveTo(fx0, fy0);
            ctx.lineTo(fx1, fy1);
            ctx.stroke();
            ctx.strokeStyle = palette.skin;
            ctx.lineWidth = lw;
            ctx.beginPath();
            ctx.moveTo(fx0, fy0);
            ctx.lineTo(fx1, fy1);
            ctx.stroke();
          }
          ctx.restore();
        } else {
          ctx.fillStyle = palette.skin;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.arc(ik.hx, ik.hy, 19, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Subtle articulated thumb mitt bump
          ctx.beginPath();
          ctx.arc(ik.hx - side * 12, ik.hy - 8, 7.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      };

      drawIKArm(-1, lHX, lHY);
      drawIKArm(1, rHX, rHY);
      ctx.restore();

      // Head (or Full Non-Human Expressive Body!)
      ctx.save();
      ctx.translate(headX, (isNonHuman ? -18 : -98) + headY);
      ctx.rotate(headRot);
      ctx.scale(1 / Math.sqrt(squash), squash);

      const parallaxX = isActive ? livePerf.headYaw * 24 : 0;
      const parallaxY = isActive ? livePerf.headPitch * 16 : 0;

      if (!isNonHuman) {
        if (isKtbChar) {
          // Back Hair Silhouette tailored per KTB Character Archetype
          ctx.fillStyle = palette.hair;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 5.5;
          if (archetype === "rakshas") {
            // Spiky radiating flame hair crown!
            ctx.beginPath();
            const spikes = 13;
            for (let i = 0; i <= spikes; i++) {
              const ang = -Math.PI * 1.05 + (i / spikes) * Math.PI * 1.1;
              const r = i % 2 === 0 ? 132 : 98;
              const sx = Math.cos(ang) * r + hairLag * 0.35;
              const sy = Math.sin(ang) * r - 12;
              if (i === 0) ctx.moveTo(sx, sy);
              else ctx.lineTo(sx, sy);
            }
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (archetype === "king" || archetype === "rani") {
            // Swept hair with low traditional choti/bun at nape
            ctx.beginPath();
            ctx.ellipse(-parallaxX * 0.25, -14, 96, 94, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(-86, 22, 26, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            if (archetype === "rani") {
              // White jasmine flower gajra dots around bun
              ctx.fillStyle = "#fefce8";
              for (let gi = -2; gi <= 2; gi++) {
                ctx.beginPath();
                ctx.arc(-72 + gi * 4, 22 + gi * 9, 6, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
              }
            }
          } else {
            ctx.beginPath();
            ctx.ellipse(-parallaxX * 0.25, -14, 98, 96, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        } else {
          // Standard Back hair
          ctx.fillStyle = palette.hair;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.ellipse(-parallaxX * 0.25, -14, 98, 96, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Ears + KTB Folk Jewelry (Flower Cluster Earring on Rakshas / Gold Hoop on King / Jhumka on Rani)
        for (const side of [-1, 1]) {
          ctx.fillStyle = palette.skinShadow;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.ellipse(side * 88 - parallaxX * 0.22, 8, 17, 24, side * 0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          if (archetype === "rakshas") {
            // Cream 5-petal flower earring
            const exE = side * 90 - parallaxX * 0.22;
            const eyE = 30;
            ctx.fillStyle = "#fef3c7";
            ctx.lineWidth = 2.5;
            for (let pi = 0; pi < 5; pi++) {
              const pa = (pi / 5) * Math.PI * 2;
              ctx.beginPath();
              ctx.arc(exE + Math.cos(pa) * 9, eyE + Math.sin(pa) * 9, 6.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
            }
            ctx.fillStyle = "#ea580c";
            ctx.beginPath();
            ctx.arc(exE, eyE, 5, 0, Math.PI * 2);
            ctx.fill();
          } else if (archetype === "king" || archetype === "rani") {
            ctx.strokeStyle = palette.trimMetal;
            ctx.lineWidth = 5.5;
            ctx.beginPath();
            ctx.arc(side * 90 - parallaxX * 0.22, 32, 11, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // Face silhouette (Zero per-frame radial gradients for blazing 60fps!)
        const puffW = cheekPuff * 16;
        ctx.fillStyle = palette.skin;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5.5;
        ctx.beginPath();
        ctx.moveTo(-84, -18);
        ctx.bezierCurveTo(-88, -86, -48, -104, 0, -104);
        ctx.bezierCurveTo(48, -104, 88, -86, 84, -18);
        ctx.bezierCurveTo(88 + puffW, 48, 52 + puffW * 0.5, 88, 0, 92);
        ctx.bezierCurveTo(-52 - puffW * 0.5, 88, -88 - puffW, 48, -84, -18);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (archetype === "king") {
          // Comic double-chin / chubby cheek fold
          ctx.strokeStyle = palette.skinShadow;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(0, 68, 34, 0.2, Math.PI - 0.2);
          ctx.stroke();
        }
      } else {
        // Hand-Inked 2D Non-Human Silhouettes!
        ctx.strokeStyle = ink;
        ctx.lineWidth = 6;

        if (actorForm === "blob") {
          ctx.fillStyle = palette.outfitMain;
          ctx.beginPath();
          ctx.moveTo(-104, 52);
          ctx.bezierCurveTo(-116, -68, -68, -124, 0, -126);
          ctx.bezierCurveTo(68, -124, 116, -68, 104, 52);
          ctx.bezierCurveTo(96, 114, 48, 124, 0, 124);
          ctx.bezierCurveTo(-48, 124, -96, 114, -104, 52);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Glossy highlight + crown curl
          ctx.fillStyle = "rgba(255,255,255,0.28)";
          ctx.beginPath();
          ctx.ellipse(-44, -72, 22, 12, -0.5, 0, Math.PI * 2);
          ctx.fill();
        } else if (actorForm === "coffee") {
          // Takeaway cup body
          ctx.fillStyle = "#f8fafc";
          ctx.beginPath();
          ctx.moveTo(-88, -92);
          ctx.lineTo(88, -92);
          ctx.lineTo(66, 116);
          ctx.lineTo(-66, 116);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Colored sleeve
          ctx.fillStyle = palette.outfitMain;
          ctx.beginPath();
          ctx.moveTo(-82, -46);
          ctx.lineTo(82, -46);
          ctx.lineTo(72, 66);
          ctx.lineTo(-72, 66);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Takeaway dome lid
          ctx.fillStyle = palette.outfitAccent;
          ctx.beginPath();
          ctx.roundRect(-102, -114, 204, 24, 10);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#f8fafc";
          ctx.beginPath();
          ctx.roundRect(-84, -138, 168, 28, 10);
          ctx.fill();
          ctx.stroke();
        } else if (actorForm === "apple") {
          ctx.fillStyle = palette.outfitMain;
          ctx.beginPath();
          ctx.moveTo(0, -92);
          ctx.bezierCurveTo(62, -128, 128, -56, 108, 34);
          ctx.bezierCurveTo(94, 108, 36, 122, 0, 106);
          ctx.bezierCurveTo(-36, 122, -94, 108, -108, 34);
          ctx.bezierCurveTo(-128, -56, -62, -128, 0, -92);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Stem & leaf
          ctx.strokeStyle = "#713f12";
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(0, -92);
          ctx.quadraticCurveTo(6, -126, 16, -142);
          ctx.stroke();
          ctx.fillStyle = "#22c55e";
          ctx.strokeStyle = ink;
          ctx.lineWidth = 5;
          ctx.beginPath();
          ctx.ellipse(46, -126, 36, 16, -0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (actorForm === "phone") {
          ctx.fillStyle = palette.outfitMain;
          ctx.beginPath();
          ctx.roundRect(-94, -138, 188, 266, 28);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = palette.outfitAccent;
          ctx.beginPath();
          ctx.roundRect(-80, -120, 160, 230, 18);
          ctx.fill();
          ctx.stroke();
          // Dynamic island notch
          ctx.fillStyle = ink;
          ctx.beginPath();
          ctx.roundRect(-28, -110, 56, 14, 7);
          ctx.fill();
        } else if (actorForm === "planet") {
          // Back ring arc
          ctx.strokeStyle = palette.outfitAccent;
          ctx.lineWidth = 18;
          ctx.beginPath();
          ctx.ellipse(0, 10, 156, 36, -0.18, Math.PI, Math.PI * 2);
          ctx.stroke();
          // Globe
          ctx.fillStyle = palette.outfitMain;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 6;
          ctx.beginPath();
          ctx.arc(0, 0, 114, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Continents
          ctx.fillStyle = "#22c55e";
          ctx.beginPath();
          ctx.ellipse(-74, -36, 26, 38, 0.3, 0, Math.PI * 2);
          ctx.ellipse(78, 34, 24, 34, -0.2, 0, Math.PI * 2);
          ctx.fill();
        } else if (actorForm === "robot") {
          // Antenna
          ctx.strokeStyle = ink;
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(0, -108);
          ctx.lineTo(0, -148);
          ctx.stroke();
          ctx.fillStyle = palette.outfitAccent;
          ctx.beginPath();
          ctx.arc(0, -156, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Metallic TV head
          ctx.fillStyle = palette.outfitMain;
          ctx.beginPath();
          ctx.roundRect(-114, -108, 228, 206, 32);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#161b29";
          ctx.beginPath();
          ctx.roundRect(-94, -86, 188, 162, 22);
          ctx.fill();
          ctx.stroke();
        } else if (actorForm === "cat") {
          // Pointy cat ears
          for (const side of [-1, 1]) {
            ctx.fillStyle = palette.outfitMain;
            ctx.beginPath();
            ctx.moveTo(side * 28, -94);
            ctx.lineTo(side * 96, -148);
            ctx.lineTo(side * 98, -42);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#f472b6";
            ctx.beginPath();
            ctx.moveTo(side * 46, -90);
            ctx.lineTo(side * 86, -124);
            ctx.lineTo(side * 86, -58);
            ctx.closePath();
            ctx.fill();
          }
          // Plump cat head
          ctx.fillStyle = palette.outfitMain;
          ctx.beginPath();
          ctx.ellipse(0, 4, 110, 102, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          // Whiskers
          ctx.strokeStyle = ink;
          ctx.lineWidth = 4;
          for (const side of [-1, 1]) {
            for (const wy of [-4, 12, 28]) {
              ctx.beginPath();
              ctx.moveTo(side * 76, wy);
              ctx.lineTo(side * 124, wy + (wy - 12) * 0.25);
              ctx.stroke();
            }
          }
        } else if (actorForm === "frog") {
          // Twin frog eye domes
          ctx.fillStyle = palette.outfitMain;
          for (const side of [-1, 1]) {
            ctx.beginPath();
            ctx.arc(side * 52, -78, 42, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.ellipse(0, 12, 118, 96, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = palette.outfitAccent;
          ctx.beginPath();
          ctx.ellipse(0, 62, 74, 38, 0, 0, Math.PI * 2);
          ctx.fill();
        } else if (actorForm === "duck") {
          // Tuft feathers
          ctx.fillStyle = palette.outfitMain;
          ctx.beginPath();
          ctx.ellipse(-10, -114, 16, 26, -0.3, 0, Math.PI * 2);
          ctx.ellipse(12, -110, 14, 24, 0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.ellipse(0, 6, 108, 104, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (actorForm === "custom_png") {
          // Custom Uploaded PNG Object!
          const url = palette.customObjectUrl;
          if (url) {
            let img = customObjImgsRef.current.get(url);
            if (!img) {
              img = new Image();
              img.src = url;
              customObjImgsRef.current.set(url, img);
            }
            if (img.complete && img.naturalWidth > 0) {
              const aspect = img.naturalWidth / img.naturalHeight;
              const dh = 240;
              const dw = Math.min(260, dh * aspect);
              ctx.drawImage(img, -dw * 0.5, -dh * 0.5, dw, dh);
            }
          } else {
            ctx.fillStyle = palette.outfitMain;
            ctx.beginPath();
            ctx.roundRect(-100, -100, 200, 200, 36);
            ctx.fill();
            ctx.stroke();
          }
        }
      }

      // Blush
      const blushAmt = Math.max((smileL + smileR) * 0.5, isActive && fx === "blush" ? 1 : 0, cheekPuff * 0.65);
      if (blushAmt > 0.2) {
        ctx.fillStyle = `rgba(244, 114, 140, ${Math.min(0.45, blushAmt * 0.42)})`;
        ctx.beginPath();
        ctx.ellipse(-48 + parallaxX, 22 + parallaxY, 18 + cheekPuff * 7, 11 + cheekPuff * 4, 0, 0, Math.PI * 2);
        ctx.ellipse(48 + parallaxX, 22 + parallaxY, 18 + cheekPuff * 7, 11 + cheekPuff * 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Nose
      const sneer = isActive ? (bsVal("noseSneerLeft", ex) + bsVal("noseSneerRight", ex)) * 0.5 : 0;
      ctx.strokeStyle = "#8a5338";
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(parallaxX * 1.15 - 3, -4 + parallaxY - sneer * 6);
      ctx.quadraticCurveTo(parallaxX * 1.15 + 11, 10 + parallaxY - sneer * 6, parallaxX * 1.15 - 2, 16 + parallaxY - sneer * 5);
      ctx.stroke();

      // Eyes (Signature Winged Almond Kalighat Eyes in Folk 2D mode vs Oval Cartoon Eyes)
      const drawEye = (side: -1 | 1, blink: number, wide: number, squint: number) => {
        const ex0 = side * 34 + parallaxX;
        const ey0 = -16 + parallaxY;
        const rx = isFolk ? 24 + wide * 3 : 20 + wide * 3;
        const openH = Math.max(2, ((isFolk ? 17 : 23) + wide * 6 - squint * 7) * (1 - blink * 0.94));

        if (blink > 0.82) {
          ctx.strokeStyle = ink;
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          ctx.moveTo(ex0 - rx, ey0 + 2);
          ctx.quadraticCurveTo(ex0, ey0 - 10 * (smileL + smileR) * 0.5 + 8, ex0 + rx, ey0 + 2);
          ctx.stroke();
          return;
        }

        const drawAlmondPath = () => {
          ctx.beginPath();
          ctx.moveTo(ex0 - side * rx, ey0 + 1);
          ctx.quadraticCurveTo(ex0, ey0 - openH * 1.15, ex0 + side * (rx + 5), ey0 - 3);
          ctx.quadraticCurveTo(ex0, ey0 + openH * 1.05, ex0 - side * rx, ey0 + 1);
          ctx.closePath();
        };

        ctx.save();
        if (isFolk) drawAlmondPath();
        else {
          ctx.beginPath();
          ctx.ellipse(ex0, ey0, rx, openH, 0, 0, Math.PI * 2);
        }
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.clip();

        const px = ex0 + lookX * 9;
        const py = ey0 - lookY * 7;

        const irisR = Math.max(6, 11.5 - wide * 2);
        ctx.fillStyle = palette.iris;
        ctx.beginPath();
        ctx.arc(px, py, irisR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#0b0e17";
        ctx.beginPath();
        ctx.arc(px, py, Math.max(3.5, 6.4 - wide * 2.5), 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.arc(px - 4.2, py - 4.2, 3.4, 0, Math.PI * 2);
        ctx.arc(px + 3.5, py + 3.2, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = ink;
        ctx.lineWidth = isFolk ? 5.2 : 4.8;
        if (isFolk) {
          drawAlmondPath();
          ctx.stroke();
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(ex0 + side * rx, ey0 - 3);
          ctx.lineTo(ex0 + side * (rx + 10), ey0 - 7);
          ctx.stroke();
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(ex0 - side * (rx - 4), ey0 - openH * 0.85);
          ctx.quadraticCurveTo(ex0, ey0 - openH * 1.45, ex0 + side * (rx - 2), ey0 - openH * 0.78);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.ellipse(ex0, ey0, rx, openH, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(ex0, ey0, rx + 2, -Math.PI * 0.85, -Math.PI * 0.15);
          ctx.stroke();
        }
      };

      drawEye(-1, blinkL, wideL, squintL);
      drawEye(1, blinkR, wideR, squintR);

      // Traditional Mustache / Bindi (before mouth & glasses)
      if (isFolk && !isNonHuman) {
        if (palette.modelHint === "female") {
          ctx.fillStyle = "#dc2626";
          ctx.strokeStyle = ink;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(parallaxX, -32 + parallaxY, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        if (palette.mustache) {
          ctx.fillStyle = palette.hair;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 2.5;
          for (const s of [-1, 1]) {
            ctx.beginPath();
            ctx.moveTo(parallaxX, 24 + parallaxY);
            ctx.quadraticCurveTo(s * 24 + parallaxX, 14 + parallaxY, s * (archetype === "rakshas" ? 44 : 38) + parallaxX, archetype === "king" ? 32 + parallaxY : 26 + parallaxY);
            ctx.quadraticCurveTo(s * 24 + parallaxX, 34 + parallaxY, parallaxX, 30 + parallaxY);
            ctx.fill();
            ctx.stroke();
          }
        }
      }

      // Glasses accessory
      if (palette.glasses) {
        ctx.strokeStyle = palette.trimMetal;
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(-34 + parallaxX, -16 + parallaxY, 27, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(34 + parallaxX, -16 + parallaxY, 27, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-7 + parallaxX, -16 + parallaxY);
        ctx.lineTo(7 + parallaxX, -16 + parallaxY);
        ctx.stroke();
      }

      // Eyebrows
      const drawBrow = (side: -1 | 1, outerUp: number, down: number) => {
        const bxInner = side * 14 + parallaxX;
        const bxOuter = side * 56 + parallaxX;
        const byInner = -47 + parallaxY - browInnerUp * 16 + down * 15;
        const byOuter = -46 + parallaxY - outerUp * 20 + down * 7;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 8.5;
        ctx.beginPath();
        ctx.moveTo(bxInner, byInner);
        ctx.quadraticCurveTo((bxInner + bxOuter) * 0.5, Math.min(byInner, byOuter) - 7 - outerUp * 6, bxOuter, byOuter);
        ctx.stroke();
      };

      drawBrow(-1, browOuterUpL, browDownL);
      drawBrow(1, browOuterUpR, browDownR);

      // Phoneme Mouth
      const mx = parallaxX;
      const my = 44 + parallaxY;
      const mouthClose = isActive ? bsVal("mouthClose", 1) : 1;
      const fusedOpen = isActive
        ? mouthClose > 0.5 && livePerf.lipOpen < 0.08
          ? 0
          : Math.max(jawOpen, livePerf.lipOpen * Math.min(1.3, ex))
        : 0;
      const mouthW = 34 * (isActive ? livePerf.lipWidth || 1 : 1) + (smileL + smileR) * 12 - pucker * 14 - funnel * 8;
      const mouthH = Math.max(0, fusedOpen * 48 + funnel * 14 + (fusedOpen > 0.05 && isActive ? livePerf.micLevel * 8 : 0));
      const cornerLY = -smileL * 16 + frownL * 14;
      const cornerRY = -smileR * 16 + frownR * 14;

      if (mouthH < 5) {
        if (pucker > 0.45) {
          ctx.fillStyle = palette.lip;
          ctx.strokeStyle = ink;
          ctx.lineWidth = 4.5;
          ctx.beginPath();
          ctx.ellipse(mx, my, 12, 9, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.strokeStyle = ink;
          ctx.lineWidth = 5.5;
          ctx.beginPath();
          ctx.moveTo(mx - mouthW, my + cornerLY);
          ctx.quadraticCurveTo(mx, my + (smileL + smileR) * 8 - (frownL + frownR) * 10, mx + mouthW, my + cornerRY);
          ctx.stroke();
        }
      } else {
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(mx - mouthW, my + cornerLY * 0.6);
        ctx.quadraticCurveTo(mx, my - 8 - funnel * 8, mx + mouthW, my + cornerRY * 0.6);
        ctx.quadraticCurveTo(mx + mouthW * 0.65, my + mouthH, mx, my + mouthH + 4);
        ctx.quadraticCurveTo(mx - mouthW * 0.65, my + mouthH, mx - mouthW, my + cornerLY * 0.6);
        ctx.closePath();
        ctx.fillStyle = "#3a1019";
        ctx.fill();
        ctx.save();
        ctx.clip();
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.roundRect(mx - mouthW * 0.85, my - 10, mouthW * 1.7, 15, 5);
        ctx.fill();
        ctx.fillStyle = "#f47286";
        ctx.beginPath();
        ctx.ellipse(mx, my + mouthH * 0.82 - tongueOut * 8, mouthW * 0.62, Math.max(10, mouthH * 0.42), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.restore();
      }

      // Rakshas Curved Ivory Fangs / Tusks protruding upward around mouth
      if (archetype === "rakshas" && !isNonHuman) {
        ctx.fillStyle = "#fef9ec";
        ctx.strokeStyle = ink;
        ctx.lineWidth = 3.2;
        for (const s of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(mx + s * (mouthW * 0.68), my + 6);
          ctx.quadraticCurveTo(mx + s * (mouthW * 0.94), my - 10, mx + s * (mouthW * 0.72), my - 22);
          ctx.quadraticCurveTo(mx + s * (mouthW * 0.56), my - 4, mx + s * (mouthW * 0.54), my + 6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Front Hair Swoop / KTB Hairline & S-Curl Sideburns (Human only)
      if (!isNonHuman) {
        ctx.fillStyle = palette.hair;
        ctx.strokeStyle = ink;
        ctx.lineWidth = 5.5;
        if (isKtbChar) {
          if (archetype === "rakshas") {
            // Spiky flame forehead hairline + curly sideburn tendrils
            ctx.beginPath();
            ctx.moveTo(-84, -36);
            ctx.lineTo(-70, -78);
            ctx.lineTo(-44, -64);
            ctx.lineTo(-22, -92);
            ctx.lineTo(0, -68);
            ctx.lineTo(24, -92);
            ctx.lineTo(48, -64);
            ctx.lineTo(74, -78);
            ctx.lineTo(84, -36);
            ctx.quadraticCurveTo(44, -66, 0, -58);
            ctx.quadraticCurveTo(-44, -66, -84, -36);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            for (const s of [-1, 1]) {
              ctx.beginPath();
              ctx.arc(s * 76, 6, 10, 0, Math.PI * 1.4);
              ctx.stroke();
            }
          } else {
            // Clean swept KTB parting + signature curled S-shaped sideburns (King / Rani / Villager)
            ctx.beginPath();
            ctx.moveTo(-84, -32);
            ctx.bezierCurveTo(-86, -98, -32, -108, 0, -106);
            ctx.bezierCurveTo(32, -108, 86, -98, 84, -32);
            ctx.quadraticCurveTo(38, -68, 0, -62);
            ctx.quadraticCurveTo(-38, -68, -84, -32);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
            for (const s of [-1, 1]) {
              ctx.beginPath();
              ctx.arc(s * 74, 2, 11, s < 0 ? 0.2 : Math.PI * 0.8, s < 0 ? Math.PI * 1.5 : Math.PI * 2.1);
              ctx.stroke();
            }
          }
        } else {
          ctx.beginPath();
          ctx.moveTo(-88, -26);
          ctx.bezierCurveTo(-96, -104, -36, -124, 12 + hairLag * 0.45, -118);
          ctx.bezierCurveTo(64 + hairLag * 0.6, -114, 96, -78, 86, -24);
          ctx.quadraticCurveTo(54 + parallaxX * 0.4, -74, 18 + parallaxX * 0.4 + hairLag * 0.3, -58);
          ctx.quadraticCurveTo(-18 + parallaxX * 0.4, -84, -48 + parallaxX * 0.4, -56);
          ctx.quadraticCurveTo(-72, -68, -88, -26);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }

        // Mythic Warrior Crown Band
        if (palette.warriorArmor) {
          ctx.fillStyle = palette.trimMetal;
          ctx.beginPath();
          ctx.roundRect(-84, -78, 168, 16, 6);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, -116);
          ctx.lineTo(18, -72);
          ctx.lineTo(-18, -72);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
      }

      // Anger mark
      if (isActive && (browDownL + browDownR) * 0.5 > 0.62) {
        ctx.save();
        ctx.translate(58 + parallaxX * 0.4, -66 + parallaxY * 0.4);
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 4;
        for (let i = 0; i < 4; i++) {
          ctx.rotate(Math.PI / 2);
          ctx.beginPath();
          ctx.moveTo(4, 4);
          ctx.quadraticCurveTo(4, 12, 13, 12);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.restore(); // end head
      ctx.restore(); // end puppet
    };

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      const parent = canvas.parentElement;
      const w = Math.max(120, parent ? parent.clientWidth : 640);
      const h = Math.max(120, parent ? parent.clientHeight : 480);
      const baseScale = Math.max(0.2, Math.min(w / 560, h / 600));

      const ex = useMocapLab.getState().exaggeration;
      const {
        hotkeyFx: fx,
        directorCast: cast,
        activeSlotId: activeId,
        stageSet: curSet,
        stageProps: curProps,
        stageAnimals: curAnimals,
        bodyFraming: framing,
      } = propsRef.current;

      // Update spring physics once per frame for active actor
      const k = 1 - Math.exp(-16 * dt);
      spring.headX += (livePerf.headX * 52 + livePerf.headYaw * 26 - spring.headX) * k;
      spring.headY += (-livePerf.headY * 36 + livePerf.headPitch * 28 - spring.headY) * k;
      spring.headRot += (-livePerf.headRoll * 0.85 - spring.headRot) * k;

      const hairTarget = -spring.headRot * 28 - livePerf.headYaw * 16;
      const hairForce = (hairTarget - spring.hairLagX) * 95 - spring.hairVelX * 11;
      spring.hairVelX += hairForce * dt;
      spring.hairLagX += spring.hairVelX * dt;

      const wideAvg = (bsVal("eyeWideLeft", ex) + bsVal("eyeWideRight", ex)) * 0.5;
      const targetSquash = 1 + wideAvg * 0.07 - bsVal("jawOpen", ex) * 0.02;
      spring.squash += (targetSquash - spring.squash) * (1 - Math.exp(-12 * dt));

      spring.lHandX += (-108 + livePerf.lHandX * 92 - spring.lHandX) * k;
      spring.lHandY += (74 - livePerf.lHandY * 118 - spring.lHandY) * k;
      spring.rHandX += (108 + livePerf.rHandX * 92 - spring.rHandX) * k;
      spring.rHandY += (74 - livePerf.rHandY * 118 - spring.rHandY) * k;

      // 1. Background Set, Painted Folk Scenery, Green Screen Full/Board, or Uploaded Image/Video
      draw2DBackground(
        ctx,
        w,
        h,
        baseScale,
        curSet,
        artStyleRef.current,
        bgImgRef.current,
        bgVideoRef.current,
        greenModeRef.current,
        screenImgRef.current,
        screenVideoRef.current,
        bgCacheCanvas,
        bgCacheKeyRef,
        currentDpr,
      );

      // Advance timeline if Live 2D is active & playing (throttled ~10Hz UI sync so React stays lag-free)
      const stDir = useStudioDirector.getState();
      const tlActive = stDir.timelinePlaying || stDir.timelineFollowsPlayhead;
      if (liveDirectorTimeline.playing) {
        liveDirectorTimeline.time += dt;
        const dur = Math.max(2, liveDirectorTimeline.duration);
        if (liveDirectorTimeline.time >= dur) {
          if (liveDirectorTimeline.loop) {
            liveDirectorTimeline.time = 0;
          } else {
            liveDirectorTimeline.time = dur;
            liveDirectorTimeline.playing = false;
            stDir.setTimelinePlaying(false);
          }
        }
        if (now - lastTimelineUiSync >= 100) {
          lastTimelineUiSync = now;
          useStudioDirector.setState({ timelineTime: liveDirectorTimeline.time });
        }
      }

      // 2. Background Props
      const propCounts: Record<string, number> = { left: 0, center: 0, right: 0 };
      for (const p of curProps) {
        const idx = propCounts[p.slot] ?? 0;
        propCounts[p.slot] = idx + 1;
        draw2DProp(ctx, p, idx, w, h, baseScale * 0.85, livePerf.time);
      }

      // 3. Animated 2D Animals
      const animalCounts: Record<string, number> = { left: 0, right: 0 };
      for (const a of curAnimals) {
        const idx = animalCounts[a.slot] ?? 0;
        animalCounts[a.slot] = idx + 1;
        draw2DAnimal(ctx, a, idx, w, h, baseScale * 0.9, livePerf.time);
      }

      // 4. Characters (either multi-actor Director cast OR single showcase puppet)
      const isFull = framing === "full";
      if (cast && cast.length > 0) {
        const multiScale = cast.length > 1 ? (isFull ? 0.64 : 0.78) : isFull ? 0.74 : 0.96;
        const pScale = baseScale * multiScale;
        const cy = isFull ? h * 0.52 : h * 0.65;

        // Draw non-active actors behind active actor so active speaker pops cleanly in front
        const sorted = [...cast].sort((a, b) => (a.slotId === activeId ? 1 : b.slotId === activeId ? -1 : 0));
        for (const actor of sorted) {
          const isActive = actor.slotId === activeId;
          let rt = liveStageMove.positions.get(actor.slotId);
          if (!rt) {
            rt = { x: actor.x, z: actor.z, facing: actor.facing, isWalking: false };
            liveStageMove.positions.set(actor.slotId, rt);
          }
          if (isActive && (liveStageMove.moveX !== 0 || liveStageMove.moveZ !== 0)) {
            rt.x = Math.max(-2.1, Math.min(2.1, rt.x + liveStageMove.moveX * dt * 1.45));
            rt.z = Math.max(-0.9, Math.min(0.8, rt.z + liveStageMove.moveZ * dt * 1.1));
            rt.isWalking = true;
          } else if (isActive) {
            rt.isWalking = false;
          }

          const clipAction = resolveClipActionAtTime(
            actor.slotId,
            liveDirectorTimeline.time,
            stDir.actionClips,
            actor.action,
            tlActive,
          );
          const effectiveAction: ActionPreset = isActive && rt.isWalking ? "walk" : clipAction;
          const cx = w * 0.5 + rt.x * (w * 0.24);
          const depthScale = 1 + rt.z * 0.14;
          drawPuppet(cx, cy + rt.z * 18, pScale * depthScale, actor.palette, isActive, effectiveAction, ex, fx, isFull, tlActive ? liveDirectorTimeline.time : livePerf.time);
        }
      } else {
        drawPuppet(w * 0.5, h * 0.65, baseScale, DEFAULT_PALETTE, true, "live", ex, fx, false, livePerf.time);
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
      onCanvasReady?.(null);
    };
  }, [onCanvasReady]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#181a24]">
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
