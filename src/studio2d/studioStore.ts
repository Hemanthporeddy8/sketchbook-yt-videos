import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { useStudioDirector } from "../mocaplab/studioDirectorStore";
import { uid } from "../lib/util";
import { evaluateCameraAt, evaluatePuppetAt } from "./mathAndPhysics";
import { PUPPET_TEMPLATES } from "./puppetRenderer";
import {
  createIdentityFFD,
  defaultIKTargets,
  defaultSmartBones,
  type CameraKeyframe25D,
  type DrawStroke,
  type EaseMode,
  type LightingSettings,
  type OnionSkinSettings,
  type PuppetKeyframe,
  type PuppetKind,
  type SceneEnvId,
  type StudioPuppet,
  type StudioTool,
} from "./studioTypes";
import type { Aspect } from "../lib/types";

export const studio2dClock = { t: 0 };
export let studio2dCanvas: HTMLCanvasElement | null = null;
export function setStudio2DCanvas(el: HTMLCanvasElement | null) {
  studio2dCanvas = el;
}

function makeStarterProject() {
  const lunaTpl = PUPPET_TEMPLATES[0];
  const lunaId = "st_luna";

  const kf0: PuppetKeyframe = {
    id: uid(),
    time: 0,
    ease: "easeInOut",
    x: 610,
    y: 485,
    scale: 1.05,
    squashX: 1,
    squashY: 1,
    facing: 1,
    smart: { ...defaultSmartBones(), headTurn: -0.25, headTilt: -5, smile: 0.55, browMood: 0.45, mouthOpen: 0.45 },
    ik: { ...defaultIKTargets(), handL: [-72, -32], handR: [84, -85] },
    ffd: createIdentityFFD(),
    handL: "relaxed",
    handR: "open",
    viseme: "AI",
    say: "Lights, Smart Bones & 2.5D depth!",
  };

  const kf1: PuppetKeyframe = {
    ...kf0,
    id: uid(),
    time: 1.6,
    ease: "overshoot",
    x: 650,
    y: 472,
    squashX: 0.96,
    squashY: 1.04,
    smart: { ...defaultSmartBones(), headTurn: 0.3, headTilt: 4, smile: 0.7, browMood: 0.65, mouthOpen: 0.65, eyeLookX: 0.25 },
    ik: { ...defaultIKTargets(), handL: [-62, -74], handR: [95, -52] },
    handR: "point",
    viseme: "O",
    say: "Real IK, FFD Warp & Onion Skin!",
  };

  const kf2: PuppetKeyframe = {
    ...kf0,
    id: uid(),
    time: 3.4,
    ease: "easeInOut",
    x: 635,
    y: 485,
    squashX: 1.05,
    squashY: 0.96,
    smart: { ...defaultSmartBones(), headTurn: 0.05, headTilt: -4, smile: 0.85, browMood: 0.25, mouthOpen: 0.15 },
    ik: { ...defaultIKTargets(), handL: [-68, -22], handR: [74, -44] },
    handR: "peace",
    viseme: "E",
    say: "",
  };

  const kf3: PuppetKeyframe = {
    ...kf2,
    id: uid(),
    time: 5.2,
    ease: "easeInOut",
    x: 640,
    y: 485,
    squashX: 1,
    squashY: 1,
    smart: { ...defaultSmartBones(), headTurn: 0.12, smile: 0.6, mouthOpen: 0 },
    handR: "relaxed",
    viseme: "rest",
    say: "",
  };

  const puppets: StudioPuppet[] = [
    {
      id: lunaId,
      name: "Luna",
      kind: lunaTpl.kind,
      zOrder: 1,
      colors: { ...lunaTpl.colors },
      springs: { stiffness: 145, damping: 8.5, hairBounce: 1.15, hatBounce: 1, scarfBounce: 1 },
      keyframes: [kf0, kf1, kf2, kf3],
    },
  ];

  const cameraKeyframes: CameraKeyframe25D[] = [
    { id: uid(), time: 0, ease: "easeInOut", x: -45, y: -15, zoom: 1.0, tilt: 0, parallax: 1.2 },
    { id: uid(), time: 2.2, ease: "easeInOut", x: 18, y: -28, zoom: 1.28, tilt: -2, parallax: 1.35 },
    { id: uid(), time: 5.2, ease: "easeInOut", x: 0, y: 0, zoom: 1.08, tilt: 0, parallax: 1.2 },
  ];

  // Sample hand-drawn sparkle highlight on early frames (shows onion skin / draw layer right away)
  const drawFrames: Record<number, DrawStroke[]> = {
    12: [
      {
        id: uid(),
        tool: "pen",
        color: "#fef08a",
        width: 4,
        opacity: 0.9,
        points: [
          [750, 290],
          [775, 275],
          [795, 295],
        ],
      },
    ],
    13: [
      {
        id: uid(),
        tool: "pen",
        color: "#fde047",
        width: 5,
        opacity: 0.95,
        points: [
          [760, 278],
          [792, 260],
          [814, 286],
        ],
      },
    ],
  };

  return {
    sceneEnv: "sunset-cabin" as SceneEnvId,
    lighting: {
      bloom: 0.95,
      rimLight: 0.85,
      rimColor: "#fed7aa",
      vignette: 0.52,
      dust: true,
      exposure: 1.05,
    } as LightingSettings,
    puppets,
    selectedPuppetId: lunaId,
    cameraKeyframes,
    drawFrames,
  };
}

export interface Studio2DState {
  aspect: Aspect;
  fps: number;
  duration: number;
  time: number;
  playing: boolean;
  loop: boolean;
  tool: StudioTool;
  sceneEnv: SceneEnvId;
  lighting: LightingSettings;
  puppets: StudioPuppet[];
  selectedPuppetId: string | null;
  cameraKeyframes: CameraKeyframe25D[];
  drawFrames: Record<number, DrawStroke[]>;
  onionSkin: OnionSkinSettings;
  brushColor: string;
  brushWidth: number;
  rec: "idle" | "recording" | "done";
  recLabel: string;

  setAspect: (a: Aspect) => void;
  setTime: (t: number) => void;
  setPlaying: (v: boolean) => void;
  setLoop: (v: boolean) => void;
  setTool: (t: StudioTool) => void;
  setSceneEnv: (id: SceneEnvId) => void;
  setLighting: (patch: Partial<LightingSettings>) => void;
  selectPuppet: (id: string | null) => void;
  addPuppet: (kind: PuppetKind) => string;
  removePuppet: (id: string) => void;
  patchPuppetColors: (id: string, colors: Partial<StudioPuppet["colors"]>) => void;
  patchPuppetSprings: (id: string, springs: Partial<StudioPuppet["springs"]>) => void;

  upsertPuppetKeyframeAt: (
    puppetId: string,
    time: number,
    patch: Partial<Omit<PuppetKeyframe, "id" | "time">> & { ease?: EaseMode },
  ) => void;
  deletePuppetKeyframe: (puppetId: string, kfId: string) => void;

  upsertCameraKeyframeAt: (time: number, patch: Partial<Omit<CameraKeyframe25D, "id" | "time">>) => void;
  deleteCameraKeyframe: (kfId: string) => void;

  addDrawStroke: (frame: number, stroke: DrawStroke) => void;
  clearDrawFrame: (frame: number) => void;
  copyPrevDrawFrame: (frame: number) => void;
  setOnionSkin: (patch: Partial<OnionSkinSettings>) => void;
  setBrushColor: (c: string) => void;
  setBrushWidth: (w: number) => void;
  setRec: (rec: "idle" | "recording" | "done", label: string) => void;
  reset: () => void;
}

export const useStudioPro2D = create<Studio2DState>()(
  persist(
    (set, get) => ({
      ...makeStarterProject(),
      aspect: "16:9",
      fps: 24,
      duration: 6,
      time: 0,
      playing: false,
      loop: true,
      tool: "ik",
      onionSkin: { enabled: true, prevCount: 2, nextCount: 2, opacity: 0.45 },
      brushColor: "#fef08a",
      brushWidth: 5,
      rec: "idle",
      recLabel: "",

      setAspect: (aspect) => set({ aspect }),
      setTime: (time) => {
        studio2dClock.t = time;
        set({ time });
      },
      setPlaying: (playing) => set({ playing }),
      setLoop: (loop) => set({ loop }),
      setTool: (tool) => set({ tool }),
      setSceneEnv: (sceneEnv) => set({ sceneEnv }),
      setLighting: (patch) => set((s) => ({ lighting: { ...s.lighting, ...patch } })),
      selectPuppet: (selectedPuppetId) => set({ selectedPuppetId }),

      addPuppet: (kind) => {
        const tpl = PUPPET_TEMPLATES.find((p) => p.kind === kind) ?? PUPPET_TEMPLATES[0];
        const id = uid();
        const offset = (get().puppets.length % 3) * 160 - 120;
        const puppet: StudioPuppet = {
          id,
          name: tpl.name,
          kind: tpl.kind,
          zOrder: get().puppets.length + 1,
          colors: { ...tpl.colors },
          springs: { stiffness: 145, damping: 8.5, hairBounce: 1.15, hatBounce: 1.2, scarfBounce: 1.15 },
          keyframes: [
            {
              id: uid(),
              time: 0,
              ease: "easeInOut",
              x: 640 + offset,
              y: 485,
              scale: 1,
              squashX: 1,
              squashY: 1,
              facing: 1,
              smart: defaultSmartBones(),
              ik: defaultIKTargets(),
              ffd: createIdentityFFD(),
              handL: "relaxed",
              handR: "relaxed",
              viseme: "auto",
              say: "",
            },
          ],
        };
        set((s) => ({ puppets: [...s.puppets, puppet], selectedPuppetId: id }));
        return id;
      },

      removePuppet: (id) =>
        set((s) => {
          const rest = s.puppets.filter((p) => p.id !== id);
          return {
            puppets: rest,
            selectedPuppetId: s.selectedPuppetId === id ? rest[0]?.id ?? null : s.selectedPuppetId,
          };
        }),

      patchPuppetColors: (id, colors) =>
        set((s) => ({
          puppets: s.puppets.map((p) => (p.id === id ? { ...p, colors: { ...p.colors, ...colors } } : p)),
        })),

      patchPuppetSprings: (id, springs) =>
        set((s) => ({
          puppets: s.puppets.map((p) => (p.id === id ? { ...p, springs: { ...p.springs, ...springs } } : p)),
        })),

      upsertPuppetKeyframeAt: (puppetId, time, patch) =>
        set((s) => ({
          puppets: s.puppets.map((p) => {
            if (p.id !== puppetId) return p;
            const snapT = Math.round(time * 24) / 24;
            const idx = p.keyframes.findIndex((k) => Math.abs(k.time - snapT) < 0.07);
            const cur = evaluatePuppetAt(p.keyframes, snapT);
            const merged: PuppetKeyframe = {
              ...cur,
              ...patch,
              smart: patch.smart ? { ...cur.smart, ...patch.smart } : cur.smart,
              ik: patch.ik ? { ...cur.ik, ...patch.ik } : cur.ik,
              ffd: patch.ffd ? patch.ffd.map((pt) => [pt[0], pt[1]] as [number, number]) : cur.ffd,
              time: idx >= 0 ? p.keyframes[idx].time : snapT,
              id: idx >= 0 ? p.keyframes[idx].id : uid(),
            };
            const nextKfs =
              idx >= 0
                ? p.keyframes.map((k, i) => (i === idx ? merged : k))
                : [...p.keyframes, merged].sort((a, b) => a.time - b.time);
            return { ...p, keyframes: nextKfs };
          }),
          duration: Math.max(s.duration, Math.ceil(time + 1)),
        })),

      deletePuppetKeyframe: (puppetId, kfId) =>
        set((s) => ({
          puppets: s.puppets.map((p) => {
            if (p.id !== puppetId || p.keyframes.length <= 1) return p;
            return { ...p, keyframes: p.keyframes.filter((k) => k.id !== kfId) };
          }),
        })),

      upsertCameraKeyframeAt: (time, patch) =>
        set((s) => {
          const snapT = Math.round(time * 24) / 24;
          const idx = s.cameraKeyframes.findIndex((k) => Math.abs(k.time - snapT) < 0.08);
          const cur = evaluateCameraAt(s.cameraKeyframes, snapT);
          const merged: CameraKeyframe25D = {
            ...cur,
            ...patch,
            time: idx >= 0 ? s.cameraKeyframes[idx].time : snapT,
            id: idx >= 0 ? s.cameraKeyframes[idx].id : uid(),
          };
          const next =
            idx >= 0
              ? s.cameraKeyframes.map((k, i) => (i === idx ? merged : k))
              : [...s.cameraKeyframes, merged].sort((a, b) => a.time - b.time);
          return { cameraKeyframes: next };
        }),

      deleteCameraKeyframe: (kfId) =>
        set((s) => ({
          cameraKeyframes:
            s.cameraKeyframes.length <= 1
              ? s.cameraKeyframes
              : s.cameraKeyframes.filter((k) => k.id !== kfId),
        })),

      addDrawStroke: (frame, stroke) =>
        set((s) => ({
          drawFrames: {
            ...s.drawFrames,
            [frame]: [...(s.drawFrames[frame] ?? []), stroke],
          },
        })),

      clearDrawFrame: (frame) =>
        set((s) => {
          const copy = { ...s.drawFrames };
          delete copy[frame];
          return { drawFrames: copy };
        }),

      copyPrevDrawFrame: (frame) =>
        set((s) => {
          const prev = s.drawFrames[frame - 1];
          if (!prev || prev.length === 0) return s;
          return {
            drawFrames: {
              ...s.drawFrames,
              [frame]: prev.map((st) => ({ ...st, id: uid(), points: st.points.map((pt) => [pt[0], pt[1]]) })),
            },
          };
        }),

      setOnionSkin: (patch) => set((s) => ({ onionSkin: { ...s.onionSkin, ...patch } })),
      setBrushColor: (brushColor) => set({ brushColor }),
      setBrushWidth: (brushWidth) => set({ brushWidth }),
      setRec: (rec, recLabel) => set({ rec, recLabel }),

      reset: () => {
        studio2dClock.t = 0;
        set({ ...makeStarterProject(), time: 0, playing: false, rec: "idle", recLabel: "" });
      },
    }),
    {
      name: "pixelstage-studio2d-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        aspect: s.aspect,
        fps: s.fps,
        duration: s.duration,
        sceneEnv: s.sceneEnv,
        lighting: s.lighting,
        puppets: s.puppets,
        cameraKeyframes: s.cameraKeyframes,
        drawFrames: s.drawFrames,
        onionSkin: s.onionSkin,
      }),
    },
  ),
);

export function exportStudio2DVideo(name: string): string | null {
  const st = useStudioPro2D.getState();
  if (!studio2dCanvas) return "Studio 2D canvas is not ready yet.";
  if (typeof MediaRecorder === "undefined") return "Video export needs Chrome or Edge.";
  if (st.rec === "recording") return null;

  try {
    const stream = studio2dCanvas.captureStream(st.fps);
    const types = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    const mime = types.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
    const mr = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 6_000_000 });
    const chunks: BlobPart[] = [];
    mr.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    mr.onstop = () => {
      const blob = new Blob(chunks, { type: mime || "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(name || "studio-2d").replace(/[^\w-]+/g, "_")}.webm`;
      a.click();
      useStudioDirector.getState().addTake({
        title: `${name || "Studio 2D"} (${st.duration}s)`,
        url,
        styleLabel: "Studio · 2D",
        ratio: st.aspect === "9:16" ? "9:16" : "16:9",
        durationSec: Math.max(1, Math.round(st.duration)),
      });
      stream.getTracks().forEach((t) => t.stop());
      useStudioPro2D.getState().setRec("done", "Saved + sent to Video Editor!");
      setTimeout(() => useStudioPro2D.getState().setRec("idle", ""), 4000);
    };

    st.setRec("recording", "Rendering Studio 2D...");
    st.setTime(0);
    st.setPlaying(true);
    mr.start(250);

    const endMs = Math.max(2000, st.duration * 1000);
    window.setTimeout(() => {
      useStudioPro2D.getState().setPlaying(false);
      if (mr.state !== "inactive") mr.stop();
    }, endMs);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : "Could not record Studio 2D video.";
  }
}
