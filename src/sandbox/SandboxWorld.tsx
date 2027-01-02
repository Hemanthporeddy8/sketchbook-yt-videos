import { useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from "react";
import * as THREE from "three";
import { useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { Stars } from "@react-three/drei";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { mulberry32 } from "../lib/util";
import { SkyDome, worldById, type WorldKind } from "../three/Worlds";
import type { EnvSettings, TimeOfDay } from "./sandboxStore";

export const isSoftwareWebGL = (() => {
  if (typeof document === "undefined") return false;
  try {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
})();

/** Installs RoomEnvironment PMREM IBL and ACES Filmic color pipeline once on the WebGL scene. */
export function SandboxLightingPipeline() {
  const { gl, scene } = useThree();

  useEffect(() => {
    gl.outputColorSpace = THREE.SRGBColorSpace;
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.08;
    const pmrem = new THREE.PMREMGenerator(gl);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    if ("environmentIntensity" in scene) {
      (scene as THREE.Scene & { environmentIntensity: number }).environmentIntensity = 0.55;
    }
    pmrem.dispose();
    return () => {
      if (scene.environment === envTex) scene.environment = null;
      envTex.dispose();
    };
  }, [gl, scene]);

  return null;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Sandbox terrain height: completely flat (y = 0) across the central 28m buildable stage
 * so buildings, roads, actors, vehicles, and blocks sit flush on the ground with zero clipping,
 * then blends organically into surrounding rolling hills, dunes, mountains, or coastline.
 */
export function sandboxHeight(kind: WorldKind, x: number, z: number): number {
  const d = Math.hypot(x, z);
  const blend = smooth(26, 58, d);
  switch (kind) {
    case "meadow":
      return blend * (Math.sin(x * 0.04) * 2.2 + Math.cos(z * 0.05) * 1.8 + Math.sin((x + z) * 0.018) * 3.8);
    case "forest":
      return blend * (Math.sin(x * 0.065) * 1.8 + Math.cos(z * 0.075) * 1.6 + Math.sin(x * 0.16 + z * 0.12) * 0.7);
    case "desert":
      return blend * (Math.sin(x * 0.032 + Math.sin(z * 0.025) * 2) * 4.5 + Math.cos(z * 0.04) * 1.4);
    case "snow":
      return smooth(30, 95, d) * (Math.abs(Math.sin(x * 0.032) + Math.cos(z * 0.036)) * 18 + 2.5 * Math.sin(z * 0.1));
    case "island":
      return -smooth(34, 72, d) * 3.8 + blend * (0.35 * Math.sin(x * 0.16) * Math.cos(z * 0.14));
    case "space":
      return blend * (Math.sin(x * 0.09) * 0.8 + Math.cos(z * 0.11) * 0.6 + Math.sin(x * 0.35 + z * 0.25) * 0.25);
    case "village":
      return blend * (Math.sin(x * 0.05) * 1.4 + Math.cos(z * 0.045) * 1.2);
    case "city":
    default:
      return 0;
  }
}

interface TimePreset {
  skyTop: string;
  skyBottom: string;
  fog: string;
  sunColor: string;
  sunElev: number;
  sunIntensity: number;
  ambient: number;
  rimColor: string;
  rimIntensity: number;
  stars?: boolean;
}

const TIME_PRESETS: Record<TimeOfDay, TimePreset> = {
  dawn: {
    skyTop: "#3b4e8f",
    skyBottom: "#f5b895",
    fog: "#e8bba4",
    sunColor: "#ffcaa6",
    sunElev: 18,
    sunIntensity: 1.25,
    ambient: 0.52,
    rimColor: "#93c5fd",
    rimIntensity: 0.55,
  },
  day: {
    skyTop: "#3b82d6",
    skyBottom: "#cde7ff",
    fog: "#cce6fc",
    sunColor: "#fff6dc",
    sunElev: 52,
    sunIntensity: 1.75,
    ambient: 0.6,
    rimColor: "#bae6fd",
    rimIntensity: 0.45,
  },
  golden: {
    skyTop: "#2b5998",
    skyBottom: "#ffd399",
    fog: "#f5cfa1",
    sunColor: "#ffc478",
    sunElev: 22,
    sunIntensity: 1.85,
    ambient: 0.5,
    rimColor: "#fde68a",
    rimIntensity: 0.6,
  },
  sunset: {
    skyTop: "#2f2259",
    skyBottom: "#ff8c66",
    fog: "#d88a7d",
    sunColor: "#ff9b5e",
    sunElev: 12,
    sunIntensity: 1.45,
    ambient: 0.42,
    rimColor: "#f472b6",
    rimIntensity: 0.65,
  },
  night: {
    skyTop: "#040714",
    skyBottom: "#131b3a",
    fog: "#0d132b",
    sunColor: "#9db8ff",
    sunElev: 38,
    sunIntensity: 0.72,
    ambient: 0.32,
    rimColor: "#38bdf8",
    rimIntensity: 0.5,
    stars: true,
  },
};

function makeGroundTexture(kind: WorldKind, maxAniso: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 256, 256);

  const rnd = mulberry32(kind.charCodeAt(0) * 131 + kind.length * 17);
  if (kind === "city") {
    ctx.fillStyle = "rgba(0,0,0,0.06)";
    for (let i = 0; i < 600; i++) {
      ctx.fillRect(rnd() * 256, rnd() * 256, 2, 2);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.05)";
    ctx.lineWidth = 1;
    for (let p = 0; p < 256; p += 32) {
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 256);
      ctx.moveTo(0, p);
      ctx.lineTo(256, p);
      ctx.stroke();
    }
  } else {
    // Organic speckled grass / dune / snow grain
    for (let i = 0; i < 1600; i++) {
      const dark = rnd() > 0.48;
      ctx.fillStyle = dark ? "rgba(0,0,0,0.065)" : "rgba(255,255,255,0.075)";
      const sz = 1 + rnd() * 2.5;
      ctx.fillRect(rnd() * 256, rnd() * 256, sz, sz);
    }
    if (kind === "desert") {
      ctx.strokeStyle = "rgba(180,120,40,0.07)";
      ctx.lineWidth = 2;
      for (let y = 0; y < 256; y += 16) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(85, y + 4, 170, y - 4, 256, y);
        ctx.stroke();
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(90, 90);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, maxAniso);
  return tex;
}

const G = {
  cyl: new THREE.CylinderGeometry(1, 1, 1, 8),
  sph: new THREE.SphereGeometry(1, 12, 10),
  cone: new THREE.ConeGeometry(1, 1, 8),
  pyr: new THREE.ConeGeometry(1, 1, 4),
  box: new THREE.BoxGeometry(1, 1, 1),
  rock: new THREE.DodecahedronGeometry(1, 0),
  oct: new THREE.OctahedronGeometry(1, 0),
};

type Item = { x: number; y: number; z: number; sx?: number; sy?: number; sz?: number; rx?: number; ry?: number; rz?: number; c?: string };

function Inst({ geo, mat, items, cast = true }: { geo: THREE.BufferGeometry; mat: THREE.Material; items: Item[]; cast?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const d = new THREE.Object3D();
    const col = new THREE.Color();
    items.forEach((it, i) => {
      d.position.set(it.x, it.y, it.z);
      d.rotation.set(it.rx ?? 0, it.ry ?? 0, it.rz ?? 0);
      d.scale.set(it.sx ?? 1, it.sy ?? 1, it.sz ?? 1);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      m.setColorAt(i, col.set(it.c ?? "#ffffff"));
    });
    m.count = items.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[geo, mat, Math.max(1, items.length)]} castShadow={cast} receiveShadow />;
}

const std = (c = "#ffffff", r = 0.88, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m });

function polar(r: () => number, rmin: number, rmax: number): [number, number] {
  const a = r() * Math.PI * 2;
  const d = rmin + Math.sqrt(r()) * (rmax - rmin);
  return [Math.cos(a) * d, Math.sin(a) * d];
}

const pick = <T,>(r: () => number, arr: T[]) => arr[Math.floor(r() * arr.length)];

function MeadowBackdrop() {
  const { trunks, canopies, flowers, rocks, clouds } = useMemo(() => {
    const r = mulberry32(11);
    const trunks: Item[] = [];
    const canopies: Item[] = [];
    for (let i = 0; i < 110; i++) {
      const [x, z] = polar(r, 31, 180);
      const s = 0.85 + r() * 0.8;
      const y = sandboxHeight("meadow", x, z);
      trunks.push({ x, y: y + 1.5 * s, z, sx: 0.35 * s, sy: 3 * s, sz: 0.35 * s, c: "#6f4421" });
      canopies.push({ x, y: y + 3.8 * s, z, sx: 2.2 * s, sy: 2.4 * s, sz: 2.2 * s, c: pick(r, ["#3f9d3a", "#56b948", "#2f8a3b", "#7bc85a"]) });
    }
    const flowers: Item[] = [];
    for (let i = 0; i < 340; i++) {
      const [x, z] = polar(r, 27, 105);
      flowers.push({ x, y: sandboxHeight("meadow", x, z) + 0.1, z, sx: 0.14, sy: 0.14, sz: 0.14, c: pick(r, ["#fde047", "#f472b6", "#ffffff", "#a78bfa", "#fb923c"]) });
    }
    const rocks: Item[] = [];
    for (let i = 0; i < 45; i++) {
      const [x, z] = polar(r, 30, 140);
      const s = 0.6 + r() * 1.6;
      rocks.push({ x, y: sandboxHeight("meadow", x, z) + s * 0.25, z, sx: s, sy: s * 0.6, sz: s, ry: r() * 3, c: "#9ca3af" });
    }
    const clouds: Item[] = [];
    for (let i = 0; i < 28; i++) {
      clouds.push({ x: (r() - 0.5) * 420, y: 48 + r() * 14, z: (r() - 0.5) * 420, sx: 9 + r() * 8, sy: 2.8, sz: 6 + r() * 4 });
    }
    return { trunks, canopies, flowers, rocks, clouds };
  }, []);
  const m = useMemo(() => ({
    bark: std("#ffffff", 0.92),
    leaf: std("#ffffff", 0.8),
    fl: std("#ffffff", 0.6),
    rk: std("#ffffff", 0.95),
    cl: new THREE.MeshStandardMaterial({ color: "#ffffff", emissive: "#ffffff", emissiveIntensity: 0.35, roughness: 0.9 }),
  }), []);
  return (
    <>
      <Inst geo={G.cyl} mat={m.bark} items={trunks} />
      <Inst geo={G.sph} mat={m.leaf} items={canopies} />
      <Inst geo={G.sph} mat={m.fl} items={flowers} />
      <Inst geo={G.rock} mat={m.rk} items={rocks} />
      <Inst geo={G.sph} mat={m.cl} items={clouds} cast={false} />
    </>
  );
}

function ForestBackdrop() {
  const { trunks, cones, mushrooms, logs } = useMemo(() => {
    const r = mulberry32(23);
    const trunks: Item[] = [];
    const cones: Item[] = [];
    for (let i = 0; i < 220; i++) {
      const [x, z] = polar(r, 29, 155);
      const s = 0.85 + r() * 1.25;
      const y = sandboxHeight("forest", x, z);
      trunks.push({ x, y: y + 1 * s, z, sx: 0.3 * s, sy: 2 * s, sz: 0.3 * s, c: "#4b2e16" });
      cones.push({ x, y: y + 3.4 * s, z, sx: 1.9 * s, sy: 4.5 * s, sz: 1.9 * s, c: pick(r, ["#1f5e33", "#24703c", "#1a4d2b", "#2d6b3f"]) });
    }
    const mushrooms: Item[] = [];
    for (let i = 0; i < 120; i++) {
      const [x, z] = polar(r, 27, 75);
      mushrooms.push({ x, y: sandboxHeight("forest", x, z) + 0.16, z, sx: 0.28, sy: 0.18, sz: 0.28, c: pick(r, ["#ef4444", "#f5f5f4", "#fb923c"]) });
    }
    const logs: Item[] = [];
    for (let i = 0; i < 20; i++) {
      const [x, z] = polar(r, 29, 85);
      logs.push({ x, y: sandboxHeight("forest", x, z) + 0.3, z, sx: 2.3, sy: 0.6, sz: 0.6, ry: r() * 3, c: "#6b4423" });
    }
    return { trunks, cones, mushrooms, logs };
  }, []);
  const white = useMemo(() => std("#ffffff", 0.88), []);
  return (
    <>
      <Inst geo={G.cyl} mat={white} items={trunks} />
      <Inst geo={G.cone} mat={white} items={cones} />
      <Inst geo={G.sph} mat={white} items={mushrooms} />
      <Inst geo={G.cyl} mat={white} items={logs} />
    </>
  );
}

function DesertBackdrop() {
  const { cacti, arms, rocks, pyramids } = useMemo(() => {
    const r = mulberry32(37);
    const cacti: Item[] = [];
    const arms: Item[] = [];
    for (let i = 0; i < 75; i++) {
      const [x, z] = polar(r, 29, 155);
      const s = 0.8 + r() * 0.9;
      const y = sandboxHeight("desert", x, z);
      cacti.push({ x, y: y + 1.25 * s, z, sx: 0.3 * s, sy: 2.5 * s, sz: 0.3 * s, c: "#3d7a3a" });
      if (r() < 0.6) arms.push({ x: x + 0.3 * s, y: y + 1.3 * s, z, sx: 0.18 * s, sy: 0.7 * s, sz: 0.18 * s, rz: Math.PI / 2, c: "#3d7a3a" });
    }
    const rocks: Item[] = [];
    for (let i = 0; i < 55; i++) {
      const [x, z] = polar(r, 29, 145);
      const s = 0.7 + r() * 2.4;
      rocks.push({ x, y: sandboxHeight("desert", x, z) + s * 0.2, z, sx: s, sy: s * 0.7, sz: s, ry: r() * 3, c: "#b98a52" });
    }
    const pyramids: Item[] = [
      { x: -125, y: 20, z: -180, sx: 50, sy: 48, sz: 50, ry: Math.PI / 4, c: "#d4a35a" },
      { x: -45, y: 12, z: -220, sx: 32, sy: 30, sz: 32, ry: 0.2, c: "#c9974c" },
      { x: 165, y: 15, z: -140, sx: 38, sy: 36, sz: 38, ry: 0.9, c: "#dcae66" },
    ];
    return { cacti, arms, rocks, pyramids };
  }, []);
  const white = useMemo(() => std("#ffffff", 0.9), []);
  return (
    <>
      <Inst geo={G.cyl} mat={white} items={cacti} />
      <Inst geo={G.cyl} mat={white} items={arms} />
      <Inst geo={G.rock} mat={white} items={rocks} />
      <Inst geo={G.pyr} mat={white} items={pyramids} />
    </>
  );
}

function SnowBackdrop() {
  const { pines, caps, peaks, crystals } = useMemo(() => {
    const r = mulberry32(51);
    const pines: Item[] = [];
    const caps: Item[] = [];
    for (let i = 0; i < 120; i++) {
      const [x, z] = polar(r, 29, 140);
      const s = 0.8 + r() * 0.9;
      const y = sandboxHeight("snow", x, z);
      pines.push({ x, y: y + 1 * s, z, sx: 0.28 * s, sy: 2 * s, sz: 0.28 * s, c: "#4a3525" });
      pines.push({ x, y: y + 3.2 * s, z, sx: 1.7 * s, sy: 4 * s, sz: 1.7 * s, c: "#1e4d3a" });
      caps.push({ x, y: y + 5.1 * s, z, sx: 0.9 * s, sy: 1.1 * s, sz: 0.9 * s, c: "#ffffff" });
    }
    const peaks: Item[] = [];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      peaks.push({ x: Math.cos(a) * 215, y: 34, z: Math.sin(a) * 215, sx: 48, sy: 72 + r() * 44, sz: 48, ry: r(), c: "#dbe7f2" });
    }
    const crystals: Item[] = [];
    for (let i = 0; i < 32; i++) {
      const [x, z] = polar(r, 29, 105);
      const s = 0.6 + r() * 1.2;
      crystals.push({ x, y: sandboxHeight("snow", x, z) + s * 0.8, z, sx: s * 0.6, sy: s * 1.6, sz: s * 0.6, ry: r() * 3, c: "#9bdcff" });
    }
    return { pines, caps, peaks, crystals };
  }, []);
  const white = useMemo(() => std("#ffffff", 0.85), []);
  const crystalMat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.12, metalness: 0.15, emissive: "#60a5fa", emissiveIntensity: 0.2 }), []);
  return (
    <>
      <Inst geo={G.cone} mat={white} items={pines} />
      <Inst geo={G.sph} mat={white} items={caps} />
      <Inst geo={G.pyr} mat={white} items={peaks} />
      <Inst geo={G.oct} mat={crystalMat} items={crystals} />
    </>
  );
}

function IslandBackdrop() {
  const { trunks, leaves, rocks } = useMemo(() => {
    const r = mulberry32(67);
    const trunks: Item[] = [];
    const leaves: Item[] = [];
    for (let i = 0; i < 36; i++) {
      const [x, z] = polar(r, 25, 42);
      const y = sandboxHeight("island", x, z);
      if (y < -0.25) continue;
      const s = 0.8 + r() * 0.5;
      trunks.push({ x, y: y + 2.5 * s, z, sx: 0.28 * s, sy: 5 * s, sz: 0.28 * s, rz: (r() - 0.5) * 0.3, c: "#8a5a2b" });
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + r();
        leaves.push({ x: x + Math.cos(a) * 1.2 * s, y: y + 5.2 * s, z: z + Math.sin(a) * 1.2 * s, sx: 2.2 * s, sy: 0.25, sz: 0.7 * s, ry: -a, rz: -0.35, c: pick(r, ["#22c55e", "#16a34a", "#4ade80"]) });
      }
    }
    const rocks: Item[] = [];
    for (let i = 0; i < 28; i++) {
      const [x, z] = polar(r, 28, 52);
      const s = 0.5 + r() * 1.3;
      rocks.push({ x, y: sandboxHeight("island", x, z) + s * 0.2, z, sx: s, sy: s * 0.6, sz: s, ry: r() * 3, c: "#a8a29e" });
    }
    return { trunks, leaves, rocks };
  }, []);
  const white = useMemo(() => std("#ffffff", 0.85), []);
  const waterRef = useRef<THREE.Mesh>(null);
  useFrame(({ clock }) => {
    if (waterRef.current) {
      waterRef.current.position.y = -0.65 + Math.sin(clock.elapsedTime * 1.1) * 0.08;
    }
  });
  return (
    <>
      <mesh ref={waterRef} rotation-x={-Math.PI / 2} position={[0, -0.65, 0]} receiveShadow>
        <planeGeometry args={[1400, 1400]} />
        <meshStandardMaterial color="#1ea7e0" roughness={0.14} metalness={0.25} transparent opacity={0.88} />
      </mesh>
      <Inst geo={G.cyl} mat={white} items={trunks} />
      <Inst geo={G.box} mat={white} items={leaves} />
      <Inst geo={G.rock} mat={white} items={rocks} />
    </>
  );
}

function CityBackdrop() {
  const { blocks, signs, lamps, lampGlow } = useMemo(() => {
    const r = mulberry32(81);
    const blocks: Item[] = [];
    for (let gx = -12; gx <= 12; gx++) {
      for (let gz = -12; gz <= 12; gz++) {
        const x = gx * 16 + (r() - 0.5) * 2;
        const z = gz * 16 + (r() - 0.5) * 2;
        if (Math.abs(x) < 32 && Math.abs(z) < 32) continue;
        if (r() < 0.22) continue;
        const h = 8 + Math.pow(r(), 2) * 58;
        const w = 5 + r() * 6;
        blocks.push({ x, y: h / 2, z, sx: w, sy: h, sz: 5 + r() * 6, c: pick(r, ["#1e293b", "#273449", "#312e81", "#1f2a44", "#3b0764", "#0f172a"]) });
      }
    }
    const signs: Item[] = [];
    for (let i = 0; i < 48; i++) {
      const [x, z] = polar(r, 34, 130);
      signs.push({ x, y: 5 + r() * 18, z, sx: 2 + r() * 2.5, sy: 0.5, sz: 0.15, c: pick(r, ["#f472b6", "#22d3ee", "#a3e635", "#facc15", "#c084fc"]) });
    }
    const lamps: Item[] = [];
    const lampGlow: Item[] = [];
    for (let i = 0; i < 36; i++) {
      const [x, z] = polar(r, 27, 90);
      lamps.push({ x, y: 2.5, z, sx: 0.12, sy: 5, sz: 0.12, c: "#1f2937" });
      lampGlow.push({ x, y: 5.1, z, sx: 0.35, sy: 0.35, sz: 0.35, c: "#fde68a" });
    }
    return { blocks, signs, lamps, lampGlow };
  }, []);
  const bldg = useMemo(() => std("#ffffff", 0.55, 0.25), []);
  const neon = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff" }), []);
  const lamp = useMemo(() => std("#ffffff", 0.5), []);
  const glow = useMemo(() => new THREE.MeshBasicMaterial({ color: "#ffffff" }), []);
  return (
    <>
      <Inst geo={G.box} mat={bldg} items={blocks} />
      <Inst geo={G.box} mat={neon} items={signs} cast={false} />
      <Inst geo={G.cyl} mat={lamp} items={lamps} />
      <Inst geo={G.sph} mat={glow} items={lampGlow} cast={false} />
    </>
  );
}

function SpaceBackdrop() {
  const { rocks } = useMemo(() => {
    const r = mulberry32(99);
    const rocks: Item[] = [];
    for (let i = 0; i < 95; i++) {
      const a = r() * Math.PI * 2;
      const d = 32 + r() * 140;
      const s = 0.6 + r() * 3;
      rocks.push({ x: Math.cos(a) * d, y: 3 + r() * 28, z: Math.sin(a) * d, sx: s, sy: s * 0.8, sz: s, rx: r() * 3, ry: r() * 3, c: pick(r, ["#6b7280", "#4b5563", "#9ca3af", "#78716c"]) });
    }
    return { rocks };
  }, []);
  const white = useMemo(() => std("#ffffff", 0.9), []);
  const planetA = useMemo(() => std("#f97316", 0.7), []);
  const planetB = useMemo(() => std("#38bdf8", 0.6), []);
  const ring = useMemo(() => std("#fcd34d", 0.5), []);
  return (
    <>
      <Inst geo={G.rock} mat={white} items={rocks} />
      <mesh position={[-160, 62, -210]} material={planetA} castShadow>
        <sphereGeometry args={[42, 40, 30]} />
      </mesh>
      <mesh position={[-160, 62, -210]} rotation={[1.2, 0.2, 0]} material={ring}>
        <torusGeometry args={[64, 5, 8, 80]} />
      </mesh>
      <mesh position={[220, -25, -160]} material={planetB}>
        <sphereGeometry args={[28, 32, 24]} />
      </mesh>
    </>
  );
}

function VillageBackdrop() {
  const { walls, roofs, doors, trees, canopy } = useMemo(() => {
    const r = mulberry32(123);
    const walls: Item[] = [];
    const roofs: Item[] = [];
    const doors: Item[] = [];
    const trees: Item[] = [];
    const canopy: Item[] = [];
    for (let i = 0; i < 28; i++) {
      const [x, z] = polar(r, 32, 88);
      const y = sandboxHeight("village", x, z);
      const rot = Math.floor(r() * 4) * (Math.PI / 2);
      const wallC = pick(r, ["#fef3c7", "#fde68a", "#fecaca", "#bbf7d0", "#bfdbfe", "#fbcfe8"]);
      walls.push({ x, y: y + 1.2, z, sx: 3, sy: 2.4, sz: 3, ry: rot, c: wallC });
      roofs.push({ x, y: y + 3.1, z, sx: 3.6, sy: 1.8, sz: 3.6, ry: rot + Math.PI / 4, c: pick(r, ["#7c2d12", "#991b1b", "#1e3a8a", "#4b5563"]) });
      const fx = Math.sin(rot) * 1.52;
      const fz = Math.cos(rot) * 1.52;
      doors.push({ x: x + fx, y: y + 0.7, z: z + fz, sx: 0.8, sy: 1.4, sz: 0.12, ry: rot, c: "#451a03" });
    }
    for (let i = 0; i < 50; i++) {
      const [x, z] = polar(r, 29, 98);
      const y = sandboxHeight("village", x, z);
      trees.push({ x, y: y + 1.2, z, sx: 0.3, sy: 2.4, sz: 0.3, c: "#6b4423" });
      canopy.push({ x, y: y + 3.2, z, sx: 2, sy: 2.2, sz: 2, c: pick(r, ["#4d7c0f", "#65a30d", "#3f6212"]) });
    }
    return { walls, roofs, doors, trees, canopy };
  }, []);
  const white = useMemo(() => std("#ffffff", 0.85), []);
  return (
    <>
      <Inst geo={G.box} mat={white} items={walls} />
      <Inst geo={G.pyr} mat={white} items={roofs} />
      <Inst geo={G.box} mat={white} items={doors} cast={false} />
      <Inst geo={G.cyl} mat={white} items={trees} />
      <Inst geo={G.sph} mat={white} items={canopy} />
    </>
  );
}

const BACKDROPS: Record<WorldKind, () => ReactNode> = {
  meadow: MeadowBackdrop,
  forest: ForestBackdrop,
  desert: DesertBackdrop,
  snow: SnowBackdrop,
  island: IslandBackdrop,
  city: CityBackdrop,
  space: SpaceBackdrop,
  village: VillageBackdrop,
};

export interface SandboxWorldProps {
  worldId: string;
  env: EnvSettings;
  showBuildGrid: boolean;
  onGroundMove: (point: THREE.Vector3) => void;
  onGroundOut: () => void;
  onGroundDown: (e: ThreeEvent<PointerEvent>) => void;
}

export function SandboxWorldStage({
  worldId,
  env,
  showBuildGrid,
  onGroundMove,
  onGroundOut,
  onGroundDown,
}: SandboxWorldProps) {
  const { gl } = useThree();
  const world = worldById(worldId);
  const Backdrop = BACKDROPS[world.kind];
  const tp = TIME_PRESETS[env.timeOfDay];

  // Blend biome character with Time of Day
  const isBiomeNight = world.kind === "city" || world.kind === "space";
  const skyTop = isBiomeNight ? world.skyTop : tp.skyTop;
  const skyBottom = isBiomeNight ? world.skyBottom : tp.skyBottom;
  const fogColor = isBiomeNight ? world.fog : tp.fog;
  const sunColor = isBiomeNight ? world.sunColor : tp.sunColor;
  const sunInt = isBiomeNight ? world.sun : tp.sunIntensity;
  const ambInt = isBiomeNight ? world.ambient : tp.ambient;
  const showStars = Boolean(world.stars || tp.stars);

  const yawRad = (env.sunYaw * Math.PI) / 180;
  const elevRad = (tp.sunElev * Math.PI) / 180;
  const sunDir = useMemo(() => {
    const r = 110;
    const y = Math.sin(elevRad) * r;
    const h = Math.cos(elevRad) * r;
    return [Math.cos(yawRad) * h, y, Math.sin(yawRad) * h] as [number, number, number];
  }, [yawRad, elevRad]);

  const sunDiskPos = useMemo(
    () => new THREE.Vector3(...sunDir).normalize().multiplyScalar(340),
    [sunDir],
  );

  const fogNear = Math.max(18, world.fogNear * (1.4 - env.fogDensity));
  const fogFar = Math.max(85, world.fogFar * (1.35 - env.fogDensity * 0.7));

  const terrainGeo = useMemo(() => {
    const g = new THREE.PlaneGeometry(760, 760, 140, 140);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const cg = new THREE.Color(world.ground);
    const ca = new THREE.Color(world.groundAlt);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = sandboxHeight(world.kind, x, z);
      pos.setY(i, h);
      const d = Math.hypot(x, z);
      const centerTint = smooth(18, 42, d);
      const t = Math.min(1, Math.max(0, 0.65 - centerTint * 0.15 + h * 0.09));
      const c = new THREE.Color().copy(ca).lerp(cg, t);
      if (world.kind === "island" && h < 0.2 && d > 28) c.set("#f2d28a");
      if (world.kind === "snow") {
        if (h > 5) c.set("#ffffff");
        else if (h > 1.8) c.set("#94a3b8");
      }
      if (world.kind === "city") {
        const blockCheck = (Math.floor(x / 8) + Math.floor(z / 8)) % 2 === 0;
        c.set(blockCheck ? world.ground : world.groundAlt);
      }
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [world.kind, world.ground, world.groundAlt]);

  useEffect(() => () => terrainGeo.dispose(), [terrainGeo]);

  const groundTex = useMemo(() => makeGroundTexture(world.kind, gl.capabilities.getMaxAnisotropy()), [world.kind, gl]);
  useEffect(() => () => groundTex.dispose(), [groundTex]);

  // Subtle architectural grid texture only displayed inside the central buildable zone when editing
  const buildGridTex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.clearRect(0, 0, 128, 128);
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 2;
    ctx.strokeRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(56, 56);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
    return t;
  }, [gl]);
  useEffect(() => () => buildGridTex.dispose(), [buildGridTex]);

  return (
    <>
      <color attach="background" args={[skyBottom]} />
      <SkyDome top={skyTop} bottom={skyBottom} />
      <fog attach="fog" args={[fogColor, fogNear, fogFar]} />

      <ambientLight intensity={ambInt * 0.45} />
      <hemisphereLight args={[skyTop, world.groundAlt, ambInt * 0.85]} />
      <directionalLight
        position={sunDir}
        intensity={sunInt}
        color={sunColor}
        castShadow={!isSoftwareWebGL}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-45}
        shadow-camera-right={45}
        shadow-camera-top={45}
        shadow-camera-bottom={-45}
        shadow-camera-far={300}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      />
      <directionalLight
        position={[-sunDir[0] * 0.6, 26, -sunDir[2] * 0.6]}
        intensity={tp.rimIntensity}
        color={tp.rimColor}
      />

      {showStars && <Stars radius={270} depth={60} count={3600} factor={4} saturation={0} fade speed={0.3} />}
      {world.sunDisk && env.timeOfDay !== "night" && (
        <mesh position={sunDiskPos}>
          <sphereGeometry args={[15, 20, 16]} />
          <meshBasicMaterial color={sunColor} fog={false} />
        </mesh>
      )}

      {/* Main Sculpted Ground + Natural Surface */}
      <mesh
        geometry={terrainGeo}
        receiveShadow
        onPointerMove={(e) => onGroundMove(e.point)}
        onPointerOut={onGroundOut}
        onPointerDown={onGroundDown}
      >
        <meshStandardMaterial vertexColors map={groundTex} roughness={0.94} metalness={0.02} />
      </mesh>

      {/* Subtle architectural build grid on the central 56m x 56m flat stage (Edit Mode only) */}
      {showBuildGrid && (
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, 0]} raycast={() => null}>
          <planeGeometry args={[56, 56]} />
          <meshBasicMaterial
            map={buildGridTex}
            transparent
            opacity={0.7}
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            polygonOffsetUnits={-1}
          />
        </mesh>
      )}

      <Backdrop />
    </>
  );
}
