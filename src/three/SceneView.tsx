import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import { Maximize2, Minimize2 } from "lucide-react";
import { useStore, sceneEnd } from "../store";
import { usePlayback } from "../playback";
import { worldById, WorldEnvironment, type WorldDef } from "./Worlds";
import { CharacterModel } from "./CharacterModel";
import { installPointerUp, liveWalkingCharId, runtime, setLiveWalkingCharId, setPending } from "./runtime";
import { FootageScreen } from "./FootageScreen";
import { CaptionLayer } from "./CaptionLayer";
import { speakBrowser, stopSpeaking } from "../twod/speech2d";
import { convertImageTo3D } from "./imageTo3D";
import { getGlbClone } from "./glbStore";
import { Arrow3DMesh, EnergyFlowMesh, SolarCellMesh } from "./ExplainerProps";
import { CinematicEffects } from "./CinematicEffects";
import type { Shape } from "../lib/types";
import { roomSync } from "../sync/roomSync";
import { ViewportErrorBoundary } from "../ui/ViewportErrorBoundary";

let activeOrbitControls: any = null;
let activeCamera: THREE.Camera | null = null;

/** Snapshots the live viewport camera position & OrbitControls target for Camera Keyframes. */
export function snapshotCameraPose(): { pos: [number, number, number]; target: [number, number, number] } {
  const cam = activeCamera;
  const ctrl = activeOrbitControls;
  const pos: [number, number, number] = cam
    ? [Math.round(cam.position.x * 100) / 100, Math.round(cam.position.y * 100) / 100, Math.round(cam.position.z * 100) / 100]
    : [0, 2.6, 9.5];
  const target: [number, number, number] = ctrl?.target
    ? [Math.round(ctrl.target.x * 100) / 100, Math.round(ctrl.target.y * 100) / 100, Math.round(ctrl.target.z * 100) / 100]
    : [0, 1, 0];
  return { pos, target };
}

const smooth01 = (t: number) => {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
};

/** Applies camera presets AND smoothly interpolates Camera Keyframe Rails during playback/scrubbing. */
function CameraRig() {
  const cmd = useStore((s) => s.camCmd);
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls);
  const lastEvalTimeRef = useRef<number>(-1);

  useEffect(() => {
    activeCamera = camera;
  }, [camera]);

  useEffect(() => {
    if (!cmd.nonce) return;
    try {
      const st = useStore.getState();
      let pos: [number, number, number] = [0, 2.6, 9.5];
      let target: [number, number, number] = [0, 1, 0];
      switch (cmd.preset) {
        case "close":
          pos = [0, 1.7, 3.2];
          target = [0, 1.25, 0];
          break;
        case "low":
          pos = [0, 0.5, 4.5];
          target = [0, 1.1, 0];
          break;
        case "top":
          pos = [0, 11, 0.01];
          target = [0, 0, 0];
          break;
        case "side":
          pos = [7, 1.8, 0];
          target = [0, 1, 0];
          break;
        case "follow": {
          const c = st.characters.find((x) => x.id === st.selectedCharId);
          if (c) {
            pos = [c.position[0], 1.6, c.position[2] + 3.6];
            target = [c.position[0], 1.1, c.position[2]];
          }
          break;
        }
        default:
          break;
      }
      if (camera && typeof camera.position?.set === "function") {
        camera.position.set(pos[0], pos[1], pos[2]);
      }
      const ctrl = activeOrbitControls || controls;
      if (ctrl && ctrl.target && typeof ctrl.target.set === "function") {
        ctrl.target.set(target[0], target[1], target[2]);
        ctrl.update?.();
      } else if (camera && typeof camera.lookAt === "function") {
        camera.lookAt(target[0], target[1], target[2]);
      }
      roomSync.broadcastFullState();
    } catch (err) {
      console.warn("CameraRig update error:", err);
    }
  }, [cmd.nonce, camera, controls, cmd.preset]);

  // Smooth Camera Keyframe Rail Evaluation
  useFrame(() => {
    const kfs = useStore.getState().cameraKeyframes;
    if (!kfs || kfs.length === 0) return;

    const pb = usePlayback.getState();
    const t = pb.time;
    const timeChanged = Math.abs(lastEvalTimeRef.current - t) > 0.0001;
    if (!pb.playing && !timeChanged) return;
    lastEvalTimeRef.current = t;

    const sorted = [...kfs].sort((a, b) => a.time - b.time);
    let pos: [number, number, number] = sorted[0].pos;
    let target: [number, number, number] = sorted[0].target;

    if (t <= sorted[0].time) {
      pos = sorted[0].pos;
      target = sorted[0].target;
    } else if (t >= sorted[sorted.length - 1].time) {
      const last = sorted[sorted.length - 1];
      pos = last.pos;
      target = last.target;
    } else {
      for (let i = 0; i < sorted.length - 1; i++) {
        const a = sorted[i];
        const b = sorted[i + 1];
        if (t >= a.time && t <= b.time) {
          const span = Math.max(0.001, b.time - a.time);
          const f = smooth01((t - a.time) / span);
          pos = [
            a.pos[0] + (b.pos[0] - a.pos[0]) * f,
            a.pos[1] + (b.pos[1] - a.pos[1]) * f,
            a.pos[2] + (b.pos[2] - a.pos[2]) * f,
          ];
          target = [
            a.target[0] + (b.target[0] - a.target[0]) * f,
            a.target[1] + (b.target[1] - a.target[1]) * f,
            a.target[2] + (b.target[2] - a.target[2]) * f,
          ];
          break;
        }
      }
    }

    camera.position.set(pos[0], pos[1], pos[2]);
    const ctrl = activeOrbitControls || controls;
    if (ctrl && ctrl.target && typeof ctrl.target.set === "function") {
      ctrl.target.set(target[0], target[1], target[2]);
      ctrl.update?.();
    } else {
      camera.lookAt(target[0], target[1], target[2]);
    }
  });

  return null;
}

const spoken3DClips = new Set<string>();

/** Advances the timeline clock while playing. */
function PlaybackDriver() {
  useFrame((_, dt) => {
    const p = usePlayback.getState();
    if (!p.playing) {
      if (spoken3DClips.size > 0) {
        stopSpeaking();
        spoken3DClips.clear();
      }
      roomSync.broadcastPlayback(p.time, false);
      return;
    }
    const st = useStore.getState();
    const end = sceneEnd(st.clips, st.captions, st.cameraKeyframes) + (p.rec === "recording" ? 0.6 : 0);
    let t = p.time + Math.min(dt, 0.1);
    if (t >= end) {
      stopSpeaking();
      spoken3DClips.clear();
      if (p.loop && p.rec !== "recording") {
        t = 0;
      } else {
        t = end;
        usePlayback.setState({ playing: false, time: t });
        roomSync.broadcastPlayback(t, false);
        return;
      }
    }

    // Live 3D speech synthesis for speech bubbles
    for (const c of st.clips) {
      if (c.say && c.say.trim() && t >= c.start && t < c.start + c.duration) {
        if (!spoken3DClips.has(c.id)) {
          spoken3DClips.add(c.id);
          const ch = st.characters.find((char) => char.id === c.characterId);
          speakBrowser(c.say, {
            preset: ch?.voicePreset,
            pitch: ch?.voicePitch,
            rate: ch?.voiceRate,
            voiceURI: ch?.voiceURI,
            expression: c.expression,
          });
        }
      }
    }

    usePlayback.setState({ time: t });
    roomSync.broadcastPlayback(t, true);
  });
  return null;
}

function Lights({ world }: { world: WorldDef }) {
  return (
    <>
      <ambientLight intensity={world.ambient} />
      <hemisphereLight args={[world.skyTop, world.ground, world.ambient * 0.6]} />
      <directionalLight
        position={world.sunPos}
        intensity={world.sun}
        color={world.sunColor}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-30}
        shadow-camera-right={30}
        shadow-camera-top={30}
        shadow-camera-bottom={-30}
        shadow-camera-far={400}
        shadow-bias={-0.0008}
      />
    </>
  );
}

function ShapeItem({ shape, selected, editable }: { shape: Shape; selected: boolean; editable: boolean }) {
  const group = useRef<THREE.Group>(null!);
  const [customMesh, setCustomMesh] = useState<THREE.Mesh | THREE.Group | null>(null);
  const selectShape = useStore((s) => s.selectShape);
  const patchShape = useStore((s) => s.patchShape);
  const gizmo = useStore((s) => s.gizmo);

  useEffect(() => {
    if (shape.type === "custom-3d" && shape.imageData) {
      let cancelled = false;
      convertImageTo3D(shape.imageData, {
        mode: shape.customMode || "extrude",
        depth: shape.depth || 0.25,
        bevel: shape.bevel || 0.02,
      })
        .then(({ mesh }) => {
          if (!cancelled) setCustomMesh(mesh);
        })
        .catch((e) => console.warn("Custom 3D model render error:", e));
      return () => {
        cancelled = true;
      };
    } else {
      setCustomMesh(null);
    }
  }, [shape.type, shape.imageData, shape.customMode, shape.depth, shape.bevel]);

  const geo = useMemo(() => {
    switch (shape.type) {
      case "box":
        return new THREE.BoxGeometry(1, 1, 1);
      case "sphere":
        return new THREE.SphereGeometry(0.5, 32, 24);
      case "cylinder":
        return new THREE.CylinderGeometry(0.5, 0.5, 1, 32);
      case "cone":
        return new THREE.ConeGeometry(0.5, 1, 32);
      case "torus":
        return new THREE.TorusGeometry(0.4, 0.14, 16, 48);
      case "pyramid":
        return new THREE.ConeGeometry(0.6, 1, 4);
      case "capsule":
        return new THREE.CapsuleGeometry(0.3, 0.6, 8, 16);
      case "plane":
        return new THREE.BoxGeometry(1, 0.04, 1);
      default:
        return null;
    }
  }, [shape.type]);

  const glbClone = useMemo(() => {
    if (shape.type === "glb-model" && shape.glbId) {
      return getGlbClone(shape.glbId);
    }
    return null;
  }, [shape.type, shape.glbId]);

  const mat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: shape.color || "#38bdf8",
        emissive: shape.emissive ? (shape.glowColor || shape.color || "#38bdf8") : "#000000",
        emissiveIntensity: shape.emissive ? (shape.emissiveIntensity ?? 1.5) : 0,
        roughness: 0.35,
        metalness: 0.15,
        toneMapped: !shape.emissive,
      }),
    [shape.color, shape.emissive, shape.glowColor, shape.emissiveIntensity],
  );

  return (
    <>
      <group
        ref={group}
        position={shape.position}
        rotation={shape.rotation}
        scale={shape.scale}
        onPointerDown={(e) => {
          e.stopPropagation();
          setPending(e, () => selectShape(shape.id));
        }}
      >
        {shape.type === "custom-3d" && customMesh ? (
          <primitive object={customMesh} />
        ) : shape.type === "glb-model" && glbClone ? (
          <primitive object={glbClone} />
        ) : shape.type === "energy-flow" ? (
          <EnergyFlowMesh color={shape.color || "#38bdf8"} intensity={shape.emissiveIntensity ?? 1.8} />
        ) : shape.type === "arrow-3d" ? (
          <Arrow3DMesh color={shape.color || "#facc15"} emissive={shape.emissive !== false} intensity={shape.emissiveIntensity ?? 1.6} />
        ) : shape.type === "solar-cell" ? (
          <SolarCellMesh color={shape.color || "#1d4ed8"} intensity={shape.emissiveIntensity ?? 1.6} />
        ) : geo ? (
          <mesh geometry={geo} material={mat} castShadow receiveShadow />
        ) : null}
      </group>
      {selected && editable && (
        <TransformControls
          object={group}
          mode={gizmo}
          onMouseUp={() => {
            const g = group.current;
            if (!g) return;
            patchShape(shape.id, {
              position: [g.position.x, g.position.y, g.position.z],
              rotation: [g.rotation.x, g.rotation.y, g.rotation.z],
              scale: [g.scale.x, g.scale.y, g.scale.z],
            });
          }}
        />
      )}
    </>
  );
}

/** Interactive WASD / Arrow Key controller for moving characters in 3D Film mode. */
function WASDWalkingController() {
  const selectedCharId = useStore((s) => s.selectedCharId);
  const patchCharacter = useStore((s) => s.patchCharacter);
  const keysDown = useRef(new Set<string>());
  const camera = useThree((s) => s.camera);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      const k = e.code.toLowerCase();
      if (["keyw", "keys", "keya", "keyd", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        keysDown.current.add(k);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysDown.current.delete(e.code.toLowerCase());
    };
    const onBlur = () => {
      keysDown.current.clear();
      setLiveWalkingCharId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      keysDown.current.clear();
      setLiveWalkingCharId(null);
    };
  }, []);

  useFrame((_, dt) => {
    if (!selectedCharId || keysDown.current.size === 0) {
      if (liveWalkingCharId === selectedCharId) {
        setLiveWalkingCharId(null);
      }
      return;
    }

    const st = useStore.getState();
    const ch = st.characters.find((c) => c.id === selectedCharId);
    if (!ch) return;

    let fwd = 0;
    let right = 0;
    const kd = keysDown.current;
    if (kd.has("keyw") || kd.has("arrowup")) fwd += 1;
    if (kd.has("keys") || kd.has("arrowdown")) fwd -= 1;
    if (kd.has("keyd") || kd.has("arrowright")) right += 1;
    if (kd.has("keya") || kd.has("arrowleft")) right -= 1;

    if (fwd === 0 && right === 0) {
      setLiveWalkingCharId(null);
      return;
    }

    setLiveWalkingCharId(selectedCharId);

    const camEuler = new THREE.Euler().setFromQuaternion(camera.quaternion, "YXZ");
    const camYaw = camEuler.y;

    const inputAngle = Math.atan2(right, fwd);
    const moveAngle = camYaw + inputAngle;

    const speed = 2.4 * dt;
    const dx = Math.sin(moveAngle) * speed;
    const dz = Math.cos(moveAngle) * speed;

    const newX = ch.position[0] + dx;
    const newZ = ch.position[2] + dz;

    patchCharacter(selectedCharId, {
      position: [newX, ch.position[1], newZ],
      rotationY: moveAngle,
    });
  });

  return null;
}

function Scene() {
  const world = worldById(useStore((s) => s.worldId));
  const characters = useStore((s) => s.characters);
  const selectedCharId = useStore((s) => s.selectedCharId);
  const shapes = useStore((s) => s.shapes);
  const selectedShapeId = useStore((s) => s.selectedShapeId);

  useEffect(() => installPointerUp(), []);

  return (
    <>
      <color attach="background" args={[world.skyBottom]} />
      <WorldEnvironment key={world.id} world={world} />
      <Lights world={world} />
      {characters.map((ch) => (
        <CharacterModel key={ch.id} ch={ch} selected={ch.id === selectedCharId} editable />
      ))}
      {shapes.map((s) => (
        <ShapeItem key={s.id} shape={s} selected={s.id === selectedShapeId} editable />
      ))}
      <WASDWalkingController />
      <FootageScreen />
      <CaptionLayer />
      <CameraRig />
      <PlaybackDriver />
      <OrbitControls
        ref={(el: any) => { activeOrbitControls = el; }}
        makeDefault
        enableDamping
        dampingFactor={0.12}
        target={[0, 1, 0]}
        maxPolarAngle={Math.PI * 0.495}
        minDistance={1}
        maxDistance={500}
      />
      <CinematicEffects />
    </>
  );
}

export function fitAspect(boxW: number, boxH: number, ratio: number) {
  if (boxW <= 0 || boxH <= 0) return { w: 0, h: 0 };
  if (boxW / boxH > ratio) return { w: boxH * ratio, h: boxH };
  return { w: boxW, h: boxW / ratio };
}

function FilmShadingStrip({
  isFullscreen,
  onToggleFullscreen,
}: {
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}) {
  const shading = useStore((s) => s.shading);
  const setShading = useStore((s) => s.setShading);
  const xrayOpacity = useStore((s) => s.xrayOpacity);
  const setXrayOpacity = useStore((s) => s.setXrayOpacity);
  const bloomEnabled = useStore((s) => s.bloomEnabled);
  const setBloomEnabled = useStore((s) => s.setBloomEnabled);
  const hdriEnabled = useStore((s) => s.hdriEnabled);
  const setHdriEnabled = useStore((s) => s.setHdriEnabled);
  const setCamPreset = useStore((s) => s.setCamPreset);

  return (
    <div className="pointer-events-auto absolute right-2 top-2 flex flex-wrap items-center gap-1.5 rounded-lg bg-black/75 p-1 backdrop-blur border border-white/10 shadow-xl z-20">
      <div className="flex items-center gap-0.5 rounded-md bg-white/5 p-0.5">
        <button
          onClick={() => setShading("wireframe")}
          title="Wireframe View"
          className={`flex h-6 w-6 items-center justify-center rounded text-xs transition ${
            shading === "wireframe" ? "bg-amber-400 text-black font-bold shadow" : "text-slate-300 hover:bg-white/10"
          }`}
        >
          🌐
        </button>
        <button
          onClick={() => setShading("solid")}
          title="Solid View"
          className={`flex h-6 w-6 items-center justify-center rounded text-xs transition ${
            shading === "solid" ? "bg-amber-400 text-black font-bold shadow" : "text-slate-300 hover:bg-white/10"
          }`}
        >
          ⚪
        </button>
        <button
          onClick={() => setShading("material")}
          title="Material Preview"
          className={`flex h-6 w-6 items-center justify-center rounded text-xs transition ${
            shading === "material" ? "bg-amber-400 text-black font-bold shadow" : "text-slate-300 hover:bg-white/10"
          }`}
        >
          🎨
        </button>
        <button
          onClick={() => setShading(shading === "xray" ? "material" : "xray")}
          title="Zack D. X-Ray & Cutaway"
          className={`flex h-6 px-1.5 items-center gap-1 rounded text-xs transition font-semibold ${
            shading === "xray" ? "bg-cyan-400 text-black shadow animate-pulse" : "text-cyan-200 hover:bg-cyan-500/20"
          }`}
        >
          <span>🩻</span>
          <span className="text-[10px]">X-Ray</span>
        </button>
      </div>

      {shading === "xray" && (
        <div className="flex items-center gap-1.5 px-1 border-l border-white/10">
          <span className="text-[10px] text-cyan-300 font-medium">Cutaway</span>
          <input
            type="range"
            min={0.1}
            max={0.8}
            step={0.05}
            value={xrayOpacity}
            onChange={(e) => setXrayOpacity(parseFloat(e.target.value))}
            className="w-14 h-1 accent-cyan-400 bg-white/20 rounded cursor-pointer"
            title={`Cutaway opacity: ${Math.round(xrayOpacity * 100)}%`}
          />
        </div>
      )}

      <button
        onClick={() => setHdriEnabled(!hdriEnabled)}
        title="Studio HDRI Reflections"
        className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold border transition ${
          hdriEnabled ? "border-sky-400/50 bg-sky-500/20 text-sky-200" : "border-white/10 bg-black/50 text-slate-400"
        }`}
      >
        <span>🌤️</span>
        <span>HDRI</span>
      </button>

      <button
        onClick={() => setBloomEnabled(!bloomEnabled)}
        title="Unreal Bloom Glow Post-Processing"
        className={`flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-bold border transition ${
          bloomEnabled ? "border-fuchsia-400/60 bg-fuchsia-500/25 text-fuchsia-200 shadow" : "border-white/10 bg-black/50 text-slate-400"
        }`}
      >
        <span>✨</span>
        <span>Bloom</span>
      </button>

      <button
        onClick={() => setCamPreset("close")}
        title="Zack D. Macro Camera Glide (Extreme Close-Up)"
        className="flex items-center gap-1 rounded bg-gradient-to-r from-red-500/30 to-amber-500/30 border border-amber-500/40 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:brightness-125"
      >
        <span>🎬</span>
        <span>Macro Glide</span>
      </button>

      <button
        onClick={onToggleFullscreen}
        title={isFullscreen ? "Exit Fullscreen (Esc or F)" : "Fullscreen Theater View (F)"}
        className="flex items-center gap-1 rounded bg-black/60 border border-white/10 px-2 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-white/10 hover:text-white transition"
      >
        {isFullscreen ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
        <span>{isFullscreen ? "Exit" : "Full Screen"}</span>
      </button>
    </div>
  );
}

export function SceneView() {
  const aspect = useStore((s) => s.aspect);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void wrapRef.current?.requestFullscreen?.();
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea") return;
      if (e.key === "f" || e.key === "F") {
        if (!e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          toggleFullscreen();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ratio = aspect === "16:9" ? 16 / 9 : aspect === "9:16" ? 9 / 16 : 1;
  const availW = isFullscreen ? box.w : box.w - 24;
  const availH = isFullscreen ? box.h : box.h - 24;
  const { w, h } = fitAspect(availW, availH, ratio);

  return (
    <div
      ref={wrapRef}
      className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden transition-colors ${
        isFullscreen ? "bg-black p-0" : "bg-[#06070b]"
      }`}
    >
      <div
        className={`relative overflow-hidden shadow-2xl transition-all ${
          isFullscreen ? "rounded-none" : "rounded-md ring-1 ring-white/10"
        }`}
        style={{ width: w || "100%", height: h || "100%" }}
      >
        {w > 0 && (
          <ViewportErrorBoundary label="Film · 3D">
            <Canvas
              shadows
              dpr={[1, 2]}
              gl={{ preserveDrawingBuffer: true, antialias: true }}
              camera={{ position: [0, 2.6, 9.5], fov: 40, near: 0.1, far: 1500 }}
              onCreated={({ gl }) => {
                runtime.canvas = gl.domElement;
              }}
            >
              <Scene />
            </Canvas>
          </ViewportErrorBoundary>
        )}
        <div className="pointer-events-none absolute left-2 top-2 flex gap-1.5">
          <span className="rounded bg-black/60 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-slate-200">{aspect}</span>
          <span className="rounded bg-cyan-500/80 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-black">FILM</span>
        </div>
        {!isFullscreen && (
          <div className="pointer-events-none absolute bottom-2 left-2 hidden items-center gap-2 rounded bg-black/75 px-2.5 py-1 text-[10.5px] font-medium text-slate-300 backdrop-blur-md border border-white/10 sm:flex shadow-lg">
            <span className="text-cyan-400 font-bold">🕹️ WASD / Arrows:</span> Walk selected character
            <span className="text-slate-600">|</span>
            <span className="text-amber-400 font-bold">G / R / S:</span> Move / Rotate / Scale
            <span className="text-slate-600">|</span>
            <span className="text-slate-400 font-bold">F:</span> Fullscreen
          </div>
        )}
        <FilmShadingStrip isFullscreen={isFullscreen} onToggleFullscreen={toggleFullscreen} />
      </div>
    </div>

  );
}
