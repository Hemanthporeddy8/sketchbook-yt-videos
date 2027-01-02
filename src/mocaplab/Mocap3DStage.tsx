import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { livePerf, useMocapLab } from "./livePerformance";
import { buildSculptedActor, type RenderStyleKind, type SculptedActorHandle, type SculptedActorPalette } from "./sculptedRig";
import {
  buildStageCastMember,
  buildStageProp,
  type ActionPreset,
  type AnimatedStageExtra,
  type StageCastItem,
  type StagePropItem,
  type StageSetId,
} from "./stageExtras";
import {
  liveDirectorTimeline,
  liveStageMove,
  resolveCameraClipAtTime,
  resolveClipActionAtTime,
  useStudioDirector,
  type GreenScreenMode,
} from "./studioDirectorStore";

/* -------------------------------------------------------------------------- */
/* Reusable High-Craft Three.js Mocap Stage                                   */
/* Renders Option 1 (3D Comedy), Option 2 (2.5D Toon), or Option 4 (Film Lot) */
/* Supports custom multi-actor Director Cast + live WASD movement + cameras.  */
/* -------------------------------------------------------------------------- */

export type DirectorCameraId = "face" | "closeup" | "ots" | "wide" | "hero" | "drone" | "side" | "orbit360";
export type BodyFraming = "half" | "full";
export type { StageSetId, ActionPreset };

export interface Director3DActorSpec {
  slotId: string;
  name: string;
  palette: SculptedActorPalette;
  x: number;
  z: number;
  facing: number;
  action: ActionPreset;
}

export interface Mocap3DStageProps {
  variant: "comedy3d" | "toon25d" | "directorLot";
  /** Option 2 & 4: stepped 12fps "on twos" Spider-Verse cadence */
  steppedFps?: boolean;
  /** Option 4: switch between Clean 3D Studio and Stylized Toon/Ink live */
  directorLook?: "pbr" | "toon";
  /** Option 4: virtual camera cut */
  directorCam?: DirectorCameraId;
  /** Frame upper body + hands (desk webcam) or full standing body head-to-toe */
  bodyFraming?: BodyFraming;
  /** Live 3D studio set & props behind/around the character */
  stageSet?: StageSetId;
  /** Body action preset (walk/run/wave/dance/jump/hero/sit) blended with live face mocap */
  actionPreset?: ActionPreset;
  /** User-added live background props */
  stageProps?: StagePropItem[];
  /** User-added live extra characters & animals */
  stageCast?: StageCastItem[];
  /** Optional custom multi-actor Director cast (replaces default pair when provided) */
  directorCast?: Director3DActorSpec[];
  /** Which slotId in directorCast is currently driven by live webcam & WASD keys */
  activeSlotId?: string;
  /** Optional custom uploaded photo/video backdrop URL */
  customBgUrl?: string | null;
  /** Backdrop media type ('image' or 'video') */
  customBgKind?: "image" | "video";
  /** Pure broadcast green screen (#00b140 chroma key) overriding set/floor */
  greenScreen?: boolean;
  /** 'off' | 'full' (entire frame green / media) | 'board' (3D green screen board stand on stage) */
  greenScreenMode?: GreenScreenMode;
  /** Media uploaded directly onto the Green Screen (full or board) */
  screenMediaUrl?: string | null;
  screenMediaKind?: "image" | "video";
  /** Increment to exit free 360° orbit and reset to active preset camera */
  camResetToken?: number;
  /** Optional ref callback so the studio can record this exact WebGL canvas */
  onCanvasReady?: (canvas: HTMLCanvasElement | null) => void;
}

const isSoftwareGl = (() => {
  if (typeof document === "undefined") return false;
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
})();

const PALETTES: Record<"comedy3d" | "toon25d" | "directorMain" | "directorPartner", SculptedActorPalette> = {
  comedy3d: {
    skin: "#e3ab82",
    skinShadow: "#cf8f66",
    hair: "#1d1a26",
    iris: "#2d7dd2",
    lip: "#c26c63",
    outfitMain: "#e05a3a",
    outfitAccent: "#f5c26b",
    trimMetal: "#e2e8f0",
  },
  toon25d: {
    skin: "#d99d73",
    skinShadow: "#bd7b52",
    hair: "#141622",
    iris: "#f59e0b",
    lip: "#a85751",
    outfitMain: "#8a1c24",
    outfitAccent: "#c93b2b",
    trimMetal: "#e6b44c",
    warriorArmor: true,
  },
  directorMain: {
    skin: "#e0a57c",
    skinShadow: "#c98760",
    hair: "#1b1d28",
    iris: "#3b82f6",
    lip: "#be6860",
    outfitMain: "#243b55",
    outfitAccent: "#d97706",
    trimMetal: "#cbd5e1",
  },
  directorPartner: {
    skin: "#eab996",
    skinShadow: "#d49c78",
    hair: "#3c2419",
    iris: "#10b981",
    lip: "#c46b68",
    outfitMain: "#1f4e5f",
    outfitAccent: "#f4a261",
    trimMetal: "#e2b857",
    glasses: true,
  },
};

const DIRECTOR_CAMERAS: Record<DirectorCameraId, { pos: [number, number, number]; target: [number, number, number]; fov: number }> = {
  face: { pos: [0.06, 1.66, 1.12], target: [0.0, 1.62, 0.04], fov: 26 },
  closeup: { pos: [-0.34, 1.68, 2.25], target: [-0.46, 1.56, 0.04], fov: 35 },
  ots: { pos: [1.58, 1.72, 2.08], target: [-0.46, 1.55, 0.02], fov: 36 },
  wide: { pos: [0.04, 1.56, 3.85], target: [0.06, 1.38, 0.0], fov: 38 },
  hero: { pos: [-0.72, 1.18, 2.42], target: [-0.48, 1.6, 0.0], fov: 36 },
  drone: { pos: [0.28, 3.45, 4.35], target: [0.0, 1.05, -0.35], fov: 44 },
  side: { pos: [1.75, 1.6, 1.12], target: [0.0, 1.52, 0.02], fov: 34 },
  orbit360: { pos: [0.0, 1.85, 3.5], target: [0.0, 1.32, 0.0], fov: 38 },
};

/** Procedural contact shadow texture to ground characters cleanly on the stage floor. */
function makeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  g.addColorStop(0, "rgba(0,0,0,0.58)");
  g.addColorStop(0.55, "rgba(0,0,0,0.22)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/** Procedural subtle stage cyclorama backdrop texture. */
function makeBackdropTexture(topHex: string, midHex: string, botHex: string, grid: boolean): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, topHex);
  g.addColorStop(0.55, midHex);
  g.addColorStop(1, botHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 512, 512);

  // Radial studio spot vignette
  const rad = ctx.createRadialGradient(256, 200, 20, 256, 220, 280);
  rad.addColorStop(0, "rgba(255,220,175,0.16)");
  rad.addColorStop(1, "rgba(0,0,0,0.38)");
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, 512, 512);

  if (grid) {
    // Subtle Spider-Verse halftone dots in upper shadow corners
    ctx.fillStyle = "rgba(255,175,90,0.08)";
    for (let y = 16; y < 320; y += 20) {
      for (let x = 16; x < 512; x += 20) {
        const dist = Math.hypot(x - 256, y - 220) / 300;
        if (dist > 0.45) {
          ctx.beginPath();
          ctx.arc(x, y, dist * 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Reusable scratch objects (zero per-frame GC)
const _camTarget = new THREE.Vector3();
const _curTarget = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();

export function Mocap3DStage({
  variant,
  steppedFps = false,
  directorLook = "pbr",
  directorCam = "closeup",
  bodyFraming = "half",
  stageSet = "studio",
  actionPreset = "live",
  stageProps = [],
  stageCast = [],
  directorCast,
  activeSlotId,
  customBgUrl = null,
  customBgKind = "image",
  greenScreen = false,
  greenScreenMode = greenScreen ? "full" : "off",
  screenMediaUrl = null,
  screenMediaKind = "image",
  camResetToken = 0,
  onCanvasReady,
}: Mocap3DStageProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const customGlbUrl = useMocapLab((s) => s.customGlbUrl);

  const freeOrbitRef = useRef({
    active: false,
    yaw: 0,
    pitch: 0.25,
    dist: 3.4,
    panX: 0,
    panY: 0,
    dragging: false,
    didDrag: false,
    panMode: false,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    freeOrbitRef.current.active = false;
  }, [directorCam, camResetToken]);

  // Clear temporary freeOrbit override whenever timeline playhead moves or plays so Camera Track replays saved angles!
  const timelineTime = useStudioDirector((s) => s.timelineTime);
  const timelinePlaying = useStudioDirector((s) => s.timelinePlaying);
  useEffect(() => {
    if (!freeOrbitRef.current.dragging) {
      freeOrbitRef.current.active = false;
    }
  }, [timelineTime, timelinePlaying]);

  const propsRef = useRef({
    steppedFps,
    directorLook,
    directorCam,
    bodyFraming,
    stageSet,
    actionPreset,
    directorCast,
    activeSlotId,
  });
  propsRef.current = {
    steppedFps,
    directorLook,
    directorCam,
    bodyFraming,
    stageSet,
    actionPreset,
    directorCast,
    activeSlotId,
  };

  const glbHostRef = useRef<THREE.Group | null>(null);
  const builtInActorRef = useRef<SculptedActorHandle | null>(null);
  const partnerActorRef = useRef<SculptedActorHandle | null>(null);
  const defaultShadowsRef = useRef<THREE.Mesh[]>([]);
  const glbMorphMeshesRef = useRef<THREE.Mesh[]>([]);
  const glbHeadBoneRef = useRef<THREE.Object3D | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const defaultBgRef = useRef<THREE.Texture | null>(null);
  const customBgTexRef = useRef<THREE.Texture | null>(null);
  const bgVideoElRef = useRef<HTMLVideoElement | null>(null);
  const screenTexRef = useRef<THREE.Texture | null>(null);
  const screenVideoElRef = useRef<HTMLVideoElement | null>(null);
  const greenBoardRef = useRef<{ group: THREE.Group; screenMat: THREE.MeshBasicMaterial } | null>(null);
  const defaultFogRef = useRef<THREE.FogExp2 | null>(null);
  const stageSceneryRef = useRef<THREE.Object3D[]>([]);
  const extrasGroupRef = useRef<THREE.Group | null>(null);
  const extrasHandlesRef = useRef<AnimatedStageExtra[]>([]);
  const customCastGroupRef = useRef<THREE.Group | null>(null);
  const customCastHandlesRef = useRef<Array<{ slotId: string; handle: SculptedActorHandle; shadow: THREE.Mesh }>>([]);
  const shadowGeoMatRef = useRef<{ geo: THREE.PlaneGeometry; mat: THREE.MeshBasicMaterial } | null>(null);
  const renderKindRef = useRef<RenderStyleKind>("comedy3d");
  const maxAnisoRef = useRef<number>(4);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
      preserveDrawingBuffer: true,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = variant === "toon25d" ? 1.08 : 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";
    renderer.domElement.style.cursor = "grab";
    container.innerHTML = "";
    container.appendChild(renderer.domElement);
    onCanvasReady?.(renderer.domElement);

    const onPointerDown = (e: PointerEvent) => {
      const fo = freeOrbitRef.current;
      if (!fo.active) {
        const dx = camera.position.x - _curTarget.x;
        const dy = camera.position.y - _curTarget.y;
        const dz = camera.position.z - _curTarget.z;
        const d = Math.hypot(dx, dy, dz) || 3.2;
        fo.dist = THREE.MathUtils.clamp(d, 0.9, 10.5);
        fo.yaw = Math.atan2(dx, dz);
        fo.pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(dy / d, -0.95, 0.95)), -0.15, 1.38);
        fo.panX = 0;
        fo.panY = 0;
        fo.active = true;
      }
      fo.dragging = true;
      fo.didDrag = false;
      fo.panMode = e.button === 2 || e.shiftKey;
      fo.lastX = e.clientX;
      fo.lastY = e.clientY;
      renderer.domElement.style.cursor = "grabbing";
      try {
        renderer.domElement.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture issues
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const fo = freeOrbitRef.current;
      if (!fo.dragging) return;
      const dx = e.clientX - fo.lastX;
      const dy = e.clientY - fo.lastY;
      if (Math.hypot(dx, dy) > 1.5) fo.didDrag = true;
      fo.lastX = e.clientX;
      fo.lastY = e.clientY;
      if (fo.panMode) {
        const panScale = fo.dist * 0.0018;
        fo.panX = THREE.MathUtils.clamp(fo.panX - dx * panScale, -3.5, 3.5);
        fo.panY = THREE.MathUtils.clamp(fo.panY + dy * panScale, -1.2, 2.4);
      } else {
        fo.yaw -= dx * 0.0085;
        fo.pitch = THREE.MathUtils.clamp(fo.pitch + dy * 0.0065, -0.15, 1.38);
      }
    };

    const commitOrbitToTimeline = () => {
      if (variant !== "directorLot") return;
      const fo = freeOrbitRef.current;
      const deg = Math.round(THREE.MathUtils.radToDeg(fo.yaw) % 360);
      useStudioDirector.getState().upsertCameraKeyframeAt(liveDirectorTimeline.time, {
        camId: "custom",
        label: `Orbit ${deg}°`,
        orbit: {
          yaw: Number(fo.yaw.toFixed(3)),
          pitch: Number(fo.pitch.toFixed(3)),
          dist: Number(fo.dist.toFixed(2)),
          panX: Number(fo.panX.toFixed(2)),
          panY: Number(fo.panY.toFixed(2)),
        },
      });
    };

    const onPointerUp = () => {
      const fo = freeOrbitRef.current;
      const shouldCommit = fo.dragging && fo.didDrag;
      fo.dragging = false;
      fo.didDrag = false;
      renderer.domElement.style.cursor = "grab";
      if (shouldCommit) commitOrbitToTimeline();
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const fo = freeOrbitRef.current;
      if (!fo.active) {
        const dx = camera.position.x - _curTarget.x;
        const dy = camera.position.y - _curTarget.y;
        const dz = camera.position.z - _curTarget.z;
        const d = Math.hypot(dx, dy, dz) || 3.2;
        fo.dist = d;
        fo.yaw = Math.atan2(dx, dz);
        fo.pitch = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(dy / d, -0.95, 0.95)), -0.15, 1.38);
        fo.panX = 0;
        fo.panY = 0;
        fo.active = true;
      }
      fo.dist = THREE.MathUtils.clamp(fo.dist * (e.deltaY > 0 ? 1.09 : 0.91), 0.9, 10.5);
      commitOrbitToTimeline();
    };

    const onCtxMenu = (e: MouseEvent) => e.preventDefault();

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointermove", onPointerMove);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointercancel", onPointerUp);
    renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
    renderer.domElement.addEventListener("contextmenu", onCtxMenu);

    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => setContextLost(false);
    renderer.domElement.addEventListener("webglcontextlost", onLost);
    renderer.domElement.addEventListener("webglcontextrestored", onRestored);

    const scene = new THREE.Scene();
    const bgTex =
      stageSet === "park" || stageSet === "coconut"
        ? makeBackdropTexture("#0284c7", "#38bdf8", "#1d3d2f", false)
        : stageSet === "palace"
          ? makeBackdropTexture("#92400e", "#d97706", "#451a03", false)
          : variant === "comedy3d"
            ? makeBackdropTexture("#171923", "#232538", "#12131c", false)
            : variant === "toon25d"
              ? makeBackdropTexture("#1d1024", "#3d1a24", "#170c14", true)
              : makeBackdropTexture("#11131a", "#1b202e", "#0c0e14", false);
    scene.background = bgTex;
    sceneRef.current = scene;
    defaultBgRef.current = bgTex;
    scene.fog = new THREE.FogExp2(
      stageSet === "park" ? "#1d3d2f" : variant === "toon25d" ? "#1d0f1a" : "#11131c",
      variant === "directorLot" ? 0.075 : 0.055,
    );
    defaultFogRef.current = scene.fog;

    // Mandatory studio environment map for metallic/eye reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 40);
    if (variant === "comedy3d") {
      camera.position.set(0, 1.74, 2.36);
      camera.fov = 35;
      _curTarget.set(0, 1.66, 0);
    } else if (variant === "toon25d") {
      camera.position.set(0.18, 1.74, 2.62);
      camera.fov = 36;
      _curTarget.set(0, 1.64, 0);
    } else {
      const c0 = DIRECTOR_CAMERAS[propsRef.current.directorCam];
      camera.position.set(...c0.pos);
      camera.fov = c0.fov;
      _curTarget.set(...c0.target);
    }
    camera.updateProjectionMatrix();
    camera.lookAt(_curTarget);

    // 3-Point Warm/Cool Studio Lighting
    const hemi = new THREE.HemisphereLight(
      stageSet === "park" ? "#bae6fd" : variant === "toon25d" ? "#f59e0b" : "#93c5fd",
      stageSet === "park" ? "#1f3a25" : variant === "toon25d" ? "#2e1065" : "#1e1b2e",
      variant === "toon25d" ? 0.85 : 0.78,
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(
      variant === "toon25d" ? "#ffbe76" : "#fff1df",
      variant === "toon25d" ? 2.6 : 2.25,
    );
    keyLight.position.set(2.4, 3.6, 2.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -3.5;
    keyLight.shadow.camera.right = 3.5;
    keyLight.shadow.camera.top = 3.5;
    keyLight.shadow.camera.bottom = -3.5;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(
      variant === "toon25d" ? "#ff4d4f" : variant === "comedy3d" ? "#38bdf8" : "#f59e0b",
      variant === "toon25d" ? 2.8 : 1.75,
    );
    rimLight.position.set(-2.4, 2.6, -2.2);
    scene.add(rimLight);

    // Grounded studio stage floor & subtle walking treadmill markers
    const stageDisposables: Array<{ dispose: () => void }> = [bgTex, envRT];
    const floorGeo = new THREE.CircleGeometry(7, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: stageSet === "park" ? "#21422a" : variant === "toon25d" ? "#1c121b" : "#141722",
      roughness: stageSet === "park" ? 0.92 : 0.78,
      metalness: stageSet === "park" ? 0.02 : 0.14,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);
    stageDisposables.push(floorGeo, floorMat);
    stageSceneryRef.current = [floor];

    // Subtle ground stride markers visible when character walks or runs
    const walkMarkers = new THREE.Group();
    const markGeo = new THREE.BoxGeometry(0.42, 0.012, 0.08);
    const markMat = new THREE.MeshBasicMaterial({ color: stageSet === "park" ? "#4b7f52" : "#334155", transparent: true, opacity: 0.45 });
    stageDisposables.push(markGeo, markMat);
    const walkTiles: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(markGeo, markMat);
      m.position.set(0, 0.008, -2.2 + i * 0.9);
      walkMarkers.add(m);
      walkTiles.push(m);
    }
    walkMarkers.visible = false;
    scene.add(walkMarkers);

    // Subtle grounded contact shadow
    const shadowTex = makeContactShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.5, 1.5);
    const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.6 });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.01;
    scene.add(shadowPlane);
    stageDisposables.push(shadowTex, shadowGeo, shadowMat);
    shadowGeoMatRef.current = { geo: shadowGeo, mat: shadowMat };
    defaultShadowsRef.current = [shadowPlane];

    // Build Hero Actor (plus optional Partner & film-set lights for Option 4)
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    maxAnisoRef.current = maxAniso;
    const renderKind: RenderStyleKind =
      variant === "comedy3d"
        ? "comedy3d"
        : variant === "toon25d"
          ? "toon25d"
          : propsRef.current.directorLook === "toon"
            ? "directorToon"
            : "directorPbr";
    renderKindRef.current = renderKind;

    const mainPalette =
      variant === "comedy3d"
        ? PALETTES.comedy3d
        : variant === "toon25d"
          ? PALETTES.toon25d
          : PALETTES.directorMain;

    const mainActor = buildSculptedActor(renderKind, mainPalette, maxAniso);
    if (variant === "directorLot") {
      mainActor.root.position.set(-0.52, 0, 0);
      mainActor.root.rotation.y = 0.24;
      shadowPlane.position.set(-0.52, 0.01, 0);
    }
    scene.add(mainActor.root);
    builtInActorRef.current = mainActor;

    const glbHost = new THREE.Group();
    glbHost.position.copy(mainActor.root.position);
    glbHost.rotation.copy(mainActor.root.rotation);
    scene.add(glbHost);
    glbHostRef.current = glbHost;

    // Dynamic host for user-added props, animals & co-stars
    const extrasGroup = new THREE.Group();
    scene.add(extrasGroup);
    extrasGroupRef.current = extrasGroup;

    // 3D Physical Green Screen Board / Studio Monitor Stand behind cast (shown in greenScreenMode === "board")
    const boardGroup = new THREE.Group();
    boardGroup.position.set(0, 0, -1.05);
    boardGroup.visible = false;
    const frameMat = new THREE.MeshStandardMaterial({ color: "#141822", roughness: 0.36, metalness: 0.72 });
    const legGeoB = new THREE.CylinderGeometry(0.032, 0.04, 1.55, 10);
    const footGeoB = new THREE.BoxGeometry(0.12, 0.045, 0.62);
    const bezelGeoB = new THREE.BoxGeometry(2.74, 1.56, 0.07);
    const screenGeoB = new THREE.PlaneGeometry(2.58, 1.44);
    const screenMatB = new THREE.MeshBasicMaterial({ color: "#00b140" });
    stageDisposables.push(frameMat, legGeoB, footGeoB, bezelGeoB, screenGeoB, screenMatB);

    for (const sx of [-1.05, 1.05]) {
      const leg = new THREE.Mesh(legGeoB, frameMat);
      leg.position.set(sx, 0.78, -0.02);
      boardGroup.add(leg);
      const foot = new THREE.Mesh(footGeoB, frameMat);
      foot.position.set(sx, 0.022, 0);
      boardGroup.add(foot);
    }
    const bezel = new THREE.Mesh(bezelGeoB, frameMat);
    bezel.position.set(0, 1.62, -0.04);
    bezel.castShadow = true;
    boardGroup.add(bezel);
    const screenPlane = new THREE.Mesh(screenGeoB, screenMatB);
    screenPlane.position.set(0, 1.62, 0.002);
    boardGroup.add(screenPlane);
    scene.add(boardGroup);
    greenBoardRef.current = { group: boardGroup, screenMat: screenMatB };

    // Dynamic host for custom multi-actor Director Cast
    const customCastGroup = new THREE.Group();
    scene.add(customCastGroup);
    customCastGroupRef.current = customCastGroup;

    let partnerActor: SculptedActorHandle | null = null;
    if (variant === "directorLot") {
      partnerActor = buildSculptedActor(renderKind, PALETTES.directorPartner, maxAniso);
      partnerActor.root.position.set(0.68, 0, -0.18);
      partnerActor.root.rotation.y = -0.45;
      scene.add(partnerActor.root);
      partnerActorRef.current = partnerActor;

      const partnerShadow = new THREE.Mesh(shadowGeo, shadowMat);
      partnerShadow.rotation.x = -Math.PI / 2;
      partnerShadow.position.set(0.68, 0.01, -0.18);
      scene.add(partnerShadow);
      defaultShadowsRef.current.push(partnerShadow);

      // Architectural film-lot softbox stands in background for depth
      const poleGeo = new THREE.CylinderGeometry(0.025, 0.03, 2.5, 10);
      const poleMat = new THREE.MeshStandardMaterial({ color: "#272b3a", roughness: 0.4, metalness: 0.7 });
      const boxGeo = new THREE.BoxGeometry(0.55, 0.36, 0.08);
      const emitMat = new THREE.MeshBasicMaterial({ color: "#ffdfb0" });
      stageDisposables.push(poleGeo, poleMat, boxGeo, emitMat);

      for (const [x, z, ry] of [
        [-2.1, -1.9, 0.55],
        [2.2, -1.8, -0.6],
      ] as Array<[number, number, number]>) {
        const stand = new THREE.Group();
        stand.position.set(x, 0, z);
        stand.rotation.y = ry;
        const pole = new THREE.Mesh(poleGeo, poleMat);
        pole.position.y = 1.25;
        stand.add(pole);
        const lamp = new THREE.Mesh(boxGeo, emitMat);
        lamp.position.set(0, 2.35, 0.06);
        stand.add(lamp);
        scene.add(stand);
        stageSceneryRef.current.push(stand);
      }
    }

    // Live 3D Stage Sets & Props (Podcast Desk, Mythic Temple Pillars & Braziers, Street Set)
    if (stageSet === "podcast") {
      const woodMat = new THREE.MeshStandardMaterial({ color: "#4a2e1d", roughness: 0.62, metalness: 0.08 });
      const darkMetal = new THREE.MeshStandardMaterial({ color: "#1e222d", roughness: 0.32, metalness: 0.85 });
      const cupMat = new THREE.MeshStandardMaterial({ color: "#f59e0b", roughness: 0.28, metalness: 0.1 });
      const foamMat = new THREE.MeshStandardMaterial({ color: "#2b2f3c", roughness: 0.9, metalness: 0.0 });
      const deskTopGeo = new THREE.BoxGeometry(2.4, 0.09, 0.72);
      const legGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.94, 12);
      const armGeo = new THREE.CylinderGeometry(0.014, 0.014, 0.56, 10);
      const micGeo = new THREE.CapsuleGeometry(0.045, 0.1, 8, 12);
      const mugGeo = new THREE.CylinderGeometry(0.055, 0.048, 0.13, 16);
      stageDisposables.push(woodMat, darkMetal, cupMat, foamMat, deskTopGeo, legGeo, armGeo, micGeo, mugGeo);

      const desk = new THREE.Group();
      desk.position.set(variant === "directorLot" ? 0.06 : 0, 0, 0.58);
      const top = new THREE.Mesh(deskTopGeo, woodMat);
      top.position.y = 0.94;
      top.castShadow = true;
      top.receiveShadow = true;
      desk.add(top);
      for (const sx of [-1.05, 1.05]) {
        const leg = new THREE.Mesh(legGeo, darkMetal);
        leg.position.set(sx, 0.47, 0);
        desk.add(leg);
      }
      // Boom mic stand + broadcast microphone
      const boom = new THREE.Mesh(armGeo, darkMetal);
      boom.position.set(-0.46, 1.18, -0.08);
      boom.rotation.z = -0.58;
      desk.add(boom);
      const mic = new THREE.Mesh(micGeo, foamMat);
      mic.position.set(-0.24, 1.36, -0.14);
      mic.rotation.z = 0.7;
      desk.add(mic);
      // Coffee mug prop
      const mug = new THREE.Mesh(mugGeo, cupMat);
      mug.position.set(0.45, 1.05, 0.04);
      mug.castShadow = true;
      desk.add(mug);
      scene.add(desk);
    } else if (stageSet === "temple") {
      // Kurukshetra-inspired mythic stone pillars, archway & glowing fire braziers
      const stoneMat = new THREE.MeshStandardMaterial({ color: "#3d332d", roughness: 0.85, metalness: 0.05 });
      const goldTrim = new THREE.MeshStandardMaterial({ color: "#d49b38", roughness: 0.28, metalness: 0.82 });
      const fireMat = new THREE.MeshBasicMaterial({ color: "#ff7a18" });
      const colGeo = new THREE.CylinderGeometry(0.24, 0.29, 3.4, 14);
      const capGeo = new THREE.BoxGeometry(0.76, 0.22, 0.76);
      const bowlGeo = new THREE.CylinderGeometry(0.24, 0.14, 0.24, 12);
      const flameGeo = new THREE.ConeGeometry(0.16, 0.42, 8);
      stageDisposables.push(stoneMat, goldTrim, fireMat, colGeo, capGeo, bowlGeo, flameGeo);

      for (const sx of [-1.65, 1.65]) {
        const pillar = new THREE.Group();
        pillar.position.set(sx, 0, -1.35);
        const col = new THREE.Mesh(colGeo, stoneMat);
        col.position.y = 1.7;
        col.castShadow = true;
        pillar.add(col);
        const base = new THREE.Mesh(capGeo, stoneMat);
        base.position.y = 0.11;
        pillar.add(base);
        const cap = new THREE.Mesh(capGeo, goldTrim);
        cap.position.y = 3.25;
        pillar.add(cap);
        scene.add(pillar);

        // Glowing fire brazier beside each column
        const brazier = new THREE.Group();
        brazier.position.set(sx * 0.72, 0, -0.75);
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.75, 10), goldTrim);
        stand.position.y = 0.375;
        stageDisposables.push(stand.geometry);
        brazier.add(stand);
        const bowl = new THREE.Mesh(bowlGeo, stoneMat);
        bowl.position.y = 0.85;
        brazier.add(bowl);
        const flame = new THREE.Mesh(flameGeo, fireMat);
        flame.position.y = 1.12;
        brazier.add(flame);
        scene.add(brazier);
      }
      const fireLight = new THREE.PointLight("#ff7b24", 3.5, 6, 2);
      fireLight.position.set(0, 1.35, -0.75);
      scene.add(fireLight);
    } else if (stageSet === "street") {
      // Stylized comedy street / urban alley backdrop with streetlamp & wooden crate props
      const wallMat = new THREE.MeshStandardMaterial({ color: "#2c2430", roughness: 0.88, metalness: 0.05 });
      const crateMat = new THREE.MeshStandardMaterial({ color: "#7c5334", roughness: 0.82, metalness: 0.04 });
      const poleMat = new THREE.MeshStandardMaterial({ color: "#1d222e", roughness: 0.38, metalness: 0.8 });
      const bulbMat = new THREE.MeshBasicMaterial({ color: "#fde68a" });
      const wallGeo = new THREE.BoxGeometry(6.8, 3.8, 0.3);
      const crateGeo = new THREE.BoxGeometry(0.62, 0.62, 0.62);
      const lampPoleGeo = new THREE.CylinderGeometry(0.045, 0.06, 3.2, 12);
      const bulbGeo = new THREE.SphereGeometry(0.14, 14, 12);
      stageDisposables.push(wallMat, crateMat, poleMat, bulbMat, wallGeo, crateGeo, lampPoleGeo, bulbGeo);

      const wall = new THREE.Mesh(wallGeo, wallMat);
      wall.position.set(0, 1.9, -1.75);
      wall.receiveShadow = true;
      scene.add(wall);

      const crate = new THREE.Mesh(crateGeo, crateMat);
      crate.position.set(-1.35, 0.31, -0.95);
      crate.rotation.y = 0.32;
      crate.castShadow = true;
      scene.add(crate);

      const lamp = new THREE.Group();
      lamp.position.set(1.45, 0, -1.1);
      const p = new THREE.Mesh(lampPoleGeo, poleMat);
      p.position.y = 1.6;
      lamp.add(p);
      const b = new THREE.Mesh(bulbGeo, bulbMat);
      b.position.set(-0.22, 3.05, 0.15);
      lamp.add(b);
      scene.add(lamp);

      const streetGlow = new THREE.PointLight("#fde68a", 3.2, 7, 2);
      streetGlow.position.set(1.23, 2.95, -0.95);
      scene.add(streetGlow);
    } else if (stageSet === "park") {
      // Outdoor park & forest path preset with stylized trees and rocks
      const trunkMat = new THREE.MeshStandardMaterial({ color: "#5c3a21", roughness: 0.9 });
      const leafMat = new THREE.MeshStandardMaterial({ color: "#2d6a3e", roughness: 0.8 });
      const stoneMat = new THREE.MeshStandardMaterial({ color: "#64748b", roughness: 0.9 });
      const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 1.8, 10);
      const crownGeo = new THREE.IcosahedronGeometry(0.85, 1);
      const rockGeo = new THREE.DodecahedronGeometry(0.42, 0);
      stageDisposables.push(trunkMat, leafMat, stoneMat, trunkGeo, crownGeo, rockGeo);

      for (const [tx, tz, sc] of [[-1.9, -1.6, 1.05], [1.95, -1.5, 0.95], [0.1, -2.5, 1.2]] as Array<[number, number, number]>) {
        const tree = new THREE.Group();
        tree.position.set(tx, 0, tz);
        tree.scale.setScalar(sc);
        const tr = new THREE.Mesh(trunkGeo, trunkMat);
        tr.position.y = 0.9;
        tree.add(tr);
        const cr = new THREE.Mesh(crownGeo, leafMat);
        cr.position.y = 2.15;
        tree.add(cr);
        scene.add(tree);
      }
      const rock = new THREE.Mesh(rockGeo, stoneMat);
      rock.position.set(-1.3, 0.25, -0.9);
      rock.scale.set(1.3, 0.75, 1);
      scene.add(rock);
    } else if (stageSet === "farm") {
      // Village Paddy Field set: terraced green paddy ground, irrigation canal, coconut palms, tiled village houses
      const skyGeo = new THREE.PlaneGeometry(18, 9);
      const skyMat = new THREE.MeshBasicMaterial({ color: "#93c5fd" });
      const grassMat = new THREE.MeshStandardMaterial({ color: "#4d9e38", roughness: 0.9 });
      const soilMat = new THREE.MeshStandardMaterial({ color: "#6b4423", roughness: 0.95 });
      const waterMat = new THREE.MeshStandardMaterial({ color: "#38bdf8", roughness: 0.14, metalness: 0.25 });
      const trunkMat = new THREE.MeshStandardMaterial({ color: "#5c3a21", roughness: 0.88 });
      const palmMat = new THREE.MeshStandardMaterial({ color: "#2e7d32", roughness: 0.75 });
      const wallMat = new THREE.MeshStandardMaterial({ color: "#f8fafc", roughness: 0.85 });
      const roofMat = new THREE.MeshStandardMaterial({ color: "#b91c1c", roughness: 0.7 });
      const fieldGeo = new THREE.PlaneGeometry(14, 10);
      const canalGeo = new THREE.PlaneGeometry(14, 1.15);
      const bundGeo = new THREE.BoxGeometry(14, 0.18, 0.36);
      const sproutGeo = new THREE.ConeGeometry(0.06, 0.36, 5);
      const palmTrunkGeo = new THREE.CylinderGeometry(0.08, 0.13, 3.6, 8);
      const frondGeo = new THREE.BoxGeometry(0.95, 0.04, 0.24);
      const houseBodyGeo = new THREE.BoxGeometry(1.7, 1.1, 1.4);
      const houseRoofGeo = new THREE.ConeGeometry(1.38, 0.75, 4);
      stageDisposables.push(
        skyGeo, skyMat, grassMat, soilMat, waterMat, trunkMat, palmMat, wallMat, roofMat,
        fieldGeo, canalGeo, bundGeo, sproutGeo, palmTrunkGeo, frondGeo, houseBodyGeo, houseRoofGeo,
      );

      const paddyFloor = new THREE.Mesh(fieldGeo, grassMat);
      paddyFloor.rotation.x = -Math.PI / 2;
      paddyFloor.position.set(0, 0.004, -1.6);
      paddyFloor.receiveShadow = true;
      scene.add(paddyFloor);

      const canal = new THREE.Mesh(canalGeo, waterMat);
      canal.rotation.x = -Math.PI / 2;
      canal.position.set(0, 0.012, 0.55);
      scene.add(canal);

      for (const bz of [-0.08, 1.18]) {
        const bund = new THREE.Mesh(bundGeo, soilMat);
        bund.position.set(0, 0.09, bz);
        bund.receiveShadow = true;
        scene.add(bund);
      }

      // Instanced green rice crop rows across the paddy field
      const count = 90;
      const rice = new THREE.InstancedMesh(sproutGeo, palmMat, count);
      for (let i = 0; i < count; i++) {
        const col = i % 15;
        const row = Math.floor(i / 15);
        _pos.set((col - 7) * 0.44 + (row % 2) * 0.12, 0.18, -0.55 - row * 0.42);
        _quat.setFromEuler(new THREE.Euler(0, i * 0.6, 0));
        _scale.setScalar(0.85 + (i % 3) * 0.2);
        _mat4.compose(_pos, _quat, _scale);
        rice.setMatrixAt(i, _mat4);
      }
      rice.instanceMatrix.needsUpdate = true;
      scene.add(rice);

      // Coconut palm trees
      for (const [px, pz] of [[-2.35, -2.2], [2.4, -2.1], [0.4, -3.5]] as Array<[number, number]>) {
        const palm = new THREE.Group();
        palm.position.set(px, 0, pz);
        const tr = new THREE.Mesh(palmTrunkGeo, trunkMat);
        tr.position.y = 1.8;
        tr.rotation.z = px < 0 ? -0.06 : 0.06;
        palm.add(tr);
        const crown = new THREE.Group();
        crown.position.set(px < 0 ? 0.1 : -0.1, 3.55, 0);
        for (let k = 0; k < 6; k++) {
          const fr = new THREE.Mesh(frondGeo, palmMat);
          const ang = (k * Math.PI * 2) / 6;
          fr.rotation.y = ang;
          fr.rotation.z = -0.3;
          fr.position.set(Math.cos(ang) * 0.42, -0.05, -Math.sin(ang) * 0.42);
          crown.add(fr);
        }
        palm.add(crown);
        scene.add(palm);
      }

      // Red-tiled village cottages
      for (const [hx, hz] of [[-2.1, -4.2], [2.1, -4.4]] as Array<[number, number]>) {
        const hut = new THREE.Group();
        hut.position.set(hx, 0, hz);
        const body = new THREE.Mesh(houseBodyGeo, wallMat);
        body.position.y = 0.55;
        hut.add(body);
        const roof = new THREE.Mesh(houseRoofGeo, roofMat);
        roof.position.y = 1.45;
        roof.rotation.y = Math.PI / 4;
        hut.add(roof);
        scene.add(hut);
      }
    } else if (stageSet === "palace") {
      const wallMat = new THREE.MeshStandardMaterial({ color: "#d6b065", roughness: 0.88 });
      const dadoMat = new THREE.MeshStandardMaterial({ color: "#9a4a24", roughness: 0.85 });
      const matGold = new THREE.MeshStandardMaterial({ color: "#facc15", roughness: 0.72 });
      const wallGeo = new THREE.BoxGeometry(7.6, 4.0, 0.25);
      const dadoGeo = new THREE.BoxGeometry(7.6, 1.1, 0.3);
      const rugGeo = new THREE.BoxGeometry(3.2, 0.04, 1.8);
      stageDisposables.push(wallMat, dadoMat, matGold, wallGeo, dadoGeo, rugGeo);
      const wall = new THREE.Mesh(wallGeo, wallMat);
      wall.position.set(0, 2.0, -1.9);
      scene.add(wall);
      const dado = new THREE.Mesh(dadoGeo, dadoMat);
      dado.position.set(0, 0.55, -1.86);
      scene.add(dado);
      const rug = new THREE.Mesh(rugGeo, matGold);
      rug.position.set(0, 0.02, 0.0);
      scene.add(rug);
    } else if (stageSet === "coconut") {
      const trunkMat = new THREE.MeshStandardMaterial({ color: "#b47a38", roughness: 0.85 });
      const palmMat = new THREE.MeshStandardMaterial({ color: "#15803d", roughness: 0.76 });
      const grassMat = new THREE.MeshStandardMaterial({ color: "#3f7d20", roughness: 0.92 });
      const groundGeo = new THREE.PlaneGeometry(14, 10);
      const trunkGeo = new THREE.CylinderGeometry(0.08, 0.14, 3.4, 8);
      const frondGeo = new THREE.BoxGeometry(1.05, 0.04, 0.26);
      stageDisposables.push(trunkMat, palmMat, grassMat, groundGeo, trunkGeo, frondGeo);
      const gr = new THREE.Mesh(groundGeo, grassMat);
      gr.rotation.x = -Math.PI / 2;
      gr.position.y = 0.004;
      scene.add(gr);
      for (const [px, pz] of [[-2.0, -1.7], [2.1, -1.8]] as Array<[number, number]>) {
        const palm = new THREE.Group();
        palm.position.set(px, 0, pz);
        const tr = new THREE.Mesh(trunkGeo, trunkMat);
        tr.position.y = 1.7;
        palm.add(tr);
        const crown = new THREE.Group();
        crown.position.set(0, 3.35, 0);
        for (let k = 0; k < 6; k++) {
          const ang = (k * Math.PI * 2) / 6;
          const fr = new THREE.Mesh(frondGeo, palmMat);
          fr.rotation.y = ang;
          fr.rotation.z = -0.32;
          fr.position.set(Math.cos(ang) * 0.45, -0.05, -Math.sin(ang) * 0.45);
          crown.add(fr);
        }
        palm.add(crown);
        scene.add(palm);
      }
    }

    // Floating warm embers (InstancedMesh) for Option 2 or Mythic Temple set
    let embers: THREE.InstancedMesh | null = null;
    const emberData: Array<{ x: number; y: number; z: number; sp: number; ph: number; s: number }> = [];
    if (variant === "toon25d" || stageSet === "temple") {
      const emberGeo = new THREE.OctahedronGeometry(0.02, 0);
      const emberMat = new THREE.MeshBasicMaterial({ color: "#fbbf24" });
      stageDisposables.push(emberGeo, emberMat);
      const count = 42;
      embers = new THREE.InstancedMesh(emberGeo, emberMat, count);
      embers.frustumCulled = false;
      for (let i = 0; i < count; i++) {
        emberData.push({
          x: (Math.random() - 0.5) * 3.4,
          y: Math.random() * 2.4,
          z: (Math.random() - 0.5) * 2.2 - 0.3,
          sp: 0.25 + Math.random() * 0.45,
          ph: Math.random() * Math.PI * 2,
          s: 0.5 + Math.random() * 1.1,
        });
      }
      scene.add(embers);
    }

    // Resize observer
    const updateSize = () => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    // Render loop with optional 12fps Spider-Verse frame stepping & software-GL afterDraw pacing
    let frameId = 0;
    let disposed = false;
    let prevNow = performance.now();
    let stepAccum = 0;
    let lastTimelineUiSync = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const now = performance.now();
      const rawDt = Math.min(0.1, (now - prevNow) / 1000);
      prevNow = now;

      const { exaggeration } = useMocapLab.getState();
      const stepped = propsRef.current.steppedFps;

      // Advance live Director Action Timeline if playing
      const stDir = useStudioDirector.getState();
      const tlActive = stDir.timelinePlaying || stDir.timelineFollowsPlayhead;
      if (liveDirectorTimeline.playing) {
        liveDirectorTimeline.time += rawDt;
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

      // Option 2 Spider-Verse 12fps "on twos" animation stepping
      let shouldUpdatePose = true;
      let poseDt = rawDt;
      if (stepped) {
        stepAccum += rawDt;
        if (stepAccum < 1 / 12) {
          shouldUpdatePose = false;
        } else {
          poseDt = stepAccum;
          stepAccum = 0;
        }
      }

      const curAction = propsRef.current.actionPreset;
      const customCast = propsRef.current.directorCast;
      const activeId = propsRef.current.activeSlotId;
      let activeWorldX = variant === "directorLot" ? -0.52 : 0;
      let activeWorldZ = 0;
      let anyWalking = curAction === "walk" || curAction === "run";

      if (shouldUpdatePose) {
        if (customCast && customCast.length > 0 && customCastHandlesRef.current.length > 0) {
          // Multi-actor custom Director Cast mode with live WASD movement & actor switching!
          for (const entry of customCastHandlesRef.current) {
            const spec = customCast.find((c) => c.slotId === entry.slotId);
            if (!spec) continue;
            const isActive = entry.slotId === activeId;
            let rt = liveStageMove.positions.get(entry.slotId);
            if (!rt) {
              rt = { x: spec.x, z: spec.z, facing: spec.facing, isWalking: false };
              liveStageMove.positions.set(entry.slotId, rt);
            }
            if (isActive && (liveStageMove.moveX !== 0 || liveStageMove.moveZ !== 0)) {
              rt.x = THREE.MathUtils.clamp(rt.x + liveStageMove.moveX * poseDt * 1.65, -2.2, 2.2);
              rt.z = THREE.MathUtils.clamp(rt.z + liveStageMove.moveZ * poseDt * 1.45, -1.15, 0.85);
              rt.facing = Math.atan2(liveStageMove.moveX, Math.max(0.25, liveStageMove.moveZ + 0.5)) * 0.55;
              rt.isWalking = true;
              anyWalking = true;
            } else if (isActive) {
              rt.isWalking = false;
              rt.facing = THREE.MathUtils.damp(rt.facing, spec.facing, 6, poseDt);
            }

            entry.handle.root.position.set(rt.x, 0, rt.z);
            entry.handle.root.rotation.y = THREE.MathUtils.damp(entry.handle.root.rotation.y, rt.facing, 10, poseDt);
            entry.shadow.position.set(rt.x, 0.01, rt.z);

            const clipAction = resolveClipActionAtTime(
              entry.slotId,
              liveDirectorTimeline.time,
              stDir.actionClips,
              spec.action,
              tlActive,
            );
            const effectiveAction: ActionPreset = isActive && rt.isWalking ? "walk" : clipAction;
            if (isActive && (effectiveAction === "walk" || effectiveAction === "run")) anyWalking = true;
            const perfForActor = tlActive ? { ...livePerf, time: liveDirectorTimeline.time } : livePerf;
            entry.handle.updateFromPerf(perfForActor, exaggeration, poseDt, !isActive, effectiveAction);

            if (isActive) {
              activeWorldX = rt.x;
              activeWorldZ = rt.z;
              // Mirror GLB position if custom GLB loaded
              glbHost.position.set(rt.x, 0, rt.z);
              glbHost.rotation.y = entry.handle.root.rotation.y;
            }
          }
        } else {
          mainActor.updateFromPerf(livePerf, exaggeration, poseDt, false, curAction);
          if (partnerActor) {
            partnerActor.updateFromPerf(livePerf, exaggeration, poseDt, true, "live");
          }
        }

        // If a custom GLB with 52 ARKit blendshapes is loaded, drive all its morph targets!
        if (glbMorphMeshesRef.current.length > 0) {
          for (const mesh of glbMorphMeshesRef.current) {
            const dict = mesh.morphTargetDictionary!;
            const inf = mesh.morphTargetInfluences!;
            for (const name in dict) {
              const val = livePerf.bs[name];
              if (val !== undefined) {
                inf[dict[name]] = Math.min(1, val * exaggeration);
              }
            }
          }
          if (glbHeadBoneRef.current) {
            glbHeadBoneRef.current.rotation.x = THREE.MathUtils.damp(glbHeadBoneRef.current.rotation.x, livePerf.headPitch, 14, poseDt);
            glbHeadBoneRef.current.rotation.y = THREE.MathUtils.damp(glbHeadBoneRef.current.rotation.y, livePerf.headYaw, 14, poseDt);
            glbHeadBoneRef.current.rotation.z = THREE.MathUtils.damp(glbHeadBoneRef.current.rotation.z, livePerf.headRoll, 14, poseDt);
          }
        }

        // Update all user-added animated props, dogs, cats, horses, birds & co-stars!
        for (const extra of extrasHandlesRef.current) {
          extra.update(livePerf.time, livePerf, exaggeration, poseDt);
        }
      }

      // Scroll subtle floor markers when walking or running so ground motion feels alive!
      walkMarkers.visible = anyWalking;
      if (anyWalking) {
        const moveSpd = curAction === "run" ? 3.2 : 1.45;
        for (let i = 0; i < walkTiles.length; i++) {
          const tile = walkTiles[i];
          tile.position.z -= rawDt * moveSpd;
          if (tile.position.z < -2.4) tile.position.z += 5.4;
        }
      }

      // Smoothly damp 360° Free-Style Orbit, Timeline Camera Track Keyframes, Orbit360 Turntable, & Director Lot cameras
      const isFull = propsRef.current.bodyFraming === "full";
      const fo = freeOrbitRef.current;
      const tlCamClip =
        variant === "directorLot" && !fo.active && tlActive
          ? resolveCameraClipAtTime(liveDirectorTimeline.time, stDir.cameraClips)
          : null;

      if (fo.active || (tlCamClip && tlCamClip.camId === "custom" && tlCamClip.orbit)) {
        const orb = fo.active
          ? fo
          : {
              yaw: tlCamClip!.orbit!.yaw,
              pitch: tlCamClip!.orbit!.pitch,
              dist: tlCamClip!.orbit!.dist,
              panX: tlCamClip!.orbit!.panX,
              panY: tlCamClip!.orbit!.panY,
            };
        const tx = activeWorldX + orb.panX;
        const ty = (isFull ? 1.1 : 1.48) + orb.panY;
        const tz = activeWorldZ;
        const horiz = Math.cos(orb.pitch) * orb.dist;
        const px = tx + Math.sin(orb.yaw) * horiz;
        const py = Math.max(0.28, ty + Math.sin(orb.pitch) * orb.dist);
        const pz = tz + Math.cos(orb.yaw) * horiz;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, px, 10, rawDt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, py, 10, rawDt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, pz, 10, rawDt);
        _camTarget.set(tx, ty, tz);
        _curTarget.lerp(_camTarget, 1 - Math.exp(-10 * rawDt));
        if (Math.abs(camera.fov - 38) > 0.05) {
          camera.fov = THREE.MathUtils.damp(camera.fov, 38, 7, rawDt);
          camera.updateProjectionMatrix();
        }
        camera.lookAt(_curTarget);
      } else if (variant === "directorLot") {
        const camId =
          tlCamClip && tlCamClip.camId !== "custom"
            ? tlCamClip.camId
            : propsRef.current.directorCam;
        if (camId === "orbit360") {
          const spinYaw = livePerf.time * 0.55;
          const dist = isFull ? 4.35 : 3.15;
          const tx = customCast && customCast.length > 0 ? activeWorldX : 0;
          const tz = customCast && customCast.length > 0 ? activeWorldZ : 0;
          const ty = isFull ? 1.15 : 1.48;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, tx + Math.sin(spinYaw) * dist, 6.5, rawDt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, ty + 0.45, 6.5, rawDt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, tz + Math.cos(spinYaw) * dist, 6.5, rawDt);
          _camTarget.set(tx, ty, tz);
          _curTarget.lerp(_camTarget, 1 - Math.exp(-6.5 * rawDt));
          if (Math.abs(camera.fov - 38) > 0.05) {
            camera.fov = THREE.MathUtils.damp(camera.fov, 38, 6, rawDt);
            camera.updateProjectionMatrix();
          }
          camera.lookAt(_curTarget);
        } else {
          const camCfg = DIRECTOR_CAMERAS[camId] ?? DIRECTOR_CAMERAS.closeup;
          const trackActive = customCast && customCast.length > 0 && camId !== "wide" && camId !== "drone";
          const useFullOverview = isFull && camId !== "face" && camId !== "drone";
          const targetPosX =
            camId === "wide" || camId === "drone"
              ? camCfg.pos[0]
              : trackActive
                ? activeWorldX +
                  (camId === "ots"
                    ? activeWorldX <= 0
                      ? 1.85
                      : -1.85
                    : camId === "hero"
                      ? -0.22
                      : camId === "side"
                        ? 1.55
                        : camId === "face"
                          ? 0.04
                          : 0.14)
                : useFullOverview
                  ? 0.06
                  : camCfg.pos[0];
          const targetLookX =
            camId === "wide" || camId === "drone"
              ? camCfg.target[0]
              : trackActive
                ? activeWorldX
                : useFullOverview
                  ? 0.06
                  : camCfg.target[0];
          const fullZ = useFullOverview ? Math.max(camCfg.pos[2], 4.5) : camCfg.pos[2] + (trackActive ? activeWorldZ : 0);
          const fullY = useFullOverview ? 1.32 : camCfg.pos[1];
          const fullTargetY = useFullOverview ? 0.94 : camCfg.target[1];

          camera.position.x = THREE.MathUtils.damp(camera.position.x, targetPosX, 5.5, rawDt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, fullY, 5.5, rawDt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, fullZ, 5.5, rawDt);
          _camTarget.set(targetLookX, fullTargetY, trackActive ? activeWorldZ : camCfg.target[2]);
          _curTarget.lerp(_camTarget, 1 - Math.exp(-5.5 * rawDt));
          const targetFov = useFullOverview ? 39 : camCfg.fov;
          if (Math.abs(camera.fov - targetFov) > 0.05) {
            camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 5.5, rawDt);
            camera.updateProjectionMatrix();
          }
          camera.lookAt(_curTarget);
        }
      } else {
        // Smooth transition between Half-Body & Hands vs Full-Body head-to-toe framing
        const t = livePerf.time;
        const baseX = variant === "toon25d" ? 0.18 : 0;
        const baseY = isFull ? 1.24 : 1.74;
        const baseZ = isFull ? 4.25 : variant === "toon25d" ? 2.62 : 2.36;
        const targetY = isFull ? 1.14 : variant === "toon25d" ? 1.64 : 1.66;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, baseX + Math.sin(t * 0.55) * 0.035, 5.5, rawDt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, baseY + Math.cos(t * 0.7) * 0.018, 5.5, rawDt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, baseZ, 5.5, rawDt);
        _camTarget.set(0, targetY, 0);
        _curTarget.lerp(_camTarget, 1 - Math.exp(-5.5 * rawDt));
        camera.lookAt(_curTarget);
      }

      // Animate embers for Option 2 or Mythic Temple
      if (embers) {
        const t = livePerf.time;
        for (let i = 0; i < emberData.length; i++) {
          const e = emberData[i];
          const y = (e.y + t * e.sp) % 2.4;
          const x = e.x + Math.sin(t * 1.4 + e.ph) * 0.16;
          _pos.set(x, y, e.z);
          _quat.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, t * 2 + e.ph);
          const pulse = e.s * (0.7 + 0.3 * Math.sin(t * 4 + e.ph));
          _scale.setScalar(pulse);
          _mat4.compose(_pos, _quat, _scale);
          embers.setMatrixAt(i, _mat4);
        }
        embers.instanceMatrix.needsUpdate = true;
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointercancel", onPointerUp);
      renderer.domElement.removeEventListener("wheel", onWheel);
      renderer.domElement.removeEventListener("contextmenu", onCtxMenu);
      renderer.domElement.removeEventListener("webglcontextlost", onLost);
      renderer.domElement.removeEventListener("webglcontextrestored", onRestored);
      onCanvasReady?.(null);
      for (const h of extrasHandlesRef.current) {
        h.dispose();
      }
      extrasHandlesRef.current = [];
      extrasGroupRef.current = null;
      for (const c of customCastHandlesRef.current) {
        c.handle.dispose();
      }
      customCastHandlesRef.current = [];
      customCastGroupRef.current = null;
      shadowGeoMatRef.current = null;
      defaultShadowsRef.current = [];
      partnerActorRef.current = null;
      if (customBgTexRef.current) {
        customBgTexRef.current.dispose();
        customBgTexRef.current = null;
      }
      if (bgVideoElRef.current) {
        bgVideoElRef.current.pause();
        bgVideoElRef.current.src = "";
        bgVideoElRef.current = null;
      }
      if (screenTexRef.current) {
        screenTexRef.current.dispose();
        screenTexRef.current = null;
      }
      if (screenVideoElRef.current) {
        screenVideoElRef.current.pause();
        screenVideoElRef.current.src = "";
        screenVideoElRef.current = null;
      }
      greenBoardRef.current = null;
      defaultFogRef.current = null;
      stageSceneryRef.current = [];
      sceneRef.current = null;
      defaultBgRef.current = null;
      mainActor.dispose();
      partnerActor?.dispose();
      for (const d of stageDisposables) d.dispose();
      renderer.dispose();
      glbHostRef.current = null;
      builtInActorRef.current = null;
    };
  }, [variant, directorLook, stageSet, onCanvasReady]);

  // Dynamically sync custom multi-actor Director Cast without restarting WebGL
  const castSignature = directorCast
    ? directorCast.map((c) => `${c.slotId}:${JSON.stringify(c.palette)}`).join("|")
    : "";

  useEffect(() => {
    const group = customCastGroupRef.current;
    const builtIn = builtInActorRef.current;
    const partner = partnerActorRef.current;
    const shadowPack = shadowGeoMatRef.current;
    if (!group || !builtIn || !shadowPack) return;

    for (const c of customCastHandlesRef.current) {
      group.remove(c.handle.root);
      group.remove(c.shadow);
      c.handle.dispose();
    }
    customCastHandlesRef.current = [];

    if (!directorCast || directorCast.length === 0) {
      builtIn.root.visible = !customGlbUrl;
      if (partner) partner.root.visible = true;
      for (const s of defaultShadowsRef.current) s.visible = true;
      return;
    }

    builtIn.root.visible = false;
    if (partner) partner.root.visible = false;
    for (const s of defaultShadowsRef.current) s.visible = false;

    const renderKind = renderKindRef.current;
    for (const spec of directorCast) {
      const handle = buildSculptedActor(renderKind, spec.palette, maxAnisoRef.current);
      const rt = liveStageMove.positions.get(spec.slotId);
      handle.root.position.set(rt ? rt.x : spec.x, 0, rt ? rt.z : spec.z);
      handle.root.rotation.y = rt ? rt.facing : spec.facing;
      group.add(handle.root);

      const shadow = new THREE.Mesh(shadowPack.geo, shadowPack.mat);
      shadow.rotation.x = -Math.PI / 2;
      shadow.position.set(rt ? rt.x : spec.x, 0.01, rt ? rt.z : spec.z);
      group.add(shadow);

      customCastHandlesRef.current.push({ slotId: spec.slotId, handle, shadow });
    }
  }, [castSignature, variant, directorLook, stageSet, customGlbUrl]);

  // Load custom .glb avatar into Option 1 or Option 4 whenever user drops one
  useEffect(() => {
    const host = glbHostRef.current;
    const builtIn = builtInActorRef.current;
    if (!host || !builtIn) return;
    if (variant !== "comedy3d" && variant !== "directorLot") return;

    while (host.children.length > 0) {
      host.remove(host.children[0]);
    }
    glbMorphMeshesRef.current = [];
    glbHeadBoneRef.current = null;

    if (!customGlbUrl) {
      const hasCustomCast = Boolean(directorCast && directorCast.length > 0);
      builtIn.root.visible = !hasCustomCast;
      return;
    }

    let cancelled = false;
    const loader = new GLTFLoader();
    loader.load(
      customGlbUrl,
      (gltf) => {
        if (cancelled) return;
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);
        const h = Math.max(0.1, size.y);
        const s = 2.15 / h;
        model.scale.setScalar(s);
        model.position.set(-center.x * s, -box.min.y * s, -center.z * s);

        const morphMeshes: THREE.Mesh[] = [];
        let headBone: THREE.Object3D | null = null;
        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            if (obj.morphTargetDictionary && obj.morphTargetInfluences) {
              morphMeshes.push(obj);
            }
          }
          if (!headBone && /head/i.test(obj.name) && !(obj instanceof THREE.Mesh)) {
            headBone = obj;
          }
        });
        glbMorphMeshesRef.current = morphMeshes;
        glbHeadBoneRef.current = headBone;
        host.add(model);
        builtIn.root.visible = false;
      },
      undefined,
      () => {
        builtIn.root.visible = true;
      },
    );

    return () => {
      cancelled = true;
    };
  }, [customGlbUrl, castSignature, variant, directorLook, stageSet]);

  // Dynamically update user-added 3D props, animals, and co-star characters without recreating WebGL context!
  useEffect(() => {
    const group = extrasGroupRef.current;
    if (!group) return;

    for (const h of extrasHandlesRef.current) {
      group.remove(h.root);
      h.dispose();
    }
    extrasHandlesRef.current = [];

    const renderKind = renderKindRef.current;
    const isToon = renderKind === "toon25d" || renderKind === "directorToon";
    const slotCounts: Record<string, number> = { left: 0, center: 0, right: 0 };

    for (const propItem of stageProps) {
      const idx = slotCounts[propItem.slot] ?? 0;
      slotCounts[propItem.slot] = idx + 1;
      const built = buildStageProp(propItem, idx, isToon);
      group.add(built.root);
      extrasHandlesRef.current.push(built);
    }

    const castCounts: Record<string, number> = { left: 0, right: 0 };
    for (const castItem of stageCast) {
      const idx = castCounts[castItem.slot] ?? 0;
      castCounts[castItem.slot] = idx + 1;
      const built = buildStageCastMember(castItem, idx, renderKind, maxAnisoRef.current);
      group.add(built.root);
      extrasHandlesRef.current.push(built);
    }
  }, [stageProps, stageCast, variant, directorLook, stageSet]);

  // Dynamically swap Full Green Screen, Physical Green Screen Board + Uploaded Screen Media / BG without restarting WebGL
  useEffect(() => {
    const scene = sceneRef.current;
    const board = greenBoardRef.current;
    if (!scene) return;

    if (customBgTexRef.current) {
      customBgTexRef.current.dispose();
      customBgTexRef.current = null;
    }
    if (bgVideoElRef.current) {
      bgVideoElRef.current.pause();
      bgVideoElRef.current.src = "";
      bgVideoElRef.current = null;
    }
    if (screenTexRef.current) {
      screenTexRef.current.dispose();
      screenTexRef.current = null;
    }
    if (screenVideoElRef.current) {
      screenVideoElRef.current.pause();
      screenVideoElRef.current.src = "";
      screenVideoElRef.current = null;
    }

    const loadTex = (
      url: string,
      kind: "image" | "video",
      onTex: (tex: THREE.Texture, vid?: HTMLVideoElement) => void,
    ): (() => void) => {
      let cancelled = false;
      if (kind === "video") {
        const vid = document.createElement("video");
        vid.src = url;
        vid.loop = true;
        vid.muted = true;
        vid.playsInline = true;
        vid.crossOrigin = "anonymous";
        const vtex = new THREE.VideoTexture(vid);
        vtex.colorSpace = THREE.SRGBColorSpace;
        vtex.minFilter = THREE.LinearFilter;
        vtex.magFilter = THREE.LinearFilter;
        onTex(vtex, vid);
        vid.play().catch(() => {});
        return () => {
          cancelled = true;
          vid.pause();
          vid.src = "";
        };
      }
      const loader = new THREE.TextureLoader();
      loader.load(url, (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        onTex(tex);
      });
      return () => {
        cancelled = true;
      };
    };

    const cleanups: Array<() => void> = [];

    if (greenScreenMode === "full") {
      if (board) board.group.visible = false;
      scene.fog = null;
      for (const obj of stageSceneryRef.current) obj.visible = false;
      if (screenMediaUrl) {
        cleanups.push(
          loadTex(screenMediaUrl, screenMediaKind, (tex, vid) => {
            screenTexRef.current = tex;
            if (vid) screenVideoElRef.current = vid;
            scene.background = tex;
          }),
        );
      } else {
        scene.background = new THREE.Color("#00b140");
      }
      return () => cleanups.forEach((fn) => fn());
    }

    // Standard stage room visible (both for "off" and "board" mode!)
    scene.fog = defaultFogRef.current;
    for (const obj of stageSceneryRef.current) obj.visible = true;

    if (customBgUrl) {
      cleanups.push(
        loadTex(customBgUrl, customBgKind, (tex, vid) => {
          customBgTexRef.current = tex;
          if (vid) bgVideoElRef.current = vid;
          scene.background = tex;
        }),
      );
    } else {
      scene.background = defaultBgRef.current;
    }

    if (board) {
      if (greenScreenMode === "board") {
        board.group.visible = true;
        if (screenMediaUrl) {
          board.screenMat.color.set("#ffffff");
          cleanups.push(
            loadTex(screenMediaUrl, screenMediaKind, (tex, vid) => {
              screenTexRef.current = tex;
              if (vid) screenVideoElRef.current = vid;
              board.screenMat.map = tex;
              board.screenMat.needsUpdate = true;
            }),
          );
        } else {
          board.screenMat.map = null;
          board.screenMat.color.set("#00b140");
          board.screenMat.needsUpdate = true;
        }
      } else {
        board.group.visible = false;
      }
    }

    return () => cleanups.forEach((fn) => fn());
  }, [greenScreenMode, screenMediaUrl, screenMediaKind, customBgUrl, customBgKind, variant, directorLook, stageSet]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#0e1017]">
      <div ref={mountRef} className="h-full w-full" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0e1017] text-xs text-slate-300">
          Restoring 3D viewport…
        </div>
      )}
    </div>
  );
}
