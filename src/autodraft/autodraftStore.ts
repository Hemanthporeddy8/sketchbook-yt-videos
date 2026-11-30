import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { uid } from "../lib/util";
import { appearanceFromIndex } from "../twod/gen2d";
import { groundOf } from "../twod/anim2d";
import { DEFAULT_SCALE, makeClip, NAMES_2D, type Sel2D } from "../twod/store2d";
import { autoDraftSvg, exportSvgTimeline } from "../twod/recorder2d";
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

function starterAutoDraft() {
  const a1 = uid();
  const a2 = uid();
  const actors: Actor2D[] = [
    { id: a1, name: "Ava", app: appearanceFromIndex(3, "girl"), species: "girl", x: 430, facing: 1, scale: DEFAULT_SCALE, depth: 1, voicePreset: "female" },
    { id: a2, name: "Ben", app: appearanceFromIndex(17, "human"), species: "human", x: 850, facing: -1, scale: DEFAULT_SCALE, depth: 1, voicePreset: "male" },
  ];
  const clips: Clip2D[] = [
    makeClip({ actorId: a1, start: 0.2, duration: 2.8, kind: "act", stance: "stand", gesture: "wave", expression: "happy", talk: true, say: "Welcome to AutoDraft 2D!" }),
    makeClip({ actorId: a2, start: 3.1, duration: 2.8, kind: "walk", toX: 670, expression: "surprised", talk: true, say: "Watch me walk & talk smoothly!" }),
    makeClip({ actorId: a1, start: 6.0, duration: 2.8, kind: "act", stance: "stand", gesture: "cheer", expression: "laugh", talk: true, say: "With full emotions & camera cuts!" }),
  ];
  const objects: Obj2D[] = [
    { id: uid(), name: "Tree", family: 0, palette: 0, variant: 1, x: 1120, y: groundOf("16:9"), scale: 1.2, rotation: 0, flip: false },
    { id: uid(), name: "Cloud", family: 5, palette: 0, variant: 1, x: 240, y: 165, scale: 1, rotation: 0, flip: false },
  ];
  const cameraClips: CameraClip2D[] = [
    { id: uid(), start: 0.2, duration: 2.8, shot: "close", targetId: a1, zoom: 1.35, smooth: true, label: "Ava Intro" },
    { id: uid(), start: 3.1, duration: 2.8, shot: "medium", targetId: a2, zoom: 1.22, smooth: true, label: "Ben Walks" },
    { id: uid(), start: 6.0, duration: 2.8, shot: "wide", zoom: 1.0, smooth: true, label: "Wide Finale" },
  ];
  return {
    actors,
    clips,
    objects,
    scene: { kind: 0, palette: 0 } as Scene2D,
    sceneClips: [] as SceneClip2D[],
    cameraClips,
    audioClips: [] as AudioClip2D[],
  };
}

export interface AutoDraftState {
  actors: Actor2D[];
  objects: Obj2D[];
  clips: Clip2D[];
  sceneClips: SceneClip2D[];
  audioClips: AudioClip2D[];
  cameraClips: CameraClip2D[];
  scene: Scene2D;
  aspect: Aspect2D;
  selected: Sel2D | null;
  pickWalkTargetForClipId: string | null;
  playing: boolean;
  loop: boolean;
  t: number;
  rec: "idle" | "recording" | "done";
  recLabel: string;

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
      aspect: "16:9",
      selected: null,
      pickWalkTargetForClipId: null,
      playing: false,
      loop: true,
      t: 0,
      rec: "idle",
      recLabel: "",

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
        set((s) => ({ actors: [...s.actors, a], selected: { kind: "actor", id } }));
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
        const clip: CameraClip2D = { id: uid(), shot: "medium", zoom: 1.25, smooth: true, ...c };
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
      setScene: (sc) => set((s) => ({ scene: { ...s.scene, ...sc } })),
      setAspect: (a) => set({ aspect: a }),
      select: (selected) => set({ selected }),
      setPickWalkTarget: (pickWalkTargetForClipId) => set({ pickWalkTargetForClipId }),
      setPlaying: (playing) => set({ playing }),
      setLoop: (loop) => set({ loop }),
      setT: (t) => set({ t }),
      setRec: (rec, recLabel) => set({ rec, recLabel }),
      reset: () => {
        adClock.t = 0;
        set({ ...starterAutoDraft(), selected: null, pickWalkTargetForClipId: null, playing: false, t: 0, rec: "idle", recLabel: "" });
      },
    }),
    {
      name: "autodraft-2d-project-v1",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        actors: s.actors,
        objects: s.objects,
        clips: s.clips,
        sceneClips: s.sceneClips,
        cameraClips: s.cameraClips,
        scene: s.scene,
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
