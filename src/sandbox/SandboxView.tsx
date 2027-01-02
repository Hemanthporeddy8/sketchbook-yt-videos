import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls, TransformControls } from "@react-three/drei";
import * as THREE from "three";
import { Film, Grid3X3, SkipBack, SkipForward, Square } from "lucide-react";
import { useSandbox, PLAYER_CONFIG, type SActor, type SObject } from "./sandboxStore";
import { ViewportErrorBoundary } from "../ui/ViewportErrorBoundary";
import { ASSET_MAP, getProto } from "./assets";
import {
  ensureWalker,
  enterOrExit,
  flushAll,
  grabObject,
  keys,
  nearestGrabbable,
  objectPose,
  poseOf,
  releaseHeld,
  RUN_CYCLE,
  RUN_SPEED,
  sim,
  stepLoose,
  surfaceAt,
  updateSim,
  WALK_CYCLE,
  WALK_SPEED,
  type Landed,
} from "./sim";
import { cam, lookDir, moveVec, type CamMode } from "./camera";
import { locoPose } from "./locomotion";
import { applyFaceToRig, applyXrayMode, blendPose, buildRig } from "../three/rigs";
import { faceForActor } from "./actions";
import { beginTalk, chooseTalk, endTalk, nearestNpc, script, testPerform, tickScripts } from "./scripts";
import { evalStoryCamera, jumpToBeat, startStory, stopStory, storyRuntime, tickStory } from "./storyDirector";
import { isSoftwareWebGL, SandboxLightingPipeline, SandboxWorldStage } from "./SandboxWorld";
import { installPointerUp, runtime, setPending } from "../three/runtime";
import { fitAspect } from "../three/SceneView";
import { useStore } from "../store";

/* Sandbox 3D workspace: real 3D terrain, PBR atmosphere, interactive play, and Story Director. */

let activeSandboxOrbit: any = null;

const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
const RUN_MID = (WALK_SPEED + RUN_SPEED) / 2;
const CAM_ORDER: CamMode[] = ["orbit", "fly", "third", "first"];

// Pre-allocated scratch vectors to avoid per-frame allocations inside useFrame
const _storyPos = new THREE.Vector3();
const _storyTarget = new THREE.Vector3();
const _smoothTarget = new THREE.Vector3(0, 1.2, 0);
const _look = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveV = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, "YXZ");

const refs = new Map<string, THREE.Object3D>();
const ghostState = { on: false, x: 0, z: 0, cell: [0, 0, 0] as [number, number, number] };
const cellOf = (p: THREE.Vector3, n: THREE.Vector3): [number, number, number] => {
  const t = p.clone().add(n.clone().multiplyScalar(0.5));
  return [Math.floor(t.x), Math.floor(t.y), Math.floor(t.z)];
};
const keyOf = (c: [number, number, number]) => `${c[0]},${c[1]},${c[2]}`;
const lerp3 = (a: number, b: number, t: number) => a + (b - a) * t;

const snapCoord = (v: number, snap: number) => (snap > 0 ? Math.round(v / snap) * snap : v);

function placeAsset(x: number, z: number, hintY: number) {
  const st = useSandbox.getState();
  const sx = snapCoord(x, st.env.snapGrid);
  const sz = snapCoord(z, st.env.snapGrid);
  const s = surfaceAt(sx, sz, hintY, { objs: st.objects, blocks: st.blocks, t: sim.t }, null);
  st.addObject(st.assetId, [sx, s.y, sz], st.ghostYaw);
}

/** Saves poses of things that moved on their own (landed items, vehicles) back into the store. */
function commitLanded(list: Landed[]) {
  if (!list.length) return;
  const s = useSandbox.getState();
  for (const l of list) s.patchObject(l.id, { position: [l.pose.x, l.pose.y, l.pose.z], rotationY: l.pose.yaw });
}

function playerWalker() {
  const pid = useSandbox.getState().playerId;
  return pid ? sim.walkers.get(pid) : undefined;
}

/** Where the camera should look: the player, or the vehicle they're driving. */
function focusPoint(): { x: number; y: number; z: number; yaw: number } {
  const w = playerWalker();
  if (!w) return { x: 0, y: 0, z: 0, yaw: 0 };
  const L = w.inVehicle ? sim.live.get(w.inVehicle) : undefined;
  return L ? { x: L.x, y: L.y, z: L.z, yaw: L.yaw } : { x: w.x, y: w.y, z: w.z, yaw: w.yaw };
}

function makeInstance(assetId: string, color?: string): THREE.Group {
  const inst = getProto(assetId).proto.clone(true);
  inst.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      const m = (c.material as THREE.Material).clone();
      if (color && "color" in m) {
        (m as THREE.MeshStandardMaterial).color.set(color);
      }
      c.material = m;
      c.userData.__origMat = m;
    }
  });
  return inst;
}

function ObjectView({ o, selected, editable }: { o: SObject; selected: boolean; editable: boolean }) {
  const gRef = useRef<THREE.Group>(null!);
  const inst = useMemo(() => makeInstance(o.assetId, o.color), [o.assetId, o.color]);
  const outline = useMemo(() => {
    const { min, max } = getProto(o.assetId);
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(max.x - min.x + 0.05, max.y - min.y + 0.05, max.z - min.z + 0.05));
    geo.translate((min.x + max.x) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2);
    return new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xfacc15 }));
  }, [o.assetId]);

  const solidMat = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#cbd5e1", roughness: 0.78, metalness: 0.05 }),
    [],
  );
  const xrayMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#38bdf8",
        emissive: "#0284c7",
        emissiveIntensity: 0.25,
        roughness: 0.25,
        metalness: 0.1,
        transparent: true,
        opacity: 0.4,
        depthWrite: false,
      }),
    [],
  );

  useEffect(() => {
    return () => {
      solidMat.dispose();
      xrayMat.dispose();
    };
  }, [solidMat, xrayMat]);

  const gizmo = useSandbox((s) => s.gizmo);
  const shading = useSandbox((s) => s.shading);
  const xrayOpacity = useSandbox((s) => s.xrayOpacity);
  const snapGrid = useSandbox((s) => s.env.snapGrid);

  useEffect(() => {
    xrayMat.opacity = Math.max(0.08, Math.min(0.85, xrayOpacity));
    inst.traverse((c) => {
      if (!(c instanceof THREE.Mesh)) return;
      const orig = (c.userData.__origMat as THREE.Material) || c.material;
      if (shading === "solid") {
        c.material = solidMat;
      } else if (shading === "xray") {
        c.material = xrayMat;
      } else {
        c.material = orig;
        if ("wireframe" in orig) {
          (orig as THREE.MeshStandardMaterial).wireframe = shading === "wireframe";
          orig.needsUpdate = true;
        }
      }
    });
  }, [inst, shading, xrayOpacity, solidMat, xrayMat]);

  useLayoutEffect(() => {
    refs.set(o.id, gRef.current);
    const sc = o.scale ?? [1, 1, 1];
    gRef.current.scale.set(sc[0], sc[1], sc[2]);
    return () => {
      refs.delete(o.id);
    };
  }, [o.id, o.scale]);

  return (
    <>
      <group
        ref={gRef}
        onPointerDown={(e) => {
          const st = useSandbox.getState();
          if (st.play || st.storyPlaying || st.tool === "block") return;
          e.stopPropagation();
          const point = e.point.clone();
          setPending(e, (btn) => {
            const s2 = useSandbox.getState();
            if (s2.tool === "asset" && btn === 0) placeAsset(point.x, point.z, point.y + 0.05);
            else if (btn === 0) s2.selectObj(o.id);
          });
        }}
      >
        <primitive object={inst} />
        {selected && <primitive object={outline} />}
      </group>
      {selected && editable && (
        <TransformControls
          object={gRef}
          mode={gizmo}
          translationSnap={snapGrid > 0 ? snapGrid : null}
          onMouseDown={() => {
            useSandbox.getState().beginEdit();
            useSandbox.getState().setEditing(o.id);
          }}
          onMouseUp={() => {
            const g = gRef.current;
            if (!g) return;
            const cur = objectPose(o, sim.t);
            const base: [number, number, number] = [
              g.position.x - (cur.x - o.position[0]),
              g.position.y - (cur.y - o.position[1]),
              g.position.z - (cur.z - o.position[2]),
            ];
            useSandbox.getState().patchObject(o.id, {
              position: base,
              rotationY: o.rotationY + (g.rotation.y - cur.yaw),
              scale: [
                Number(g.scale.x.toFixed(3)),
                Number(g.scale.y.toFixed(3)),
                Number(g.scale.z.toFixed(3)),
              ],
            });
            useSandbox.getState().setEditing(null);
          }}
        />
      )}
    </>
  );
}

const MAX_BLOCKS = 20000;
const cubeGeo = new THREE.BoxGeometry(1, 1, 1);

function BlockLayer() {
  const blocks = useSandbox((s) => s.blocks);
  const ref = useRef<THREE.InstancedMesh>(null!);
  const keysRef = useRef<string[]>([]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.78, metalness: 0.04 }), []);

  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const entries = Object.entries(blocks).slice(0, MAX_BLOCKS);
    keysRef.current = entries.map((e) => e[0]);
    const d = new THREE.Object3D();
    const col = new THREE.Color();
    entries.forEach(([key, color], i) => {
      const [x, y, z] = key.split(",").map(Number);
      d.position.set(x + 0.5, y + 0.5, z + 0.5);
      d.updateMatrix();
      m.setMatrixAt(i, d.matrix);
      m.setColorAt(i, col.set(color));
    });
    m.count = entries.length;
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [blocks]);

  return (
    <instancedMesh
      ref={ref}
      args={[cubeGeo, mat, MAX_BLOCKS]}
      castShadow
      receiveShadow
      frustumCulled={false}
      onPointerMove={(e) => {
        const st = useSandbox.getState();
        if (st.tool !== "block" || !e.face) return;
        ghostState.on = true;
        ghostState.cell = cellOf(e.point, e.face.normal);
      }}
      onPointerOut={() => {
        ghostState.on = false;
      }}
      onPointerDown={(e) => {
        const st = useSandbox.getState();
        if (st.play || st.storyPlaying || st.tool !== "block") return;
        e.stopPropagation();
        const id = e.instanceId;
        const key = id !== undefined ? keysRef.current[id] : undefined;
        const point = e.point.clone();
        const normal = e.face ? e.face.normal.clone() : UP.clone();
        setPending(e, (btn) => {
          if (btn === 2) {
            if (key) useSandbox.getState().removeBlock(key);
            return;
          }
          useSandbox.getState().placeBlock(keyOf(cellOf(point, normal)), useSandbox.getState().blockColor);
        });
      }}
    />
  );
}

function Ghost() {
  const obj = useMemo(
    () => new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x22d3ee })),
    [],
  );
  useFrame(() => {
    const st = useSandbox.getState();
    const show = ghostState.on && !st.play && !st.storyPlaying && st.tool !== "select";
    obj.visible = show;
    if (!show) return;
    if (st.tool === "block") {
      obj.position.set(ghostState.cell[0] + 0.5, ghostState.cell[1] + 0.5, ghostState.cell[2] + 0.5);
      obj.scale.set(1.02, 1.02, 1.02);
      obj.rotation.set(0, 0, 0);
      return;
    }
    const sx = snapCoord(ghostState.x, st.env.snapGrid);
    const sz = snapCoord(ghostState.z, st.env.snapGrid);
    const { min, max } = getProto(st.assetId);
    const s = surfaceAt(sx, sz, 0, { objs: st.objects, blocks: st.blocks, t: sim.t }, null);
    obj.position.set(sx + (min.x + max.x) / 2, s.y + (min.y + max.y) / 2, sz + (min.z + max.z) / 2);
    obj.scale.set(max.x - min.x, max.y - min.y, max.z - min.z);
    obj.rotation.set(0, st.ghostYaw, 0);
  });
  return <primitive object={obj} />;
}

/** Name tag above every character. The player's tag is cyan and says YOU. */
function NameTag({ name, role, isPlayer, hidden }: { name: string; role: string; isPlayer: boolean; hidden: boolean }) {
  return (
    <Html position={[0, 2.05, 0]} center style={{ pointerEvents: "none" }}>
      <div
        className={`whitespace-nowrap rounded-md px-2 py-0.5 text-[11px] font-bold shadow ${hidden ? "hidden" : ""} ${isPlayer ? "bg-cyan-400 text-black" : "bg-black/75 text-white"}`}
      >
        {isPlayer ? "YOU" : name}
        {!isPlayer && <span className="ml-1 font-normal opacity-60">{role}</span>}
      </div>
    </Html>
  );
}

/** Speech bubble above an actor while it is speaking. */
function ActorBubble({ id }: { id: string }) {
  const [text, setText] = useState("");
  useEffect(() => {
    const iv = window.setInterval(() => setText(script.bubbles.get(id)?.text ?? ""), 150);
    return () => window.clearInterval(iv);
  }, [id]);
  return (
    <Html position={[0, 2.55, 0]} center style={{ pointerEvents: "none" }}>
      <div className={`max-w-[260px] rounded-xl bg-white px-3 py-1.5 text-center text-sm font-bold leading-snug text-slate-900 shadow-lg ${text ? "" : "hidden"}`}>{text}</div>
    </Html>
  );
}

/** One character (player or NPC). Position comes from the walker; pose comes from locomotion. */
function ActorView({ a, selected, editable }: { a: SActor; selected: boolean; editable: boolean }) {
  const key = JSON.stringify(a.config);
  const rig = useMemo(() => buildRig(a.config), [key]);
  const g = useRef<THREE.Group>(null!);
  const isPlayer = useSandbox((s) => s.playerId === a.id);
  const camMode = useSandbox((s) => s.camMode);
  const shading = useSandbox((s) => s.shading);
  const xrayOpacity = useSandbox((s) => s.xrayOpacity);
  const storyPlaying = useSandbox((s) => s.storyPlaying);
  const patchActor = useSandbox((s) => s.patchActor);
  const setEditing = useSandbox((s) => s.setEditing);
  useEffect(() => () => rig.dispose(), [rig]);

  useEffect(() => {
    applyXrayMode(rig.root, shading === "xray", xrayOpacity, shading === "wireframe");
  }, [rig, shading, xrayOpacity]);

  useFrame((_, dt) => {
    const grp = g.current;
    const w = sim.walkers.get(a.id);
    if (!grp || !w) return;
    const st = useSandbox.getState();
    grp.visible = !w.inVehicle && !(isPlayer && st.camMode === "first");
    if (st.editingId !== a.id) grp.position.set(w.x, w.y, w.z);
    grp.rotation.y = w.yaw;

    const gs = sim.gait.get(a.id) ?? { g: 0, t: sim.t };
    const gdt = Math.max(0, Math.min(0.1, sim.t - gs.t));
    gs.t = sim.t;
    gs.g += (w.speed * gdt) / (w.speed > RUN_MID ? RUN_CYCLE : WALK_CYCLE);
    sim.gait.set(a.id, gs);

    const perf = script.perf.get(a.id);
    const pose = locoPose({
      speed: w.speed,
      grounded: w.grounded,
      vy: w.vy,
      gait: gs.g,
      t: sim.t,
      held: !!w.held,
      perf: perf ? { stance: perf.stance, gesture: perf.gesture } : null,
      talking: script.talk?.actorId === a.id,
    });
    blendPose(rig, pose.rot, pose.py, dt);
    applyFaceToRig(rig, faceForActor(script.expr.get(a.id) ?? "neutral", script.bubbles.has(a.id), sim.t));
  });

  return (
    <>
      <group
        ref={g}
        name={a.id}
        scale={0.9}
        onPointerDown={(e) => {
          if (useSandbox.getState().storyPlaying) return;
          e.stopPropagation();
          const id = a.id;
          setPending(e, (btn) => {
            if (btn === 0) useSandbox.getState().selectActor(id);
          });
        }}
      >
        <primitive object={rig.root} />
        {/* Soft ground contact shadow disc */}
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.015, 0]} raycast={() => null}>
          <circleGeometry args={[0.42, 24]} />
          <meshBasicMaterial color="#000000" transparent opacity={0.28} depthWrite={false} />
        </mesh>
        {selected && !storyPlaying && (
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} raycast={() => null}>
            <ringGeometry args={[0.55, 0.7, 40]} />
            <meshBasicMaterial color={isPlayer ? "#22d3ee" : "#e87d0d"} transparent opacity={0.9} depthWrite={false} />
          </mesh>
        )}
        <ActorBubble id={a.id} />
        <NameTag
          name={a.name}
          role={a.role}
          isPlayer={isPlayer}
          hidden={(isPlayer && camMode === "first") || storyPlaying}
        />
      </group>
      {selected && editable && (
        <TransformControls
          object={g}
          mode="translate"
          onMouseDown={() => setEditing(a.id)}
          onMouseUp={() => {
            const grp = g.current;
            if (grp) patchActor(a.id, { startX: grp.position.x, startZ: grp.position.z });
            setEditing(null);
          }}
        />
      )}
    </>
  );
}

/** First-person arms, held item and swing. Attached to the camera, so it moves with your view. */
function FpsHands() {
  const camera = useThree((s) => s.camera);
  const scene = useThree((s) => s.scene);
  const root = useMemo(() => new THREE.Group(), []);
  const rig = useMemo(() => {
    const sleeveM = new THREE.MeshStandardMaterial({ color: PLAYER_CONFIG.top, roughness: 0.7 });
    const skinM = new THREE.MeshStandardMaterial({ color: PLAYER_CONFIG.skin, roughness: 0.6 });
    const arm = (side: number) => {
      const pivot = new THREE.Group();
      pivot.position.set(side * 0.26, -0.26, -0.5);
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.045, 0.34, 12), sleeveM);
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(0, 0, -0.12);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 12, 10), skinM);
      hand.position.set(0, 0, -0.3);
      pivot.add(sleeve, hand);
      return pivot;
    };
    const R = arm(1);
    const L = arm(-1);
    const heldG = new THREE.Group();
    heldG.position.set(0, -0.22, -0.56);
    root.add(R, L, heldG);
    return { R, L, heldG, heldId: null as string | null };
  }, [root]);

  useEffect(() => {
    scene.add(camera);
    camera.add(root);
    return () => {
      camera.remove(root);
      scene.remove(camera);
    };
  }, [camera, scene, root]);

  useFrame((_, dt) => {
    const st = useSandbox.getState();
    root.visible = st.camMode === "first" && !st.storyPlaying;
    if (!root.visible) return;
    const pid = st.playerId;
    const w = pid ? sim.walkers.get(pid) : undefined;
    const g = pid ? (sim.gait.get(pid)?.g ?? 0) : 0;
    const speed = w ? w.speed : 0;
    const amp = Math.min(1, speed / WALK_SPEED) * (speed > RUN_MID ? 1.6 : 1);
    cam.sway.multiplyScalar(Math.exp(-dt * 6));
    cam.hold += ((w?.held ? 1 : 0) - cam.hold) * (1 - Math.exp(-dt * 10));
    cam.swing = Math.max(0, cam.swing - dt * 3.2);
    const ph = g * TAU;
    root.position.set(
      cam.sway.x + Math.cos(ph) * 0.012 * amp,
      -Math.abs(Math.cos(ph)) * 0.016 * amp + Math.sin(sim.t * 1.4) * 0.002,
      0,
    );
    root.rotation.z = Math.sin(ph) * 0.02 * amp;
    const h = cam.hold;
    const sw = cam.swing > 0 ? Math.sin(Math.PI * (1 - cam.swing)) : 0;
    const { R, L, heldG } = rig;
    R.position.set(lerp3(0.26, 0.1, h), lerp3(-0.26, -0.24, h), lerp3(-0.5, -0.6, h));
    L.position.set(lerp3(-0.26, -0.1, h), lerp3(-0.26, -0.24, h), lerp3(-0.5, -0.6, h));
    R.rotation.x = 0.9 * h + 1.1 * sw;
    L.rotation.x = 0.9 * h;

    const heldNow = w?.held ?? null;
    if (rig.heldId !== heldNow) {
      rig.heldId = heldNow;
      heldG.clear();
      if (heldNow) {
        const o = st.objects.find((x) => x.id === heldNow);
        if (o) {
          const inst = makeInstance(o.assetId, o.color);
          const box = new THREE.Box3().setFromObject(inst);
          const size = box.getSize(new THREE.Vector3());
          const c = box.getCenter(new THREE.Vector3());
          const k = 0.3 / Math.max(0.05, size.x, size.y, size.z);
          inst.scale.setScalar(k);
          inst.position.copy(c).multiplyScalar(-k);
          heldG.add(inst);
        }
      }
    }
    heldG.visible = !!heldNow;
  });
  return null;
}

/**
 * Places the camera for the active view:
 * Story Director shots when playing story, or OrbitControls / Fly / Third-person / First-person.
 */
function CameraDirector() {
  const camera = useThree((s) => s.camera);
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update: () => void } | null;
  const mode = useSandbox((s) => s.camMode);
  const cmd = useSandbox((s) => s.camCmd);
  const prev = useRef<CamMode>(mode);
  const smooth = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const from = prev.current;
    prev.current = mode;
    if (mode === "orbit") {
      if (document.pointerLockElement) document.exitPointerLock();
      const ctrl = activeSandboxOrbit || controls;
      if (ctrl && ctrl.target && typeof ctrl.target.set === "function") {
        const f = focusPoint();
        if (from === "third" || from === "first") camera.position.set(f.x - Math.sin(f.yaw) * 7, f.y + 3.5, f.z - Math.cos(f.yaw) * 7);
        ctrl.target.set(f.x, f.y + 1.2, f.z);
        ctrl.update?.();
      }
      return;
    }
    if (mode === "fly") {
      if (from !== "fly") {
        cam.fly.copy(camera.position);
        if (from === "orbit") {
          camera.getWorldDirection(_look);
          cam.yaw = Math.atan2(-_look.x, -_look.z);
          cam.pitch = Math.asin(THREE.MathUtils.clamp(_look.y, -1, 1));
        }
      }
      return;
    }
    if (from === "orbit" || from === "fly") {
      const f = focusPoint();
      cam.yaw = f.yaw + Math.PI;
      cam.pitch = 0.18;
      smooth.set(f.x, f.y + 1.45, f.z);
    }
  }, [mode, camera, controls, smooth]);

  useEffect(() => {
    const ctrl = activeSandboxOrbit || controls;
    if (!cmd.nonce || !ctrl || !ctrl.target || typeof ctrl.target.copy !== "function" || mode !== "orbit") return;
    const f = focusPoint();
    const focus = new THREE.Vector3(f.x, f.y + 1.2, f.z);
    const shots: Record<string, [THREE.Vector3, THREE.Vector3]> = {
      wide: [new THREE.Vector3(0, 14, 28), new THREE.Vector3(0, 1, 0)],
      top: [new THREE.Vector3(0, 56, 0.01), new THREE.Vector3(0, 0, 0)],
      side: [new THREE.Vector3(34, 8, 0), new THREE.Vector3(0, 1, 0)],
      front: [new THREE.Vector3(0, 7, 26), new THREE.Vector3(0, 1, 0)],
      close: [focus.clone().add(new THREE.Vector3(0, 1.8, 4.4)), focus.clone()],
    };
    const pick = shots[cmd.preset];
    if (!pick) return;
    camera.position.copy(pick[0]);
    ctrl.target.copy(pick[1]);
    ctrl.update?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cmd.nonce]);

  useFrame((_, dt) => {
    const st = useSandbox.getState();
    const d = Math.min(dt, 0.05);

    // Cinematic Story Director camera damping (no fighting with OrbitControls)
    if (st.storyPlaying) {
      const beat = st.storyBeats[storyRuntime.idx];
      if (beat) {
        evalStoryCamera(_storyPos, _storyTarget, beat, storyRuntime.elapsed);
        const alpha = 1 - Math.exp(-4.8 * d);
        camera.position.lerp(_storyPos, alpha);
        _smoothTarget.lerp(_storyTarget, alpha);
        const ctrl = activeSandboxOrbit || controls;
        if (ctrl && ctrl.target) ctrl.target.copy(_smoothTarget);
        camera.lookAt(_smoothTarget);
      }
      return;
    }

    const m = st.camMode;
    if (m === "orbit") return;
    if (m === "fly") {
      _look.copy(lookDir(cam.yaw, cam.pitch));
      _right.crossVectors(_look, UP).normalize();
      _moveV.set(0, 0, 0);
      if (keys.has("w")) _moveV.add(_look);
      if (keys.has("s")) _moveV.sub(_look);
      if (keys.has("d")) _moveV.add(_right);
      if (keys.has("a")) _moveV.sub(_right);
      if (keys.has("e") || keys.has("space")) _moveV.y += 1;
      if (keys.has("q") || keys.has("control") || keys.has("c")) _moveV.y -= 1;
      if (_moveV.lengthSq() > 0) cam.fly.addScaledVector(_moveV.normalize(), 7 * (keys.has("shift") ? 3 : 1) * d);
      camera.position.copy(cam.fly);
      _euler.set(cam.pitch, cam.yaw, 0, "YXZ");
      camera.quaternion.setFromEuler(_euler);
      return;
    }
    const f = focusPoint();
    if (m === "third") {
      _look.copy(lookDir(cam.yaw, cam.pitch));
      _right.crossVectors(_look, UP).normalize();
      _aim.set(f.x, f.y + 1.45, f.z);
      smooth.lerp(_aim, 1 - Math.exp(-d * 16));
      _aim.copy(smooth).addScaledVector(_right, 0.55);
      camera.position.copy(_aim).addScaledVector(_look, -cam.dist);
    } else {
      camera.position.set(f.x, f.y + 1.6, f.z);
    }
    _euler.set(cam.pitch, cam.yaw, 0, "YXZ");
    camera.quaternion.setFromEuler(_euler);
  });
  return null;
}

/** Mouse look, pointer capture, FPS swing and zoom. Active in every non-orbit view. */
function InputBridge() {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const canvas = gl.domElement;
    const onDown = (e: MouseEvent) => {
      const st = useSandbox.getState();
      if (st.camMode === "orbit" || st.storyPlaying || st.convo || e.button !== 0) return;
      if (document.pointerLockElement !== canvas) {
        try {
          canvas.requestPointerLock();
        } catch {
          /* pointer lock unavailable */
        }
        return;
      }
      if (st.play) cam.swing = 1;
    };
    const onMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== canvas) return;
      cam.yaw -= e.movementX * 0.0022;
      cam.pitch = Math.max(-1.4, Math.min(1.4, cam.pitch - e.movementY * 0.0022));
      cam.sway.x = Math.max(-0.06, Math.min(0.06, cam.sway.x - e.movementX * 0.0004));
    };
    const onWheel = (e: WheelEvent) => {
      const m = useSandbox.getState().camMode;
      if (m === "third" || m === "first") cam.dist = Math.max(2, Math.min(14, cam.dist + e.deltaY * 0.004));
    };
    canvas.addEventListener("mousedown", onDown);
    window.addEventListener("mousemove", onMove);
    canvas.addEventListener("wheel", onWheel, { passive: true });
    return () => {
      canvas.removeEventListener("mousedown", onDown);
      window.removeEventListener("mousemove", onMove);
      canvas.removeEventListener("wheel", onWheel);
    };
  }, [gl]);
  return null;
}

/** Per-frame simulation: player movement, NPC brains, Story Director, carried items, object mechanics. */
function SimLoop() {
  useFrame((_, dt) => {
    const d = Math.min(dt, 0.05);
    sim.t += d;
    const st = useSandbox.getState();
    const pid = st.playerId;
    const ids = new Set(st.actors.map((a) => a.id));
    for (const a of st.actors) ensureWalker(a.id, a.startX, a.startZ, a.startYaw);
    for (const id of Array.from(sim.walkers.keys())) if (!ids.has(id)) sim.walkers.delete(id);

    const live = st.play || st.scriptRunning || st.storyPlaying;
    const inConvo = !!st.convo;
    const pw = pid ? sim.walkers.get(pid) : undefined;
    if (st.play && pid && pw) {
      const driving = (st.camMode === "third" || st.camMode === "first") && !inConvo;
      if (st.camMode === "first" && !pw.inVehicle) pw.yaw = cam.yaw + Math.PI;
      const fw = (keys.has("w") ? 1 : 0) - (keys.has("s") ? 1 : 0);
      const sd = (keys.has("d") ? 1 : 0) - (keys.has("a") ? 1 : 0);
      const mv = driving ? moveVec(cam.yaw, fw, sd) : { dx: 0, dz: 0 };
      updateSim(d, st.objects, st.blocks, pid, {
        dx: mv.dx,
        dz: mv.dz,
        run: driving && keys.has("shift"),
        jump: driving && keys.has("space"),
        noTurn: st.camMode === "first",
      });
    }

    if (st.storyPlaying) {
      tickStory(d, st.objects, st.blocks);
    } else {
      tickScripts(d, st.objects, st.blocks);
    }

    if (!live && !script.talk) {
      for (const a of st.actors) {
        if (st.editingId === a.id) continue;
        const w = sim.walkers.get(a.id);
        if (!w || w.inVehicle) continue;
        w.x = a.startX;
        w.z = a.startZ;
        w.yaw = a.startYaw;
        w.y = 0;
        w.vy = 0;
        w.speed = 0;
      }
    }

    commitLanded(stepLoose(d, { objs: st.objects, blocks: st.blocks, t: sim.t }));

    for (const o of st.objects) {
      if (st.editingId === o.id) continue;
      const g = refs.get(o.id);
      if (!g) continue;
      const p = poseOf(o, sim.t);
      g.position.set(p.x, p.y, p.z);
      g.rotation.set(p.pitch ?? 0, p.yaw, p.roll ?? 0, "YXZ");
      const sc = o.scale ?? [1, 1, 1];
      g.scale.set(sc[0], sc[1], sc[2]);
      if (g.userData.spin || ASSET_MAP[o.assetId]?.mech) {
        const prop = g.getObjectByName("prop");
        if (prop) prop.rotation.z += d * 25;
        const rotor = g.getObjectByName("rotor");
        if (rotor) rotor.rotation.y += d * 14;
      }
    }
  });
  return null;
}

function SandboxScene() {
  const worldId = useSandbox((s) => s.worldId);
  const env = useSandbox((s) => s.env);
  const objects = useSandbox((s) => s.objects);
  const selectedId = useSandbox((s) => s.selectedId);
  const actors = useSandbox((s) => s.actors);
  const selectedActorId = useSandbox((s) => s.selectedActorId);
  const play = useSandbox((s) => s.play);
  const storyPlaying = useSandbox((s) => s.storyPlaying);
  const camMode = useSandbox((s) => s.camMode);

  useEffect(() => installPointerUp(), []);

  useEffect(() => {
    const ALIAS: Record<string, string> = { arrowup: "w", arrowdown: "s", arrowleft: "a", arrowright: "d" };
    const keyName = (e: KeyboardEvent) => {
      const k = e.key === " " ? "space" : e.key.toLowerCase();
      return ALIAS[k] ?? k;
    };
    const onDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t) {
        if (t.tagName === "TEXTAREA") return;
        if (t.tagName === "INPUT" && ["text", "number", "search"].includes((t as HTMLInputElement).type)) return;
        if (t.tagName === "SELECT" && e.key.startsWith("Arrow")) return;
      }
      const k = keyName(e);
      if (k === "space" || e.key.startsWith("Arrow")) e.preventDefault();
      const st = useSandbox.getState();

      if (st.convo) {
        if (k === "escape") {
          e.preventDefault();
          endTalk();
          return;
        }
        const n = parseInt(e.key, 10);
        if (!Number.isNaN(n) && n >= 1 && n <= 9 && !st.convo.ended) {
          const opt = st.convo.options[n - 1];
          if (opt) chooseTalk(opt.idx);
        }
        return;
      }

      keys.add(k);
      if (e.repeat) return;
      const mod = e.ctrlKey || e.metaKey;
      const pid = st.playerId;
      const pw = pid ? sim.walkers.get(pid) : undefined;

      if (k === "p") {
        (document.activeElement as HTMLElement | null)?.blur();
        keys.clear();
        st.setPlay(!st.play);
        return;
      }
      if (k === "v" && !mod) {
        const next = CAM_ORDER[(CAM_ORDER.indexOf(st.camMode) + 1) % CAM_ORDER.length];
        st.setCamMode(next);
        return;
      }
      if (k === "escape") {
        if (st.storyPlaying) {
          stopStory();
          return;
        }
        if (document.pointerLockElement) document.exitPointerLock();
        st.setTool("select");
        st.selectObj(null);
        st.selectActor(null);
        return;
      }
      if (mod && k === "z") {
        e.preventDefault();
        st.undo();
        return;
      }

      if (st.play && st.camMode !== "fly" && pid && pw) {
        if (k === "e") {
          const near = pw.inVehicle ? null : nearestNpc(pw.x, pw.z, 2.8);
          if (near) beginTalk(near.id);
          else {
            const res = enterOrExit(st.objects, pid);
            if (res) commitLanded([res]);
          }
        }
        if (k === "g") {
          if (pw.held) releaseHeld(pid, false);
          else {
            const o = nearestGrabbable(st.objects, pw.x, pw.z, 2.6);
            if (o) grabObject(pid, o);
          }
        }
        if (k === "t") releaseHeld(pid, true);
        if (k === "f") testPerform(pid, "stand", "dance-groove", 4);
        return;
      }

      if (!st.play && !st.storyPlaying && st.camMode === "orbit") {
        if (k === "q") {
          st.setTool("select");
          return;
        }
        if ((k === "w" || k === "g") && !mod) {
          st.setTool("select");
          st.setGizmo("translate");
          return;
        }
        if ((k === "e" || (k === "r" && !e.shiftKey)) && !mod) {
          st.setTool("select");
          st.setGizmo("rotate");
          return;
        }
        if (k === "s" && !mod) {
          st.setTool("select");
          st.setGizmo("scale");
          return;
        }
        if (k === "z" && !mod && !e.altKey) {
          st.setShading(st.shading === "wireframe" ? "material" : "wireframe");
          return;
        }
        if (k === "z" && (e.altKey || mod)) {
          st.setShading(st.shading === "xray" ? "material" : "xray");
          return;
        }
        if (k === "1" || k === "numpad1") {
          st.setSbCam("front");
          return;
        }
        if (k === "3" || k === "numpad3") {
          st.setSbCam("side");
          return;
        }
        if (k === "7" || k === "numpad7") {
          st.setSbCam("top");
          return;
        }
        if (k === "[" || k === "]") {
          const deg = k === "]" ? 15 : -15;
          if (st.selectedId) st.rotateObject(st.selectedId, deg);
          else st.rotateGhost(deg);
          return;
        }
        if (k === "a" && e.shiftKey) {
          st.setDrawer(true);
          return;
        }
        if ((k === "delete" || k === "backspace") && st.selectedId) {
          st.removeObject(st.selectedId);
          return;
        }
        if (mod && k === "d" && st.selectedId) {
          e.preventDefault();
          st.duplicateObject(st.selectedId);
        }
      }
    };
    const onUp = (e: KeyboardEvent) => keys.delete(keyName(e));
    const onBlur = () => keys.clear();
    const onCtx = (e: Event) => e.preventDefault();
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("contextmenu", onCtx);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("contextmenu", onCtx);
      keys.clear();
    };
  }, []);

  useEffect(() => {
    const st = useSandbox.getState();
    if (play) {
      if (st.camMode === "orbit" || st.camMode === "fly") st.setCamMode("third");
    } else {
      endTalk();
      keys.clear();
      st.setCamMode("orbit");
      commitLanded(flushAll());
    }
  }, [play]);

  return (
    <>
      <SandboxLightingPipeline />
      <SandboxWorldStage
        worldId={worldId}
        env={env}
        showBuildGrid={!play && !storyPlaying && env.showGrid}
        onGroundMove={(pt) => {
          ghostState.on = true;
          ghostState.x = pt.x;
          ghostState.z = pt.z;
          ghostState.cell = cellOf(pt, UP);
        }}
        onGroundOut={() => {
          ghostState.on = false;
        }}
        onGroundDown={(e) => {
          const point = e.point.clone();
          setPending(e, (btn) => {
            const st = useSandbox.getState();
            if (st.play || st.storyPlaying) return;
            if (st.tool === "asset" && btn === 0) placeAsset(point.x, point.z, 0);
            else if (st.tool === "block" && btn === 0) st.placeBlock(keyOf(cellOf(point, UP)), st.blockColor);
            else if (btn === 0) {
              st.selectObj(null);
              st.selectActor(null);
            }
          });
        }}
      />
      {objects.map((o) => (
        <ObjectView key={o.id} o={o} selected={o.id === selectedId} editable={!play && !storyPlaying} />
      ))}
      <BlockLayer />
      {actors.map((a) => (
        <ActorView key={a.id} a={a} selected={a.id === selectedActorId} editable={!play && !storyPlaying} />
      ))}
      <Ghost />
      <SimLoop />
      <CameraDirector />
      <FpsHands />
      <InputBridge />
      <OrbitControls
        ref={(el: any) => {
          activeSandboxOrbit = el;
        }}
        makeDefault
        enabled={camMode === "orbit" && !storyPlaying}
        enableDamping
        dampingFactor={0.12}
        target={[0, 1.2, 0]}
        mouseButtons={{ LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN }}
        maxPolarAngle={Math.PI * 0.49}
        minDistance={2}
        maxDistance={320}
      />
    </>
  );
}

/** Mode switch shown on top-left of the viewport. Solid high-contrast bar without backdrop-blur. */
function ModeBar() {
  const camMode = useSandbox((s) => s.camMode);
  const setCamMode = useSandbox((s) => s.setCamMode);
  const storyPlaying = useSandbox((s) => s.storyPlaying);
  const items: { id: CamMode; label: string }[] = [
    { id: "orbit", label: "Orbit" },
    { id: "fly", label: "Fly" },
    { id: "third", label: "Third person" },
    { id: "first", label: "First person" },
  ];
  return (
    <div className="pointer-events-auto absolute left-2.5 top-2.5 z-20 flex gap-0.5 rounded-lg border border-white/10 bg-[#0e1118]/92 p-0.5 shadow-lg">
      {items.map((it) => (
        <button
          key={it.id}
          disabled={storyPlaying}
          onClick={() => setCamMode(it.id)}
          className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
            camMode === it.id ? "bg-[#e87d0d] text-black" : "text-slate-300 hover:bg-white/10 disabled:opacity-40"
          }`}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

/** Shading, Grid, Macro Cut, and Quick Story strip on top-right of viewport. */
function BlenderShadingStrip({ play, aspect }: { play: boolean; aspect: string }) {
  const shading = useSandbox((s) => s.shading);
  const setShading = useSandbox((s) => s.setShading);
  const xrayOpacity = useSandbox((s) => s.xrayOpacity);
  const setXrayOpacity = useSandbox((s) => s.setXrayOpacity);
  const setSbCam = useSandbox((s) => s.setSbCam);
  const showGrid = useSandbox((s) => s.env.showGrid);
  const updateEnv = useSandbox((s) => s.updateEnv);
  const storyPlaying = useSandbox((s) => s.storyPlaying);

  return (
    <div className="pointer-events-auto absolute right-2.5 top-2.5 z-20 flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#0e1118]/92 p-1 shadow-xl">
      <div className="flex items-center gap-0.5 rounded-md bg-white/5 p-0.5">
        <button
          onClick={() => setShading("wireframe")}
          title="Wireframe View (Z)"
          className={`flex h-6 px-1.5 items-center justify-center rounded text-[10px] font-semibold transition ${
            shading === "wireframe" ? "bg-amber-400 text-black shadow" : "text-slate-300 hover:bg-white/10"
          }`}
        >
          Wire
        </button>
        <button
          onClick={() => setShading("solid")}
          title="Solid Clay View"
          className={`flex h-6 px-1.5 items-center justify-center rounded text-[10px] font-semibold transition ${
            shading === "solid" ? "bg-amber-400 text-black shadow" : "text-slate-300 hover:bg-white/10"
          }`}
        >
          Clay
        </button>
        <button
          onClick={() => setShading("material")}
          title="Material Preview"
          className={`flex h-6 px-1.5 items-center justify-center rounded text-[10px] font-semibold transition ${
            shading === "material" ? "bg-amber-400 text-black shadow" : "text-slate-300 hover:bg-white/10"
          }`}
        >
          Lit
        </button>
        <button
          onClick={() => setShading(shading === "xray" ? "material" : "xray")}
          title="X-Ray & Cutaway (Alt+Z)"
          className={`flex h-6 px-1.5 items-center gap-1 rounded text-[10px] font-semibold transition ${
            shading === "xray" ? "bg-cyan-400 text-black shadow" : "text-cyan-200 hover:bg-cyan-500/20"
          }`}
        >
          X-Ray
        </button>
      </div>

      {shading === "xray" && (
        <div className="flex items-center gap-1.5 border-l border-white/10 px-1.5">
          <span className="text-[10px] font-medium text-cyan-300">Opacity</span>
          <input
            type="range"
            min={0.1}
            max={0.8}
            step={0.05}
            value={xrayOpacity}
            onChange={(e) => setXrayOpacity(parseFloat(e.target.value))}
            className="h-1 w-14 cursor-pointer rounded bg-white/20 accent-cyan-400"
            title={`Cutaway opacity: ${Math.round(xrayOpacity * 100)}%`}
          />
        </div>
      )}

      <button
        onClick={() => updateEnv({ showGrid: !showGrid })}
        title="Toggle Build Stage Grid"
        className={`flex h-6 items-center gap-1 rounded px-1.5 text-[10px] font-semibold transition ${
          showGrid ? "bg-white/15 text-white" : "text-slate-400 hover:bg-white/10"
        }`}
      >
        <Grid3X3 className="h-3 w-3" />
        Grid
      </button>

      <button
        onClick={() => setSbCam("wide")}
        title="Wide Establishing Framing"
        className="rounded bg-white/10 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-white/20"
      >
        Wide
      </button>

      <button
        onClick={() => (storyPlaying ? stopStory() : startStory(0))}
        title={storyPlaying ? "Stop Story Film" : "Play Story Film"}
        className={`flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold transition ${
          storyPlaying
            ? "bg-red-500 text-white hover:bg-red-400"
            : "bg-indigo-500 text-white hover:bg-indigo-400"
        }`}
      >
        <Film className="h-3 w-3" />
        {storyPlaying ? "Stop Story" : "Tell Story"}
      </button>

      <span className="rounded bg-black/50 px-1.5 py-0.5 text-[9px] font-semibold tabular-nums text-slate-300">{aspect}</span>
      <span
        className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${
          storyPlaying ? "bg-indigo-400 text-black" : play ? "bg-emerald-400 text-black" : "bg-[#e87d0d] text-black"
        }`}
      >
        {storyPlaying ? "STORY" : play ? "PLAY" : "EDIT"}
      </span>
    </div>
  );
}

/** Cinematic Story Subtitle & Transport overlay during Story playback. */
function StoryOverlay() {
  const storyPlaying = useSandbox((s) => s.storyPlaying);
  const beatIdx = useSandbox((s) => s.storyBeatIdx);
  const total = useSandbox((s) => s.storyBeats.length);
  const caption = useSandbox((s) => s.storyCaption);
  if (!storyPlaying || !caption) return null;

  return (
    <div className="pointer-events-auto absolute bottom-3 left-1/2 z-30 w-[min(680px,92%)] -translate-x-1/2 rounded-xl border border-white/15 bg-[#0d1017]/94 px-4 py-3 shadow-2xl">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded bg-indigo-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white tabular-nums">
            Beat {beatIdx + 1} / {total}
          </span>
          <span className="text-xs font-semibold text-slate-300">{caption.title}</span>
          {caption.speaker && (
            <span className="rounded bg-amber-500/20 px-2 py-0.5 text-[11px] font-bold text-amber-200">
              {caption.speaker}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            onClick={() => jumpToBeat(beatIdx - 1)}
            disabled={beatIdx <= 0}
            className="rounded bg-white/10 p-1 text-slate-200 hover:bg-white/20 disabled:opacity-35"
            title="Previous beat"
          >
            <SkipBack className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => jumpToBeat(beatIdx + 1)}
            disabled={beatIdx >= total - 1}
            className="rounded bg-white/10 p-1 text-slate-200 hover:bg-white/20 disabled:opacity-35"
            title="Next beat"
          >
            <SkipForward className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => stopStory()}
            className="ml-1 flex items-center gap-1 rounded bg-red-500/25 px-2 py-1 text-[11px] font-semibold text-red-200 hover:bg-red-500/40"
          >
            <Square className="h-3 w-3" /> Stop
          </button>
        </div>
      </div>
      {caption.text && (
        <p className="text-sm font-medium leading-relaxed text-white">“{caption.text}”</p>
      )}
    </div>
  );
}

/** Live readout while playing: mode, speed and what you are holding. */
function PlayHud() {
  const [info, setInfo] = useState({ mode: "On foot", speed: 0, held: "" });
  useEffect(() => {
    const id = window.setInterval(() => {
      const st = useSandbox.getState();
      const w = st.playerId ? sim.walkers.get(st.playerId) : undefined;
      const L = w?.inVehicle ? sim.live.get(w.inVehicle) : undefined;
      const h = w?.held ? st.objects.find((o) => o.id === w.held) : undefined;
      setInfo({
        mode: L ? `Driving · ${L.kind}` : w && !w.grounded ? "Jumping" : "On foot",
        speed: L ? Math.abs(L.v) : w?.speed ?? 0,
        held: h ? ASSET_MAP[h.assetId]?.name ?? "" : "",
      });
    }, 150);
    return () => window.clearInterval(id);
  }, []);
  return (
    <div className="pointer-events-none absolute bottom-2 left-2 rounded-md border border-white/10 bg-[#0e1118]/90 px-2.5 py-1.5 font-mono text-[11px] tabular-nums text-emerald-200">
      {info.mode} · {info.speed.toFixed(1)} m/s{info.held ? ` · holding ${info.held}` : ""}
    </div>
  );
}

/** Shows a Talk button when you are close to an NPC. */
function TalkPrompt() {
  const [near, setNear] = useState<{ id: string; name: string } | null>(null);
  useEffect(() => {
    const iv = window.setInterval(() => {
      const st = useSandbox.getState();
      const pw = st.playerId ? sim.walkers.get(st.playerId) : undefined;
      if (!st.play || st.convo || !pw || pw.inVehicle || st.camMode === "fly") {
        setNear(null);
        return;
      }
      const a = nearestNpc(pw.x, pw.z, 2.8);
      setNear(a ? { id: a.id, name: a.name } : null);
    }, 150);
    return () => window.clearInterval(iv);
  }, []);
  if (!near) return null;
  return (
    <button
      onClick={() => beginTalk(near.id)}
      className="pointer-events-auto absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-cyan-400 px-4 py-1.5 text-xs font-bold text-black shadow-lg hover:bg-cyan-300"
    >
      Talk to {near.name} <span className="opacity-60">[E]</span>
    </button>
  );
}

/** Conversation panel: the NPC's line and the options you can pick (1–9 keys or click). */
function ConversationPanel() {
  const convo = useSandbox((s) => s.convo);
  const actor = useSandbox((s) => (s.convo ? s.actors.find((a) => a.id === s.convo?.actorId) : undefined));
  const id = convo?.actorId ?? null;
  useEffect(() => {
    if (id && document.pointerLockElement) document.exitPointerLock();
  }, [id]);
  if (!convo || !actor) return null;
  return (
    <div className="pointer-events-auto absolute bottom-3 left-1/2 z-30 w-[min(680px,94%)] -translate-x-1/2 rounded-xl border border-white/15 bg-[#101216]/96 p-3 shadow-2xl">
      <div className="mb-2 flex items-center gap-2">
        <div className="h-8 w-8 rounded-full" style={{ background: `linear-gradient(135deg, ${actor.config.top}, ${actor.config.skin})` }} />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-bold text-white">{actor.name}</div>
          <div className="text-[10px] uppercase tracking-wider text-slate-400">{actor.role}</div>
        </div>
        <button onClick={() => endTalk()} className="rounded bg-white/10 px-2 py-1 text-[10px] text-slate-200 hover:bg-white/20">
          End (Esc)
        </button>
      </div>
      <p className="mb-3 min-h-[2.5rem] text-sm leading-snug text-slate-100">“{convo.text}”</p>
      {!convo.ended && (
        <div className="grid grid-cols-2 gap-1.5">
          {convo.options.map((o, i) => (
            <button
              key={o.idx}
              onClick={() => chooseTalk(o.idx)}
              className="rounded-md border border-white/10 bg-white/5 px-2 py-1.5 text-left text-[11px] text-slate-100 hover:border-cyan-400/60 hover:bg-cyan-500/10"
            >
              <span className="mr-1 text-cyan-300">{i + 1}.</span>
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function SandboxView() {
  const aspect = useStore((s) => s.aspect);
  const play = useSandbox((s) => s.play);
  const camMode = useSandbox((s) => s.camMode);
  const convo = useSandbox((s) => !!s.convo);
  const wrapRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef({ w: 0, h: 0 });
  const [, setTick] = useState(0);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      boxRef.current = { w: r.width, h: r.height };
      setTick((x) => x + 1);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const ratio = aspect === "16:9" ? 16 / 9 : aspect === "9:16" ? 9 / 16 : 1;
  const { w, h } = fitAspect(boxRef.current.w - 24, boxRef.current.h - 24, ratio);
  const showCross = play && (camMode === "third" || camMode === "first") && !convo;

  return (
    <div ref={wrapRef} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#121417]">
      <div className="relative overflow-hidden shadow-2xl ring-1 ring-black/60" style={{ width: w || "100%", height: h || "100%" }}>
        {w > 0 && (
          <ViewportErrorBoundary label="Sandbox · 3D">
            <Canvas
              shadows={!isSoftwareWebGL}
              dpr={isSoftwareWebGL ? [1, 1.5] : [1, 2]}
              gl={{ preserveDrawingBuffer: true, antialias: true }}
              camera={{ position: [0, 6.5, 18], fov: camMode === "first" ? 70 : 50, near: 0.08, far: 1400 }}
              onCreated={({ gl }) => {
                runtime.canvas = gl.domElement;
                gl.domElement.addEventListener("webglcontextlost", (e) => {
                  e.preventDefault();
                  setContextLost(true);
                });
                gl.domElement.addEventListener("webglcontextrestored", () => {
                  setContextLost(false);
                });
              }}
            >
              <SandboxScene />
            </Canvas>
          </ViewportErrorBoundary>
        )}
        {contextLost && (
          <div className="absolute inset-0 z-40 flex items-center justify-center bg-black/80 text-xs font-semibold text-amber-200">
            Restoring 3D graphics context…
          </div>
        )}
        <ModeBar />
        <BlenderShadingStrip play={play} aspect={aspect} />
        {showCross && <div className="pointer-events-none absolute left-1/2 top-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white/80 ring-2 ring-black/40" />}
        {play && <PlayHud />}
        <TalkPrompt />
        <ConversationPanel />
        <StoryOverlay />
      </div>
    </div>
  );
}
