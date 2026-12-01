import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { uid } from "../lib/util";
import { appearanceFromIndex } from "../twod/gen2d";
import { DEFAULT_SCALE, makeClip, NAMES_2D, type Sel2D } from "../twod/store2d";
import { autoDraftSvg, exportSvgTimeline } from "../twod/recorder2d";
import {
  AUTODRAFT_CHARACTERS,
  AUTODRAFT_TEMPLATES,
  type AutoDraftPreset,
  type TurnaroundAngle,
} from "./autodraftCatalog";
import type {
  Actor2D,
  Appearance,
  Aspect2D,
  AudioClip2D,
  CameraClip2D,
  Clip2D,
  Obj2D,
  Scene2D,
  SceneClip2D,
  Species,
} from "../twod/types2d";

export const adClock = { t: 0 };

export type StageBgMode = "white" | "scene";
export type SceneEffectMode = "none" | "vignette" | "spotlight" | "warm" | "cool";

function starterAutoDraft() {
  const james = AUTODRAFT_CHARACTERS[0]; // JAMES
  const a1 = uid();
  const actors: Actor2D[] = [
    {
      id: a1,
      name: james.name,
      app: { ...james.app },
      species: james.species,
      x: 640,
      facing: 1,
      scale: DEFAULT_SCALE,
      depth: 1,
      voicePreset: james.voicePreset,
    },
  ];
  const clips: Clip2D[] = [
    makeClip({
      actorId: a1,
      start: 0.2,
      duration: 2.8,
      kind: "act",
      stance: "stand",
      gesture: "wave",
      expression: "happy",
      talk: true,
      say: "Hi! Pick an angle & animation on the left!",
    }),
    makeClip({
      actorId: a1,
      start: 3.2,
      duration: 2.6,
      kind: "walk",
      toX: 860,
      expression: "happy",
      talk: false,
      say: "",
    }),
  ];
  const cameraClips: CameraClip2D[] = [
    { id: uid(), start: 0.2, duration: 2.8, shot: "medium", targetId: a1, zoom: 1.05, smooth: true, label: "3/4 Intro" },
    { id: uid(), start: 3.2, duration: 2.6, shot: "wide", zoom: 1.0, smooth: true, label: "Follow Walk" },
  ];
  return {
    actors,
    actorAngles: { [a1]: "three_quarter_front" } as Record<string, TurnaroundAngle>,
    actorPresetIds: { [a1]: james.id } as Record<string, string>,
    clips,
    objects: [] as Obj2D[],
    scene: { kind: 0, palette: 0 } as Scene2D,
    stageBgMode: "white" as StageBgMode,
    stageBgColor: "#ffffff",
    sceneEffect: "none" as SceneEffectMode,
    sceneClips: [] as SceneClip2D[],
    cameraClips,
    audioClips: [] as AudioClip2D[],
    selected: { kind: "actor", id: a1 } as Sel2D | null,
  };
}

export interface AutoDraftState {
  actors: Actor2D[];
  actorAngles: Record<string, TurnaroundAngle>;
  actorPresetIds: Record<string, string>;
  pinnedPresetIds: string[];
  customPresets: AutoDraftPreset[];
  objects: Obj2D[];
  clips: Clip2D[];
  sceneClips: SceneClip2D[];
  audioClips: AudioClip2D[];
  cameraClips: CameraClip2D[];
  scene: Scene2D;
  stageBgMode: StageBgMode;
  stageBgColor: string;
  sceneEffect: SceneEffectMode;
  aspect: Aspect2D;
  selected: Sel2D | null;
  pickWalkTargetForClipId: string | null;
  playing: boolean;
  loop: boolean;
  t: number;
  rec: "idle" | "recording" | "done";
  recLabel: string;

  addPresetActor: (preset: AutoDraftPreset, angle?: TurnaroundAngle, x?: number) => string;
  setActorAngle: (actorId: string, angle: TurnaroundAngle) => void;
  togglePinPreset: (presetId: string) => void;
  addCustomPreset: (preset: AutoDraftPreset) => void;
  setStageBgMode: (m: StageBgMode) => void;
  setStageBgColor: (c: string) => void;
  setSceneEffect: (e: SceneEffectMode) => void;
  applyTemplate: (templateId: string) => void;

  addActor: (appIndex: number, x?: number, species?: Species, customName?: string) => string;
  patchActor: (id: string, p: Partial<Actor2D>) => void;
  setAppearance: (id: string, p: Partial<Appearance>) => void;
  removeActor: (id: string) => void;
  addObject: (o: Partial<Obj2D> & { name: string; x: number; y: number }) => string;
  patchObject: (id: string, p: Partial<Obj2D>) => void;
  removeObject: (id: string) => void;
  addClip: (c: Partial<Clip2D> & { actorId: string; start: number }) => string;
  patchClip: (id: string, p: Partial<Clip2D>) => void;
  removeClip: (id: string) => void;
  addCameraClip: (c: Partial<CameraClip2D> & { start: number; duration: number }) => string;
  patchCameraClip: (id: string, p: Partial<CameraClip2D>) => void;
  removeCameraClip: (id: string) => void;
  addAudioClip: (c: Partial<AudioClip2D> & { actorId: string; start: number; duration: number; audioUrl: string }) => string;
  removeAudioClip: (id: string) => void;
  setScene: (s: Partial<Scene2D>) => void;
  setAspect: (a: Aspect2D) => void;
  select: (s: Sel2D | null) => void;
  setPickWalkTarget: (clipId: string | null) => void;
  setPlaying: (v: boolean) => void;
  setLoop: (v: boolean) => void;
  setT: (t: number) => void;
  setRec: (s: "idle" | "recording" | "done", label: string) => void;
  reset: () => void;
}

export const useAutoDraft = create<AutoDraftState>()(
  persist(
    (set, get) => ({
      ...starterAutoDraft(),
      pinnedPresetIds: ["james", "rohan", "priya"],
      customPresets: [],
      aspect: "16:9",
      pickWalkTargetForClipId: null,
      playing: false,
      loop: true,
      t: 0,
      rec: "idle",
      recLabel: "",

      addPresetActor: (preset, angle, x) => {
        const id = uid();
        const count = get().actors.length;
        const px = x ?? 360 + (count % 4) * 180;
        const a: Actor2D = {
          id,
          name: preset.name,
          app: { ...preset.app },
          species: preset.species,
          x: px,
          facing: count % 2 === 0 ? 1 : -1,
          scale: DEFAULT_SCALE * preset.scale,
          depth: 1,
          voicePreset: preset.voicePreset,
        };
        set((s) => ({
          actors: [...s.actors, a],
          actorAngles: { ...s.actorAngles, [id]: angle ?? preset.defaultAngle },
          actorPresetIds: { ...s.actorPresetIds, [id]: preset.id },
          selected: { kind: "actor", id },
        }));
        return id;
      },

      setActorAngle: (actorId, angle) =>
        set((s) => ({
          actorAngles: { ...s.actorAngles, [actorId]: angle },
        })),

      togglePinPreset: (presetId) =>
        set((s) => ({
          pinnedPresetIds: s.pinnedPresetIds.includes(presetId)
            ? s.pinnedPresetIds.filter((x) => x !== presetId)
            : [...s.pinnedPresetIds, presetId],
        })),

      addCustomPreset: (preset) =>
        set((s) => ({
          customPresets: [preset, ...s.customPresets],
          pinnedPresetIds: [...new Set([preset.id, ...s.pinnedPresetIds])],
        })),

      setStageBgMode: (stageBgMode) => set({ stageBgMode }),
      setStageBgColor: (stageBgColor) => set({ stageBgColor, stageBgMode: "white" }),
      setSceneEffect: (sceneEffect) => set({ sceneEffect }),

      applyTemplate: (templateId) => {
        const tpl = AUTODRAFT_TEMPLATES.find((t) => t.id === templateId);
        if (!tpl) return;
        const allPresets = [...get().customPresets, ...AUTODRAFT_CHARACTERS];
        const newActors: Actor2D[] = [];
        const newAngles: Record<string, TurnaroundAngle> = {};
        const newPresetIds: Record<string, string> = {};

        tpl.actorPresets.forEach((ap) => {
          const p = allPresets.find((x) => x.id === ap.presetId) ?? AUTODRAFT_CHARACTERS[0];
          const id = uid();
          newActors.push({
            id,
            name: p.name,
            app: { ...p.app },
            species: p.species,
            x: ap.x,
            facing: ap.facing,
            scale: DEFAULT_SCALE * p.scale,
            depth: 1,
            voicePreset: p.voicePreset,
          });
          newAngles[id] = ap.angle;
          newPresetIds[id] = p.id;
        });

        let cursor = 0.2;
        const newClips: Clip2D[] = [];
        const newCamClips: CameraClip2D[] = [];
        tpl.lines.forEach((line, idx) => {
          const act = newActors[line.actorIdx] ?? newActors[0];
          if (!act) return;
          newClips.push(
            makeClip({
              actorId: act.id,
              start: cursor,
              duration: line.duration,
              kind: line.moveToX !== undefined ? "walk" : "act",
              stance: line.stance,
              gesture: line.gesture,
              expression: line.expression,
              talk: !!line.say,
              say: line.say,
              toX: line.moveToX ?? act.x,
            }),
          );
          newCamClips.push({
            id: uid(),
            start: cursor,
            duration: line.duration,
            shot: idx % 2 === 0 ? "medium" : "close",
            targetId: act.id,
            zoom: idx % 2 === 0 ? 1.15 : 1.32,
            smooth: true,
            label: `${act.name} Shot`,
          });
          cursor += line.duration + 0.15;
        });

        adClock.t = 0;
        set({
          actors: newActors,
          actorAngles: newAngles,
          actorPresetIds: newPresetIds,
          clips: newClips,
          cameraClips: newCamClips,
          objects: [],
          scene: { kind: tpl.sceneKind, palette: tpl.scenePalette },
          stageBgMode: "scene",
          stageBgColor: tpl.bgColor,
          selected: newActors[0] ? { kind: "actor", id: newActors[0].id } : null,
          t: 0,
          playing: true,
        });
      },

      addActor: (appIndex, x = 640, species: Species = "human", customName?: string) => {
        const id = uid();
        const n = get().actors.length;
        const a: Actor2D = {
          id,
          name: customName?.trim() || NAMES_2D[(appIndex + n) % NAMES_2D.length],
          app: appearanceFromIndex(appIndex, species),
          species,
          x,
          facing: n % 2 === 0 ? 1 : -1,
          scale: species === "human" || species === "girl" ? DEFAULT_SCALE : 0.85,
          depth: 1,
          voicePreset: species === "girl" ? "female" : "male",
        };
        set((s) => ({
          actors: [...s.actors, a],
          actorAngles: { ...s.actorAngles, [id]: "three_quarter_front" },
          selected: { kind: "actor", id },
        }));
        return id;
      },
      patchActor: (id, p) => set((s) => ({ actors: s.actors.map((a) => (a.id === id ? { ...a, ...p } : a)) })),
      setAppearance: (id, p) => set((s) => ({ actors: s.actors.map((a) => (a.id === id ? { ...a, app: { ...a.app, ...p } } : a)) })),
      removeActor: (id) =>
        set((s) => ({
          actors: s.actors.filter((a) => a.id !== id),
          clips: s.clips.filter((c) => c.actorId !== id),
          audioClips: s.audioClips.filter((a) => a.actorId !== id),
          selected: s.selected?.id === id ? null : s.selected,
        })),
      addObject: (o) => {
        const obj: Obj2D = { id: uid(), family: 0, palette: 0, variant: 1, scale: 1, rotation: 0, flip: false, ...o };
        set((s) => ({ objects: [...s.objects, obj], selected: { kind: "object", id: obj.id } }));
        return obj.id;
      },
      patchObject: (id, p) => set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, ...p } : o)) })),
      removeObject: (id) =>
        set((s) => ({
          objects: s.objects.filter((o) => o.id !== id),
          clips: s.clips.filter((c) => c.actorId !== id),
          selected: s.selected?.id === id ? null : s.selected,
        })),
      addClip: (c) => {
        const clip = makeClip(c);
        set((s) => ({ clips: [...s.clips, clip], selected: { kind: "clip", id: clip.id } }));
        return clip.id;
      },
      patchClip: (id, p) => set((s) => ({ clips: s.clips.map((c) => (c.id === id ? { ...c, ...p } : c)) })),
      removeClip: (id) =>
        set((s) => ({
          clips: s.clips.filter((c) => c.id !== id),
          selected: s.selected?.id === id ? null : s.selected,
        })),
      addCameraClip: (c) => {
        const clip: CameraClip2D = { id: uid(), shot: "medium", zoom: 1.2, smooth: true, ...c };
        set((s) => ({ cameraClips: [...s.cameraClips, clip] }));
        return clip.id;
      },
      patchCameraClip: (id, p) => set((s) => ({ cameraClips: s.cameraClips.map((c) => (c.id === id ? { ...c, ...p } : c)) })),
      removeCameraClip: (id) => set((s) => ({ cameraClips: s.cameraClips.filter((c) => c.id !== id) })),
      addAudioClip: (c) => {
        const clip: AudioClip2D = { id: uid(), volume: 1, ...c };
        set((s) => ({ audioClips: [...s.audioClips, clip] }));
        return clip.id;
      },
      removeAudioClip: (id) => set((s) => ({ audioClips: s.audioClips.filter((c) => c.id !== id) })),
      setScene: (sc) => set((s) => ({ scene: { ...s.scene, ...sc }, stageBgMode: sc.image ? "scene" : s.stageBgMode })),
      setAspect: (a) => set({ aspect: a }),
      select: (selected) => set({ selected }),
      setPickWalkTarget: (pickWalkTargetForClipId) => set({ pickWalkTargetForClipId }),
      setPlaying: (playing) => set({ playing }),
      setLoop: (loop) => set({ loop }),
      setT: (t) => set({ t }),
      setRec: (rec, recLabel) => set({ rec, recLabel }),
      reset: () => {
        adClock.t = 0;
        set({ ...starterAutoDraft(), pickWalkTargetForClipId: null, playing: false, t: 0, rec: "idle", recLabel: "" });
      },
    }),
    {
      name: "autodraft-2d-project-v2",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        actors: s.actors,
        actorAngles: s.actorAngles,
        actorPresetIds: s.actorPresetIds,
        pinnedPresetIds: s.pinnedPresetIds,
        customPresets: s.customPresets,
        objects: s.objects,
        clips: s.clips,
        sceneClips: s.sceneClips,
        cameraClips: s.cameraClips,
        scene: s.scene,
        stageBgMode: s.stageBgMode,
        stageBgColor: s.stageBgColor,
        sceneEffect: s.sceneEffect,
        aspect: s.aspect,
      }),
    },
  ),
);

export function exportAutoDraftVideo(name: string): string | null {
  const st = useAutoDraft.getState();
  return exportSvgTimeline(name, "autodraft", {
    svg: autoDraftSvg,
    aspect: st.aspect,
    clips: st.clips,
    audioClips: st.audioClips,
    cameraClips: st.cameraClips,
    loop: st.loop,
    rec: st.rec,
    setLoop: st.setLoop,
    setT: st.setT,
    setRec: st.setRec,
    setPlaying: st.setPlaying,
    getRec: () => useAutoDraft.getState().rec,
    onClockReset: () => {
      adClock.t = 0;
    },
  });
}
