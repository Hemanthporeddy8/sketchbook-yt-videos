import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { Maximize2, Minimize2, Sparkles } from "lucide-react";
import { useStudio2d } from "../twod/store2d";
import { clock2d, dimsOf, evalActor, evalCamera, evalObj, projectDuration, sceneAt, sortedClips } from "../twod/anim2d";
import { fitAspect } from "../three/SceneView";
import type { CamShot } from "../twod/types2d";
import { buildActor3DFlat, applyRig3DFlat, type Rig3DFlatHandle } from "./rig3dFlat";
import { buildEnv3DFlat, buildObject3DFlat, type Env3DFlatHandle } from "./env3dFlat";
import { voiceEngine } from "../twod/voiceEngine";
import { stopSpeaking } from "../twod/speech2d";
import { liveMocap2D } from "../twod/mocap2d";
import { appearanceFromIndex } from "../twod/gen2d";
import { uid } from "../lib/util";
import { useStudioDirector } from "../mocaplab/studioDirectorStore";

let glCanvasRef: HTMLCanvasElement | null = null;
let hudCanvasRef: HTMLCanvasElement | null = null;

export function exportStage3DFlat(name: string): string | null {
  const glCanvas = glCanvasRef;
  if (!glCanvas) return "The 3D stage is not ready yet.";
  if (typeof MediaRecorder === "undefined") return "Video export needs Chrome or Edge.";
  const st = useStudio2d.getState();
  if (st.rec === "recording") return "Already recording.";

  const [W, H] = dimsOf(st.aspect);
  const dur = projectDuration(st.clips, st.audioClips, st.cameraClips);
  const out = document.createElement("canvas");
  out.width = W;
  out.height = H;
  const ctx = out.getContext("2d");
  if (!ctx) return "Canvas is not available.";

  const stream = out.captureStream(24);
  const types = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  const mime = types.find((t) => MediaRecorder.isTypeSupported(t));
  st.setRec("recording", "Preparing 3D export…");

  const startRecording = async () => {
    let audioCtx: AudioContext | null = null;
    if (st.audioClips.length > 0) {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx();
        const dest = audioCtx.createMediaStreamDestination();
        dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
        for (const clip of st.audioClips) {
          try {
            const resp = await fetch(clip.audioUrl);
            const arr = await resp.arrayBuffer();
            const buf = await audioCtx.decodeAudioData(arr);
            const src = audioCtx.createBufferSource();
            src.buffer = buf;
            const gain = audioCtx.createGain();
            gain.gain.value = Math.max(0, Math.min(1, clip.volume ?? 1));
            src.connect(gain);
            gain.connect(dest);
            src.start(audioCtx.currentTime + clip.start, 0, clip.duration);
          } catch {}
        }
      } catch {}
    }

    const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    let done = false;
    const prevLoop = st.loop;
    const iv = window.setInterval(() => {
      if (done) return;
      ctx.drawImage(glCanvas, 0, 0, W, H);
      if (hudCanvasRef) ctx.drawImage(hudCanvasRef, 0, 0, W, H);
    }, 1000 / 24);

    rec.onstop = () => {
      done = true;
      window.clearInterval(iv);
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const slug = (name || "3d-flat").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") || "3d-flat";
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug}-3d.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      useStudioDirector.getState().addTake({
        title: `${name || "3D Flat"} (${dur.toFixed(1)}s)`,
        url,
        styleLabel: "3D · flat",
        ratio: st.aspect === "9:16" ? "9:16" : "16:9",
        durationSec: Math.max(1, Math.round(dur)),
      });
      stream.getTracks().forEach((tr) => tr.stop());
      try {
        audioCtx?.close();
      } catch {}
      st.setLoop(prevLoop);
      st.setRec("done", "Saved 3D video!");
      setTimeout(() => {
        if (useStudio2d.getState().rec === "done") useStudio2d.getState().setRec("idle", "");
      }, 4500);
    };

    clock2d.t = 0;
    st.setT(0);
    st.setLoop(false);
    st.setPlaying(true);
    rec.start(250);
    const t0 = performance.now();
    const watch = window.setInterval(() => {
      const cur = useStudio2d.getState();
      const elapsed = (performance.now() - t0) / 1000;
      const pct = Math.min(99, Math.round((elapsed / Math.max(0.5, dur)) * 100));
      cur.setRec("recording", `Exporting 3D ${pct}%`);
      if (elapsed >= dur + 0.1 || !cur.playing) {
        window.clearInterval(watch);
        cur.setPlaying(false);
        if (rec.state === "recording") rec.stop();
      }
    }, 100);
  };

  void startRecording();
  return null;
}

function makeSkyTexture(topHex: string, botHex: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext("2d")!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, topHex);
  g.addColorStop(1, botHex);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawRoundedCallout(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  text: string,
  style: "comic" | "callout",
  scale: number,
) {
  ctx.save();
  const isCallout = style === "callout";
  const label = isCallout ? text.toUpperCase() : text;
  ctx.font = `800 ${Math.round(14 * scale)}px Inter, system-ui, sans-serif`;
  const metrics = ctx.measureText(label);
  const padX = 16 * scale;
  const boxW = Math.min(460 * scale, Math.max(90 * scale, metrics.width + padX * 2));
  const boxH = 34 * scale;
  const stemH = (isCallout ? 36 : 12) * scale;
  const cx = Math.max(boxW / 2 + 8, Math.min(ctx.canvas.width - boxW / 2 - 8, sx));
  const cy = Math.max(boxH + 8, sy - stemH);

  if (isCallout) {
    // White vertical pointer stem + glowing yellow anchor dot
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(sx, sy);
    ctx.stroke();

    ctx.fillStyle = "#facc15";
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 1.5 * scale;
    ctx.beginPath();
    ctx.arc(sx, sy, 4.5 * scale, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = isCallout ? "rgba(15, 23, 42, 0.92)" : "#ffffff";
  ctx.strokeStyle = isCallout ? "rgba(255,255,255,0.35)" : "#111827";
  ctx.lineWidth = (isCallout ? 1.8 : 2.5) * scale;
  ctx.beginPath();
  ctx.roundRect(cx - boxW / 2, cy - boxH, boxW, boxH, (isCallout ? 17 : 12) * scale);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isCallout ? "#f8fafc" : "#111827";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, cx, cy - boxH / 2);
  ctx.restore();
}

export function Stage3DFlat() {
  const actors = useStudio2d((s) => s.actors);
  const objects = useStudio2d((s) => s.objects);
  const aspect = useStudio2d((s) => s.aspect);
  const selected = useStudio2d((s) => s.selected);
  const playing = useStudio2d((s) => s.playing);
  const liveCam = useStudio2d((s) => s.liveCam);
  const select = useStudio2d((s) => s.select);
  const setLiveCam = useStudio2d((s) => s.setLiveCam);
  const addCameraClip = useStudio2d((s) => s.addCameraClip);
  const patchActor = useStudio2d((s) => s.patchActor);
  const patchObject = useStudio2d((s) => s.patchObject);

  const [W, H] = dimsOf(aspect);
  const wrapRef = useRef<HTMLDivElement>(null);
  const glHostRef = useRef<HTMLDivElement>(null);
  const hudRef = useRef<HTMLCanvasElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [full, setFull] = useState(false);

  const actorsRef = useRef(new Map<string, Rig3DFlatHandle>());
  const objsRef = useRef(new Map<string, { root: THREE.Group; dispose: () => void }>());
  const sceneRef = useRef<THREE.Scene | null>(null);
  const envRef = useRef<Env3DFlatHandle | null>(null);
  const envKeyRef = useRef<string>("");
  const skyTexRef = useRef<THREE.CanvasTexture | null>(null);
  const dragRef = useRef<{ kind: "actor" | "object"; id: string } | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((es) => {
      const r = es[0].contentRect;
      setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onFs = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const toggleFull = () => {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void el.requestFullscreen?.();
  };

  // Initialize Three.js WebGL Stage
  useEffect(() => {
    const host = glHostRef.current;
    if (!host) return;

    const sc = new THREE.Scene();
    sceneRef.current = sc;

    const camera = new THREE.PerspectiveCamera(38, W / H, 0.1, 80);
    camera.position.set(0, 1.75, 5.8);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    host.innerHTML = "";
    host.appendChild(renderer.domElement);
    renderer.domElement.style.width = "100%";
    renderer.domElement.style.height = "100%";
    renderer.domElement.style.display = "block";
    glCanvasRef = renderer.domElement;

    const hemi = new THREE.HemisphereLight("#ffffff", "#3f6212", 0.95);
    sc.add(hemi);
    const sun = new THREE.DirectionalLight("#fff7ed", 1.75);
    sun.position.set(4.5, 8.5, 5.5);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -8;
    sun.shadow.camera.right = 8;
    sun.shadow.camera.top = 8;
    sun.shadow.camera.bottom = -8;
    sc.add(sun);
    const rim = new THREE.DirectionalLight("#bae6fd", 0.45);
    rim.position.set(-4, 3, -5);
    sc.add(rim);

    let raf = 0;
    let last = performance.now();
    let uiAcc = 0;
    let wasPlaying = false;
    const camPosTarget = new THREE.Vector3(0, 1.75, 5.8);
    const camLookCur = new THREE.Vector3(0, 1.15, 0);
    const camLookTarget = new THREE.Vector3(0, 1.15, 0);
    const projV = new THREE.Vector3();

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;

      const st = useStudio2d.getState();
      const [sW, sH] = dimsOf(st.aspect);
      const sGy = Math.round(sH * 0.82);

      if (renderer.domElement.width !== Math.round(sW) || renderer.domElement.height !== Math.round(sH)) {
        renderer.setSize(sW, sH, false);
        camera.aspect = sW / sH;
        camera.updateProjectionMatrix();
      }
      if (hudRef.current && (hudRef.current.width !== sW || hudRef.current.height !== sH)) {
        hudRef.current.width = sW;
        hudRef.current.height = sH;
      }
      hudCanvasRef = hudRef.current;

      if (st.playing) {
        wasPlaying = true;
        clock2d.t += dt;
        const dur = projectDuration(st.clips, st.audioClips, st.cameraClips);
        if (clock2d.t >= dur) {
          stopSpeaking();
          if (st.loop) clock2d.t = 0;
          else {
            clock2d.t = dur;
            st.setPlaying(false);
          }
        }
      } else {
        if (wasPlaying) {
          stopSpeaking();
          wasPlaying = false;
        }
        clock2d.t = st.t;
      }

      if (st.audioClips.length > 0) voiceEngine.syncPlayback(st.audioClips, clock2d.t, st.playing);
      else voiceEngine.stopAllPlayback();

      // Switch 3D environment set if Scene track changed
      const curSc = sceneAt(st.sceneClips, st.scene, clock2d.t);
      const envKey = `${curSc.kind}:${curSc.palette}`;
      if (envKeyRef.current !== envKey) {
        envKeyRef.current = envKey;
        if (envRef.current) {
          sc.remove(envRef.current.group);
          envRef.current.dispose();
        }
        const env = buildEnv3DFlat(curSc.kind, curSc.palette);
        envRef.current = env;
        sc.add(env.group);
        skyTexRef.current?.dispose();
        skyTexRef.current = makeSkyTexture(env.skyTop, env.skyBottom);
        sc.background = skyTexRef.current;
      }
      envRef.current?.update(clock2d.t);

      // Update 3D characters + collect projected speech/callout bubbles
      const callouts: Array<{ sx: number; sy: number; text: string; style: "comic" | "callout" }> = [];
      for (const a of st.actors) {
        const rig = actorsRef.current.get(a.id);
        if (!rig) continue;
        const frame = evalActor(a, sortedClips(st.clips, a.id), clock2d.t);
        if (st.liveMocapActorId === a.id && liveMocap2D.active && liveMocap2D.face) {
          frame.face = { ...frame.face, ...liveMocap2D.face };
        }
        const wx = (frame.x - sW / 2) / 170;
        const wy = -(a.y ?? 0) / 170;
        applyRig3DFlat(rig, frame, wx, wy, a.scale, a.species, a.rotation ?? 0);

        if (frame.bubble && !frame.hidden) {
          projV.set(wx, wy + rig.headTopOffset * a.scale, 0.06);
          projV.project(camera);
          if (projV.z < 1) {
            callouts.push({
              sx: (projV.x * 0.5 + 0.5) * sW,
              sy: (-projV.y * 0.5 + 0.5) * sH,
              text: frame.bubble,
              style: frame.bubbleStyle ?? "comic",
            });
          }
        }
      }

      // Update 3D objects
      for (const o of st.objects) {
        const oh = objsRef.current.get(o.id);
        if (!oh) continue;
        const driveClips = st.clips.filter((c) => c.actorId === o.id && c.kind === "drive");
        const f = evalObj(o, driveClips, clock2d.t);
        const wx = (f.x - sW / 2) / 170;
        const wy = Math.max(0, (sGy - o.y + f.bob) / 170);
        oh.root.position.set(wx, wy, -0.45);
        oh.root.scale.set((o.flip ? -1 : 1) * o.scale, o.scale, o.scale);
        oh.root.rotation.z = -(o.rotation * Math.PI) / 180;
      }

      // 3D Multi-Angle Camera Controller (synced with CameraClip2D + liveCam!)
      const cam2d = evalCamera(st.cameraClips, st.actors, st.objects, clock2d.t, st.aspect, st.clips, st.liveCam);
      const activeClip = [...st.cameraClips].sort((a, b) => a.start - b.start).find((c) => clock2d.t >= c.start && clock2d.t < c.start + c.duration);
      const activeShot: CamShot = activeClip?.shot ?? st.liveCam.shot;
      const targetWorldX = (cam2d.panX - sW / 2) / 170;

      let fov = 38;
      if (activeShot === "face") {
        camPosTarget.set(targetWorldX + 0.1, 1.62, 1.38);
        camLookTarget.set(targetWorldX, 1.56, 0.02);
        fov = 26;
      } else if (activeShot === "close") {
        camPosTarget.set(targetWorldX + 0.12, 1.48, 2.55);
        camLookTarget.set(targetWorldX, 1.36, 0);
        fov = 34;
      } else if (activeShot === "medium") {
        camPosTarget.set(targetWorldX, 1.42, 4.15);
        camLookTarget.set(targetWorldX, 1.05, 0);
        fov = 36;
      } else if (activeShot === "low") {
        camPosTarget.set(targetWorldX - 0.35, 0.65, 2.95);
        camLookTarget.set(targetWorldX, 1.42, 0);
        fov = 38;
      } else if (activeShot === "side") {
        camPosTarget.set(targetWorldX + 2.35, 1.52, 1.85);
        camLookTarget.set(targetWorldX, 1.25, 0);
        fov = 34;
      } else if (activeShot === "tower") {
        camPosTarget.set(targetWorldX + 0.25, 4.4, 5.4);
        camLookTarget.set(targetWorldX, 0.85, -0.5);
        fov = 44;
      } else {
        // Wide / Follow / Custom
        const dist = 5.8 / Math.max(0.5, cam2d.zoom);
        const targetWorldY = Math.max(0.4, 1.15 + (sH / 2 - cam2d.panY) / 170);
        camPosTarget.set(targetWorldX, targetWorldY + 0.55, dist);
        camLookTarget.set(targetWorldX, targetWorldY - 0.05, 0);
        fov = 38;
      }

      const dampK = 1 - Math.exp(-7 * dt);
      camera.position.lerp(camPosTarget, dampK);
      camLookCur.lerp(camLookTarget, dampK);
      if (Math.abs(camera.fov - fov) > 0.05) {
        camera.fov = THREE.MathUtils.lerp(camera.fov, fov, dampK);
        camera.updateProjectionMatrix();
      }
      camera.lookAt(camLookCur);
      renderer.render(sc, camera);

      // Draw crisp Pointer Callouts & Speech Bubbles on HUD canvas
      const hCtx = hudRef.current?.getContext("2d");
      if (hCtx) {
        hCtx.clearRect(0, 0, sW, sH);
        for (const c of callouts) {
          drawRoundedCallout(hCtx, c.sx, c.sy, c.text, c.style, sW < 900 ? 0.9 : 1.05);
        }
      }

      uiAcc += dt;
      if (uiAcc > 0.1) {
        uiAcc = 0;
        if (Math.abs(clock2d.t - st.t) > 0.04) st.setT(clock2d.t);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (envRef.current) {
        sc.remove(envRef.current.group);
        envRef.current.dispose();
        envRef.current = null;
      }
      skyTexRef.current?.dispose();
      renderer.dispose();
      glCanvasRef = null;
    };
  }, []);

  // Sync actors into Three.js scene whenever actors array changes
  const actorSig = actors.map((a) => `${a.id}:${a.species}:${JSON.stringify(a.app)}`).join("|");
  useEffect(() => {
    const sc = sceneRef.current;
    if (!sc) return;
    actorsRef.current.forEach((h) => {
      sc.remove(h.root);
      h.dispose();
    });
    actorsRef.current.clear();
    for (const a of actors) {
      const rig = buildActor3DFlat(a);
      sc.add(rig.root);
      actorsRef.current.set(a.id, rig);
    }
  }, [actorSig]);

  // Sync objects into Three.js scene
  const objSig = objects.map((o) => `${o.id}:${o.family}:${o.palette}:${o.variant}`).join("|");
  useEffect(() => {
    const sc = sceneRef.current;
    if (!sc) return;
    objsRef.current.forEach((o) => {
      sc.remove(o.root);
      o.dispose();
    });
    objsRef.current.clear();
    for (const o of objects) {
      const obj = buildObject3DFlat(o);
      sc.add(obj.root);
      objsRef.current.set(o.id, obj);
    }
  }, [objSig]);

  // Mouse/Touch drag on 3D ground plane to select & move characters/objects!
  const raycaster = useRef(new THREE.Raycaster());
  const groundPlane = useRef(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0));
  const hitPt = useRef(new THREE.Vector3());

  const screenToNdc = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = glHostRef.current?.getBoundingClientRect();
    if (!rect) return null;
    return new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const ndc = screenToNdc(e);
    const cam = cameraRef.current;
    if (!ndc || !cam) return;
    raycaster.current.setFromCamera(ndc, cam);

    for (const a of actors) {
      const rig = actorsRef.current.get(a.id);
      if (!rig) continue;
      const hits = raycaster.current.intersectObject(rig.root, true);
      if (hits.length > 0) {
        select({ kind: "actor", id: a.id });
        if (!playing) {
          dragRef.current = { kind: "actor", id: a.id };
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        return;
      }
    }
    for (const o of objects) {
      const obj = objsRef.current.get(o.id);
      if (!obj) continue;
      const hits = raycaster.current.intersectObject(obj.root, true);
      if (hits.length > 0) {
        select({ kind: "object", id: o.id });
        if (!playing) {
          dragRef.current = { kind: "object", id: o.id };
          e.currentTarget.setPointerCapture(e.pointerId);
        }
        return;
      }
    }
    select(null);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const ndc = screenToNdc(e);
    const cam = cameraRef.current;
    if (!drag || !ndc || !cam) return;
    raycaster.current.setFromCamera(ndc, cam);
    if (raycaster.current.ray.intersectPlane(groundPlane.current, hitPt.current)) {
      const newX = Math.round(W / 2 + hitPt.current.x * 170);
      if (drag.kind === "actor") patchActor(drag.id, { x: newX });
      else patchObject(drag.id, { x: newX });
    }
  };

  const loadVillagePaddyDemo = () => {
    const st = useStudio2d.getState();
    const farmerId = uid();
    const elderId = uid();
    const buddyId = uid();
    const actorsNext = [
      {
        id: farmerId,
        name: "Ramesh (Farmer)",
        app: { ...appearanceFromIndex(5, "human"), hat: 8, hatColor: "#b91c1c", accentColor: "#f8fafc", outfit: 7, outfitColor: "#d4c38d", pants: "#0f766e", beard: false },
        species: "human" as const,
        x: 680,
        facing: -1 as const,
        scale: 1,
        depth: 1,
      },
      {
        id: elderId,
        name: "Elder Raju",
        app: { ...appearanceFromIndex(11, "human"), hair: "#e2e8f0", beardColor: "#e2e8f0", outfit: 7, outfitColor: "#f8fafc", pants: "#e2e8f0", hat: 0 },
        species: "human" as const,
        x: 340,
        facing: 1 as const,
        scale: 1,
        depth: 1,
      },
      {
        id: buddyId,
        name: "Suresh",
        app: { ...appearanceFromIndex(22, "human"), shirt: "#3b82f6", pants: "#1e293b", hat: 0 },
        species: "human" as const,
        x: 470,
        facing: 1 as const,
        scale: 1,
        depth: 1,
      },
    ];
    useStudio2d.setState({
      actors: actorsNext,
      objects: [],
      scene: { kind: 15, palette: 15 },
      sceneClips: [],
      clips: [
        { id: uid(), actorId: farmerId, start: 0, duration: 2.5, kind: "act", stance: "stand", gesture: "none", expression: "neutral", talk: false, speed: 1, intensity: 1, mirror: false, phase: 0, toX: 680, say: "WATER LET OUT", bubbleStyle: "callout" },
        { id: uid(), actorId: elderId, start: 2.5, duration: 2.5, kind: "act", stance: "stand", gesture: "point", expression: "surprised", talk: true, speed: 1, intensity: 1, mirror: false, phase: 0, toX: 340, say: "EMAYYA! FIELD DRYING!", bubbleStyle: "callout" },
        { id: uid(), actorId: farmerId, start: 5.0, duration: 3.0, kind: "act", stance: "stand", gesture: "wave", expression: "happy", talk: true, speed: 1, intensity: 1, mirror: false, phase: 0, toX: 680, say: "OORANTHA SHOCK!", bubbleStyle: "callout" },
      ],
      cameraClips: [
        { id: uid(), start: 0, duration: 2.5, shot: "tower", targetId: farmerId, smooth: true },
        { id: uid(), start: 2.5, duration: 2.5, shot: "face", targetId: elderId, smooth: true },
        { id: uid(), start: 5.0, duration: 3.0, shot: "wide", smooth: true },
      ],
      selected: { kind: "actor", id: farmerId },
    });
    st.setT(0);
    st.setPlaying(true);
  };

  const frame = fitAspect(box.w - 24, box.h - 24, W / H);

  return (
    <div ref={wrapRef} className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0a0c12]">
      <div
        className="relative overflow-hidden shadow-2xl ring-1 ring-white/10"
        style={{ width: frame.w, height: frame.h }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => { dragRef.current = null; }}
      >
        <div ref={glHostRef} className="h-full w-full" />
        <canvas ref={hudRef} className="pointer-events-none absolute inset-0 h-full w-full" />

        {/* Single-Row Top HUD */}
        <div className="pointer-events-none absolute inset-x-1.5 top-1.5 flex flex-nowrap items-center justify-between gap-1 overflow-hidden">
          <div className="flex shrink-0 items-center gap-1 rounded border border-white/10 bg-black/70 px-1.5 py-0.5 backdrop-blur-sm">
            <span className="text-[9px] font-semibold tracking-wide text-cyan-300">3D · {aspect}</span>
            <span className="text-[9px] text-slate-500">·</span>
            <span className={`rounded px-1 py-0.5 text-[8px] font-bold tracking-wide ${playing ? "bg-emerald-500 text-black" : "bg-cyan-400 text-black"}`}>
              {playing ? "PLAY" : "EDIT"}
            </span>
          </div>
          <div className="pointer-events-auto flex shrink-0 items-center gap-1 rounded border border-white/10 bg-black/70 p-0.5 backdrop-blur-sm">
            <button
              onClick={loadVillagePaddyDemo}
              className="flex items-center gap-1 rounded bg-emerald-500/20 px-1.5 py-0.5 text-[9px] font-bold text-emerald-200 hover:bg-emerald-500/35"
              title="Load 3D Village Paddy Field + Multi-Angle Camera Demo"
            >
              <Sparkles className="h-2.5 w-2.5" /> Paddy Demo
            </button>
            <button onClick={toggleFull} className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-semibold text-slate-200 hover:bg-white/10" title="Fullscreen">
              {full ? <Minimize2 className="h-2.5 w-2.5" /> : <Maximize2 className="h-2.5 w-2.5" />}
              <span className="hidden md:inline">{full ? "Exit" : "Full"}</span>
            </button>
          </div>
        </div>

        {/* Bottom-Center Quick 3D Camera Angle Bar */}
        <div className="pointer-events-auto absolute bottom-2 left-1/2 -translate-x-1/2 flex max-w-[96%] items-center gap-1 overflow-x-auto rounded-lg border border-white/15 bg-black/75 px-1.5 py-1 backdrop-blur-md shadow-xl">
          {(
            [
              { id: "wide", label: "Wide" },
              { id: "medium", label: "2-Shot" },
              { id: "close", label: "Chest Close" },
              { id: "face", label: "Face Close" },
              { id: "low", label: "Low Hero" },
              { id: "side", label: "Side Cut" },
              { id: "tower", label: "Drone" },
            ] as { id: CamShot; label: string }[]
          ).map((camBtn) => (
            <button
              key={camBtn.id}
              onClick={() => {
                const targetId =
                  liveCam.targetId ||
                  (selected?.kind === "actor" ? selected.id : actors[0]?.id);
                setLiveCam({ shot: camBtn.id, targetId: camBtn.id === "wide" ? undefined : targetId });
              }}
              className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold transition ${
                liveCam.shot === camBtn.id
                  ? "bg-cyan-400 text-black font-bold"
                  : "text-slate-300 hover:bg-white/10 hover:text-white"
              }`}
              title={`Preview 3D ${camBtn.label} camera angle`}
            >
              {camBtn.label}
            </button>
          ))}
          <select
            value={liveCam.targetId ?? ""}
            onChange={(e) => setLiveCam({ targetId: e.target.value || undefined })}
            className="shrink-0 rounded border border-white/15 bg-black/60 px-1.5 py-0.5 text-[10px] text-slate-200 outline-none"
            title="3D Camera Focus Character"
          >
            <option value="">Stage Center</option>
            {actors.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <button
            onClick={() =>
              addCameraClip({
                start: Math.round(clock2d.t * 10) / 10,
                duration: 2.5,
                shot: liveCam.shot,
                targetId: liveCam.targetId,
                smooth: true,
              })
            }
            className="shrink-0 rounded bg-cyan-500/25 border border-cyan-400/50 px-2 py-0.5 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/40"
            title="Pin this 3D camera cut to the Camera timeline track"
          >
            + Cut
          </button>
        </div>
      </div>
    </div>
  );
}
