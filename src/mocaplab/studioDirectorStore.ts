import { create } from "zustand";
import type { SculptedActorPalette } from "./sculptedRig";
import type { ActionPreset, StageCastItem, StagePropItem, StageSetId } from "./stageExtras";
import type { BodyFraming, DirectorCameraId } from "./Mocap3DStage";

/* -------------------------------------------------------------------------- */
/* Shared Studio Director Store                                               */
/* Unifies all 5 tabs: 3D Film Lot, 2D Live Puppet, Characters, Sets & Props, */
/* and Takes & Export — persisted locally for your personal channel cast.     */
/* -------------------------------------------------------------------------- */

export interface CustomCharacter {
  id: string;
  name: string;
  role: string;
  palette: SculptedActorPalette;
  glbUrl?: string | null;
  glbName?: string | null;
}

export interface StageActorSlot {
  slotId: string;
  characterId: string;
  x: number; // world X (-2.4 .. 2.4)
  z: number; // world Z (-1.2 .. 0.9)
  facing: number; // yaw radians
  action: ActionPreset;
}

export interface SavedScenePreset {
  id: string;
  name: string;
  stageSet: StageSetId;
  stageProps: StagePropItem[];
  stageAnimals: StageCastItem[];
}

export interface RecordedTake {
  id: string;
  title: string;
  url: string;
  styleLabel: string;
  ratio: "9:16" | "16:9";
  durationSec: number;
  createdAt: number;
}

export type PuppetFxKind = "none" | "shock" | "rage" | "smirk" | "blush";
export type GreenScreenMode = "off" | "full" | "board";
export type ArtStyle2D = "folk2d" | "classic2d";

export interface DirectorActionClip {
  id: string;
  slotId: string;
  action: ActionPreset;
  startSec: number;
  durationSec: number;
}

export interface DirectorCameraOrbit {
  yaw: number;
  pitch: number;
  dist: number;
  panX: number;
  panY: number;
}

export interface DirectorCameraClip {
  id: string;
  startSec: number;
  durationSec: number;
  label: string;
  camId: DirectorCameraId | "custom";
  orbit?: DirectorCameraOrbit;
}

const STORAGE_KEY = "pixelstage_director_v1";

export const STARTER_CHARACTERS: CustomCharacter[] = [
  {
    id: "char-rohan",
    name: "Rohan",
    role: "Comedy Host",
    palette: {
      skin: "#e3ab82",
      skinShadow: "#cf8f66",
      hair: "#1d1a26",
      iris: "#2d7dd2",
      lip: "#c26c63",
      outfitMain: "#e05a3a",
      outfitAccent: "#f5c26b",
      trimMetal: "#e2e8f0",
    },
  },
  {
    id: "char-priya",
    name: "Priya",
    role: "Co-Star Friend",
    palette: {
      skin: "#eab996",
      skinShadow: "#d49c78",
      hair: "#3c2419",
      iris: "#10b981",
      lip: "#c46b68",
      outfitMain: "#1f4e5f",
      outfitAccent: "#f4a261",
      trimMetal: "#e2b857",
      glasses: true,
      modelHint: "female",
    },
  },
  {
    id: "char-arjun",
    name: "Arjun",
    role: "Mythic Warrior",
    palette: {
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
  },
  {
    id: "char-vikram",
    name: "Vikram",
    role: "Boss / Villain",
    palette: {
      skin: "#d7a07a",
      skinShadow: "#bc815b",
      hair: "#11131a",
      iris: "#ef4444",
      lip: "#a95c5a",
      outfitMain: "#24283b",
      outfitAccent: "#7c3aed",
      trimMetal: "#cbd5e1",
      glasses: true,
    },
  },
  {
    id: "char-ramesh",
    name: "Ramesh",
    role: "Village Farmer (Shorts)",
    palette: {
      skin: "#b97a52",
      skinShadow: "#945a38",
      hair: "#141418",
      iris: "#451a03",
      lip: "#8c4a42",
      outfitMain: "#d4c38d",
      outfitAccent: "#0f766e",
      trimMetal: "#e2e8f0",
      turban: true,
      mustache: true,
    },
  },
  {
    id: "char-lakshmi",
    name: "Lakshmi",
    role: "Village Elder",
    palette: {
      skin: "#c68963",
      skinShadow: "#9f6644",
      hair: "#d1d5db",
      iris: "#451a03",
      lip: "#9f5b55",
      outfitMain: "#f8fafc",
      outfitAccent: "#e2e8f0",
      trimMetal: "#cbd5e1",
      mustache: true,
    },
  },
  {
    id: "char-mochi",
    name: "Mochi",
    role: "Non-Human · Clay Blob",
    palette: {
      skin: "#38bdf8",
      skinShadow: "#0284c7",
      hair: "#0f172a",
      iris: "#2563eb",
      lip: "#f43f5e",
      outfitMain: "#38bdf8",
      outfitAccent: "#fde047",
      trimMetal: "#e2e8f0",
      actorForm: "blob",
    },
  },
  {
    id: "char-brew",
    name: "Brew",
    role: "Non-Human · Talking Coffee",
    palette: {
      skin: "#b45309",
      skinShadow: "#92400e",
      hair: "#1e1b18",
      iris: "#16a34a",
      lip: "#e11d48",
      outfitMain: "#d97706",
      outfitAccent: "#f59e0b",
      trimMetal: "#e2e8f0",
      actorForm: "coffee",
    },
  },
  {
    id: "char-whiskers",
    name: "Whiskers",
    role: "Non-Human · Talking Cat",
    palette: {
      skin: "#fb923c",
      skinShadow: "#ea580c",
      hair: "#1c1917",
      iris: "#10b981",
      lip: "#f43f5e",
      outfitMain: "#fb923c",
      outfitAccent: "#fed7aa",
      trimMetal: "#e2e8f0",
      actorForm: "cat",
    },
  },
  {
    id: "char-inspector",
    name: "Inspector Dev",
    role: "Police Cop",
    palette: {
      skin: "#d1936b",
      skinShadow: "#b2764f",
      hair: "#14161f",
      iris: "#3b82f6",
      lip: "#a85a54",
      outfitMain: "#a16207",
      outfitAccent: "#1e293b",
      trimMetal: "#facc15",
      mustache: true,
    },
  },
  {
    id: "char-doctor",
    name: "Dr. Maya",
    role: "Medical Explainer",
    palette: {
      skin: "#eab996",
      skinShadow: "#d49c78",
      hair: "#271710",
      iris: "#0ea5e9",
      lip: "#c46b68",
      outfitMain: "#f8fafc",
      outfitAccent: "#0284c7",
      trimMetal: "#38bdf8",
      glasses: true,
      modelHint: "female",
    },
  },
  {
    id: "char-prof",
    name: "Prof. Verma",
    role: "Tech Mentor",
    palette: {
      skin: "#c68963",
      skinShadow: "#a16845",
      hair: "#cbd5e1",
      iris: "#6366f1",
      lip: "#9f5b55",
      outfitMain: "#334155",
      outfitAccent: "#f59e0b",
      trimMetal: "#e2e8f0",
      glasses: true,
      mustache: true,
    },
  },
  {
    id: "char-ninja",
    name: "Kuro",
    role: "Stealth Warrior",
    palette: {
      skin: "#e3ab82",
      skinShadow: "#cf8f66",
      hair: "#0f172a",
      iris: "#ef4444",
      lip: "#b35c56",
      outfitMain: "#111827",
      outfitAccent: "#dc2626",
      trimMetal: "#e2e8f0",
      warriorArmor: true,
    },
  },
  {
    id: "char-cyber",
    name: "Nova",
    role: "AI Cyber Hero",
    palette: {
      skin: "#cbd5e1",
      skinShadow: "#94a3b8",
      hair: "#38bdf8",
      iris: "#22d3ee",
      lip: "#64748b",
      outfitMain: "#0f172a",
      outfitAccent: "#38bdf8",
      trimMetal: "#38bdf8",
      actorForm: "robot",
    },
  },
  {
    id: "char-froggo",
    name: "Hoppy",
    role: "Non-Human · Frog",
    palette: {
      skin: "#22c55e",
      skinShadow: "#15803d",
      hair: "#0f172a",
      iris: "#facc15",
      lip: "#fb7185",
      outfitMain: "#22c55e",
      outfitAccent: "#bbf7d0",
      trimMetal: "#facc15",
      actorForm: "frog",
    },
  },
  {
    id: "char-ktb-rakshas",
    name: "Rakshas",
    role: "Folk Giant (KTB Style)",
    palette: {
      skin: "#5b5e94",
      skinShadow: "#424473",
      hair: "#121118",
      iris: "#6b210f",
      lip: "#e8dfc5",
      outfitMain: "#eab308",
      outfitAccent: "#ea580c",
      trimMetal: "#facc15",
      mustache: true,
      folkArchetype: "rakshas",
    },
  },
  {
    id: "char-ktb-king",
    name: "Raja Sethji",
    role: "Folk King (KTB Style)",
    palette: {
      skin: "#f2a866",
      skinShadow: "#d98744",
      hair: "#3d2417",
      iris: "#451a03",
      lip: "#b45339",
      outfitMain: "#5c3a2a",
      outfitAccent: "#facc15",
      trimMetal: "#fbbf24",
      mustache: true,
      folkArchetype: "king",
    },
  },
  {
    id: "char-ktb-rani",
    name: "Rani Tara",
    role: "Folk Queen (KTB Style)",
    palette: {
      skin: "#eab996",
      skinShadow: "#d49c78",
      hair: "#18131a",
      iris: "#3f1d0b",
      lip: "#be3448",
      outfitMain: "#b91c1c",
      outfitAccent: "#facc15",
      trimMetal: "#fbbf24",
      modelHint: "female",
      folkArchetype: "rani",
    },
  },
  {
    id: "char-ktb-gopal",
    name: "Gopal",
    role: "Folk Villager (KTB Style)",
    palette: {
      skin: "#d49363",
      skinShadow: "#b57245",
      hair: "#16141a",
      iris: "#29160a",
      lip: "#9c4d3e",
      outfitMain: "#f5ebd6",
      outfitAccent: "#15803d",
      trimMetal: "#f59e0b",
      mustache: true,
      folkArchetype: "villager",
    },
  },
];

const STARTER_SLOTS: StageActorSlot[] = [
  { slotId: "slot-1", characterId: "char-rohan", x: -0.58, z: 0, facing: 0.22, action: "live" },
  { slotId: "slot-2", characterId: "char-priya", x: 0.68, z: -0.14, facing: -0.38, action: "live" },
];

const STARTER_PRESETS: SavedScenePreset[] = [
  {
    id: "preset-ktb-dinner",
    name: "Palace Rice Feast (KTB)",
    stageSet: "palace",
    stageProps: [
      { id: "sp-ktb-1", kind: "carpet", slot: "center" },
      { id: "sp-ktb-2", kind: "basket", slot: "center" },
      { id: "sp-ktb-3", kind: "cutlery", slot: "left" },
    ],
    stageAnimals: [],
  },
  {
    id: "preset-ktb-palms",
    name: "Coconut Village (KTB)",
    stageSet: "coconut",
    stageProps: [
      { id: "sp-ktb-4", kind: "coconut", slot: "left" },
      { id: "sp-ktb-5", kind: "hut", slot: "right" },
    ],
    stageAnimals: [{ id: "sa-ktb-1", kind: "bird", slot: "right" }],
  },
  {
    id: "preset-podcast",
    name: "YouTube Podcast Desk",
    stageSet: "podcast",
    stageProps: [{ id: "sp-1", kind: "phone", slot: "right" }],
    stageAnimals: [],
  },
  {
    id: "preset-kurukshetra",
    name: "Mythic Temple Battle",
    stageSet: "temple",
    stageProps: [{ id: "sp-2", kind: "brazier", slot: "center" }],
    stageAnimals: [{ id: "sa-1", kind: "horse", slot: "left" }],
  },
  {
    id: "preset-park-walk",
    name: "Park Walk & Pet",
    stageSet: "park",
    stageProps: [{ id: "sp-3", kind: "tree", slot: "left" }],
    stageAnimals: [{ id: "sa-2", kind: "dog", slot: "right" }],
  },
];

interface PersistedShape {
  castLibrary?: CustomCharacter[];
  savedPresets?: SavedScenePreset[];
}

function loadPersisted(): PersistedShape {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as PersistedShape;
  } catch {
    return {};
  }
}

function savePersisted(castLibrary: CustomCharacter[], savedPresets: SavedScenePreset[]) {
  try {
    // Strip transient blob URLs before saving to localStorage
    const cleanCast = castLibrary.map((c) => ({
      ...c,
      glbUrl: null,
      palette: {
        ...c.palette,
        customObjectUrl: c.palette.customObjectUrl?.startsWith("blob:") ? null : c.palette.customObjectUrl,
      },
    }));
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ castLibrary: cleanCast, savedPresets }));
  } catch {
    // Ignore storage quota errors
  }
}

/** Shared high-frequency movement input state (read directly by 3D/2D render loops at 60fps with zero React re-renders). */
export const liveStageMove = {
  moveX: 0, // -1 left .. +1 right
  moveZ: 0, // -1 back .. +1 forward
  /** Live runtime positions by slotId updated smoothly each frame */
  positions: new Map<string, { x: number; z: number; facing: number; isWalking: boolean }>(),
};

/** High-frequency 60fps action timeline transport & clock synced by WebGL / Canvas2D stages. */
export const liveDirectorTimeline = {
  playing: false,
  time: 0,
  duration: 16,
  loop: true,
  scrubActive: false,
};

export function resolveClipActionAtTime(
  slotId: string,
  t: number,
  clips: DirectorActionClip[],
  fallback: ActionPreset,
  useClips: boolean,
): ActionPreset {
  if (!useClips || clips.length === 0) return fallback;
  let matched: DirectorActionClip | null = null;
  for (let i = 0; i < clips.length; i++) {
    const c = clips[i];
    if (c.slotId === slotId && t >= c.startSec - 0.001 && t < c.startSec + c.durationSec) {
      if (!matched || c.startSec >= matched.startSec) matched = c;
    }
  }
  return matched ? matched.action : fallback;
}

export function resolveCameraClipAtTime(
  t: number,
  clips: DirectorCameraClip[],
): DirectorCameraClip | null {
  if (clips.length === 0) return null;
  let matched: DirectorCameraClip | null = null;
  for (let i = 0; i < clips.length; i++) {
    const c = clips[i];
    if (t >= c.startSec - 0.001 && t < c.startSec + c.durationSec) {
      if (!matched || c.startSec >= matched.startSec) matched = c;
    }
  }
  return matched;
}

let idSeq = 100;
const nextId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${idSeq++}`;

export interface StudioDirectorState {
  // Cast Library & Stage Actors
  castLibrary: CustomCharacter[];
  stageActors: StageActorSlot[];
  activeActorSlotId: string;

  // Background, Props & Animals
  stageSet: StageSetId;
  greenScreen: boolean;
  greenScreenMode: GreenScreenMode;
  screenMediaUrl: string | null;
  screenMediaKind: "image" | "video";
  screenMediaName: string;
  customBgUrl: string | null;
  customBgKind: "image" | "video";
  customBgName: string;
  stageProps: StagePropItem[];

  // Interactive Character Action & Camera Timeline
  actionClips: DirectorActionClip[];
  cameraClips: DirectorCameraClip[];
  timelineDuration: number;
  timelinePlaying: boolean;
  timelineTime: number;
  timelineLoop: boolean;
  timelineFollowsPlayhead: boolean;
  selectedClipId: string | null;
  selectedCamClipId: string | null;
  stageAnimals: StageCastItem[];
  savedPresets: SavedScenePreset[];

  // Shared Director Camera & Look Controls
  directorLook: "pbr" | "toon";
  artStyle2D: ArtStyle2D;
  steppedFps: boolean;
  directorCam: DirectorCameraId;
  bodyFraming: BodyFraming;
  frameRatio: "9:16" | "16:9";
  puppetFx: PuppetFxKind;

  // Recorded Takes
  takes: RecordedTake[];

  // Character CRUD
  addCharacter: (char: Omit<CustomCharacter, "id">) => CustomCharacter;
  updateCharacter: (id: string, patch: Partial<CustomCharacter>) => void;
  deleteCharacter: (id: string) => void;

  // Stage Actor Management
  addActorToStage: (characterId: string) => void;
  removeActorFromStage: (slotId: string) => void;
  setActiveActorSlot: (slotId: string) => void;
  setActiveActorAction: (action: ActionPreset) => void;
  resetActorPositions: () => void;

  // Set, Props & Animals Management
  setStageSet: (set: StageSetId) => void;
  setGreenScreen: (v: boolean) => void;
  setGreenScreenMode: (mode: GreenScreenMode) => void;
  setScreenMedia: (url: string | null, name?: string, kind?: "image" | "video") => void;
  setCustomBg: (url: string | null, name?: string, kind?: "image" | "video") => void;

  // Timeline Actions & Camera Keyframes
  addActionClip: (slotId: string, action: ActionPreset, startSec?: number, durationSec?: number) => DirectorActionClip;
  updateActionClip: (id: string, patch: Partial<DirectorActionClip>) => void;
  deleteActionClip: (id: string) => void;
  clearActionClips: () => void;
  selectActionClip: (id: string | null) => void;
  upsertCameraKeyframeAt: (
    startSec: number,
    data: { camId: DirectorCameraId | "custom"; label: string; orbit?: DirectorCameraOrbit; durationSec?: number },
  ) => DirectorCameraClip;
  updateCameraClip: (id: string, patch: Partial<DirectorCameraClip>) => void;
  deleteCameraClip: (id: string) => void;
  selectCameraClip: (id: string | null) => void;
  setTimelinePlaying: (playing: boolean) => void;
  setTimelineTime: (t: number) => void;
  setTimelineDuration: (dur: number) => void;
  setTimelineLoop: (loop: boolean) => void;
  setTimelineFollowsPlayhead: (v: boolean) => void;
  addProp: (kind: StagePropItem["kind"]) => void;
  updatePropSlot: (id: string, slot: StagePropItem["slot"]) => void;
  removeProp: (id: string) => void;
  clearProps: () => void;
  addAnimal: (kind: StageCastItem["kind"]) => void;
  updateAnimalSlot: (id: string, slot: StageCastItem["slot"]) => void;
  removeAnimal: (id: string) => void;
  clearAnimals: () => void;

  // Scene Presets
  saveScenePreset: (name: string) => void;
  applyScenePreset: (presetId: string) => void;
  deleteScenePreset: (presetId: string) => void;

  // Look & Camera Controls
  setDirectorLook: (look: "pbr" | "toon") => void;
  setArtStyle2D: (style: ArtStyle2D) => void;
  setSteppedFps: (v: boolean) => void;
  setDirectorCam: (cam: DirectorCameraId) => void;
  setBodyFraming: (f: BodyFraming) => void;
  setFrameRatio: (r: "9:16" | "16:9") => void;
  setPuppetFx: (fx: PuppetFxKind) => void;

  // Takes Bin
  addTake: (take: Omit<RecordedTake, "id" | "createdAt">) => void;
  renameTake: (id: string, title: string) => void;
  deleteTake: (id: string) => void;
}

const persisted = loadPersisted();
const initialCast: CustomCharacter[] = persisted.castLibrary?.length
  ? [
      ...persisted.castLibrary,
      ...STARTER_CHARACTERS.filter(
        (sc) => !persisted.castLibrary!.some((existing) => existing.id === sc.id),
      ),
    ]
  : STARTER_CHARACTERS;
const initialPresets = persisted.savedPresets?.length ? persisted.savedPresets : STARTER_PRESETS;

export const useStudioDirector = create<StudioDirectorState>()((set, get) => ({
  castLibrary: initialCast,
  stageActors: STARTER_SLOTS,
  activeActorSlotId: STARTER_SLOTS[0].slotId,

  stageSet: "studio",
  greenScreen: false,
  greenScreenMode: "off",
  screenMediaUrl: null,
  screenMediaKind: "image",
  screenMediaName: "",
  customBgUrl: null,
  customBgKind: "image",
  customBgName: "",
  stageProps: [],
  stageAnimals: [],
  savedPresets: initialPresets,

  actionClips: [
    { id: "clip-init-1", slotId: "slot-1", action: "explain", startSec: 0, durationSec: 4 },
    { id: "clip-init-2", slotId: "slot-1", action: "point", startSec: 4, durationSec: 3.5 },
    { id: "clip-init-3", slotId: "slot-1", action: "wave", startSec: 7.5, durationSec: 3.5 },
    { id: "clip-init-4", slotId: "slot-1", action: "bhangra", startSec: 11, durationSec: 5 },
    { id: "clip-init-5", slotId: "slot-2", action: "talk", startSec: 1.5, durationSec: 4.5 },
    { id: "clip-init-6", slotId: "slot-2", action: "thumbsup", startSec: 6, durationSec: 3.5 },
    { id: "clip-init-7", slotId: "slot-2", action: "dance", startSec: 11, durationSec: 5 },
  ],
  cameraClips: [
    { id: "cam-init-1", startSec: 0, durationSec: 5.5, label: "Wide Cast", camId: "wide" },
    { id: "cam-init-2", startSec: 5.5, durationSec: 5.5, label: "Chest Close", camId: "closeup" },
    { id: "cam-init-3", startSec: 11, durationSec: 5, label: "Wide Cast", camId: "wide" },
  ],
  timelineDuration: 16,
  timelinePlaying: false,
  timelineTime: 0,
  timelineLoop: true,
  timelineFollowsPlayhead: false,
  selectedClipId: null,
  selectedCamClipId: null,

  directorLook: "pbr",
  artStyle2D: "classic2d",
  steppedFps: true,
  directorCam: "wide",
  bodyFraming: "half",
  frameRatio: "16:9",
  puppetFx: "none",

  takes: [],

  addCharacter: (char) => {
    const created: CustomCharacter = { ...char, id: nextId("char") };
    const castLibrary = [...get().castLibrary, created];
    savePersisted(castLibrary, get().savedPresets);
    set({ castLibrary });
    return created;
  },

  updateCharacter: (id, patch) => {
    const castLibrary = get().castLibrary.map((c) => (c.id === id ? { ...c, ...patch } : c));
    savePersisted(castLibrary, get().savedPresets);
    set({ castLibrary });
  },

  deleteCharacter: (id) => {
    const st = get();
    if (st.castLibrary.length <= 1) return;
    const castLibrary = st.castLibrary.filter((c) => c.id !== id);
    const fallbackId = castLibrary[0].id;
    const stageActors = st.stageActors.map((a) =>
      a.characterId === id ? { ...a, characterId: fallbackId } : a,
    );
    savePersisted(castLibrary, st.savedPresets);
    set({ castLibrary, stageActors });
  },

  addActorToStage: (characterId) => {
    const st = get();
    if (st.stageActors.length >= 4) return;
    const idx = st.stageActors.length;
    const presets: Array<[number, number, number]> = [
      [-0.58, 0, 0.22],
      [0.68, -0.14, -0.38],
      [-1.5, -0.22, 0.34],
      [1.5, -0.22, -0.34],
    ];
    const [x, z, facing] = presets[idx % presets.length];
    const slot: StageActorSlot = {
      slotId: nextId("slot"),
      characterId,
      x,
      z,
      facing,
      action: "live",
    };
    set({
      stageActors: [...st.stageActors, slot],
      activeActorSlotId: slot.slotId,
    });
  },

  removeActorFromStage: (slotId) => {
    const st = get();
    if (st.stageActors.length <= 1) return;
    liveStageMove.positions.delete(slotId);
    const stageActors = st.stageActors.filter((a) => a.slotId !== slotId);
    const activeActorSlotId =
      st.activeActorSlotId === slotId ? stageActors[0].slotId : st.activeActorSlotId;
    set({ stageActors, activeActorSlotId });
  },

  setActiveActorSlot: (activeActorSlotId) => set({ activeActorSlotId }),

  setActiveActorAction: (action) => {
    const st = get();
    const needsFull =
      action === "walk" ||
      action === "run" ||
      action === "dance" ||
      action === "bhangra" ||
      action === "march" ||
      action === "jump" ||
      action === "kick" ||
      action === "punch" ||
      action === "hero" ||
      action === "sit";
    set({
      stageActors: st.stageActors.map((a) =>
        a.slotId === st.activeActorSlotId ? { ...a, action } : a,
      ),
      actionClips: st.selectedClipId
        ? st.actionClips.map((c) => (c.id === st.selectedClipId ? { ...c, action } : c))
        : st.actionClips,
      ...(st.selectedClipId ? {} : { timelineFollowsPlayhead: false }),
      ...(needsFull ? { bodyFraming: "full" as BodyFraming } : {}),
    });
  },

  resetActorPositions: () => {
    const st = get();
    liveStageMove.positions.clear();
    const presets: Array<[number, number, number]> = [
      [-0.58, 0, 0.22],
      [0.68, -0.14, -0.38],
      [-1.5, -0.22, 0.34],
      [1.5, -0.22, -0.34],
    ];
    set({
      stageActors: st.stageActors.map((a, i) => {
        const [x, z, facing] = presets[i % presets.length];
        return { ...a, x, z, facing, action: "live" };
      }),
    });
  },

  setStageSet: (stageSet) => set({ stageSet }),
  setGreenScreen: (greenScreen) =>
    set({ greenScreen, greenScreenMode: greenScreen ? "full" : "off" }),

  setGreenScreenMode: (greenScreenMode) =>
    set({ greenScreenMode, greenScreen: greenScreenMode === "full" }),

  setScreenMedia: (url, name = "", kind = "image") => {
    const prev = get().screenMediaUrl;
    if (prev && prev !== url && prev.startsWith("blob:")) URL.revokeObjectURL(prev);
    const curMode = get().greenScreenMode;
    set({
      screenMediaUrl: url,
      screenMediaName: url ? name : "",
      screenMediaKind: kind,
      greenScreenMode: url && curMode === "off" ? "board" : curMode,
      greenScreen: (url && curMode === "off" ? "board" : curMode) === "full",
    });
  },

  addActionClip: (slotId, action, startSec, durationSec = 3.0) => {
    const st = get();
    const start = Math.max(0, Math.round((startSec ?? st.timelineTime) * 10) / 10);
    const dur = Math.max(0.5, Math.round(durationSec * 10) / 10);
    const clip: DirectorActionClip = {
      id: nextId("clip"),
      slotId,
      action,
      startSec: start,
      durationSec: dur,
    };
    const nextDur = Math.max(st.timelineDuration, Math.ceil(start + dur + 1));
    liveDirectorTimeline.duration = nextDur;
    set({
      actionClips: [...st.actionClips, clip],
      timelineDuration: nextDur,
      selectedClipId: clip.id,
      timelineFollowsPlayhead: true,
    });
    return clip;
  },

  updateActionClip: (id, patch) =>
    set((st) => {
      const next = st.actionClips.map((c) => (c.id === id ? { ...c, ...patch } : c));
      const maxEnd = next.reduce((mx, c) => Math.max(mx, c.startSec + c.durationSec), 12);
      const dur = Math.max(st.timelineDuration, Math.ceil(maxEnd));
      liveDirectorTimeline.duration = dur;
      return { actionClips: next, timelineDuration: dur };
    }),

  deleteActionClip: (id) =>
    set((st) => ({
      actionClips: st.actionClips.filter((c) => c.id !== id),
      selectedClipId: st.selectedClipId === id ? null : st.selectedClipId,
    })),

  clearActionClips: () => set({ actionClips: [], selectedClipId: null, timelineFollowsPlayhead: false }),

  selectActionClip: (selectedClipId) => set({ selectedClipId, selectedCamClipId: null }),

  upsertCameraKeyframeAt: (startSec, data) => {
    const st = get();
    const t = Math.max(0, Math.round(startSec * 10) / 10);
    // Update active camera clip under/near t (within +-0.45s OR currently selected if playhead sits inside it)
    const idx = st.cameraClips.findIndex(
      (c) =>
        Math.abs(c.startSec - t) <= 0.45 ||
        (st.selectedCamClipId === c.id && t >= c.startSec && t < c.startSec + c.durationSec),
    );
    let resultClip: DirectorCameraClip;
    let nextClips: DirectorCameraClip[];
    if (idx >= 0) {
      resultClip = {
        ...st.cameraClips[idx],
        camId: data.camId,
        label: data.label,
        orbit: data.orbit,
      };
      nextClips = st.cameraClips.map((c, i) => (i === idx ? resultClip : c));
    } else {
      const dur = Math.max(1, data.durationSec ?? Math.min(4, st.timelineDuration - t || 3));
      resultClip = {
        id: nextId("cam"),
        startSec: t,
        durationSec: dur,
        label: data.label,
        camId: data.camId,
        orbit: data.orbit,
      };
      nextClips = [...st.cameraClips, resultClip].sort((a, b) => a.startSec - b.startSec);
    }
    const maxEnd = nextClips.reduce((mx, c) => Math.max(mx, c.startSec + c.durationSec), st.timelineDuration);
    liveDirectorTimeline.duration = Math.ceil(maxEnd);
    set({
      cameraClips: nextClips,
      timelineDuration: Math.ceil(maxEnd),
      selectedCamClipId: resultClip.id,
      selectedClipId: null,
      timelineFollowsPlayhead: true,
    });
    return resultClip;
  },

  updateCameraClip: (id, patch) =>
    set((st) => {
      const next = st.cameraClips.map((c) => (c.id === id ? { ...c, ...patch } : c));
      const maxEnd = next.reduce((mx, c) => Math.max(mx, c.startSec + c.durationSec), 12);
      const dur = Math.max(st.timelineDuration, Math.ceil(maxEnd));
      liveDirectorTimeline.duration = dur;
      return { cameraClips: next, timelineDuration: dur };
    }),

  deleteCameraClip: (id) =>
    set((st) => ({
      cameraClips: st.cameraClips.filter((c) => c.id !== id),
      selectedCamClipId: st.selectedCamClipId === id ? null : st.selectedCamClipId,
    })),

  selectCameraClip: (selectedCamClipId) => set({ selectedCamClipId, selectedClipId: null }),

  setTimelinePlaying: (timelinePlaying) => {
    liveDirectorTimeline.playing = timelinePlaying;
    set({ timelinePlaying, timelineFollowsPlayhead: timelinePlaying ? true : get().timelineFollowsPlayhead });
  },

  setTimelineTime: (t) => {
    const dur = Math.max(2, get().timelineDuration);
    const clamped = Math.max(0, Math.min(dur, t));
    liveDirectorTimeline.time = clamped;
    set({ timelineTime: clamped, timelineFollowsPlayhead: true });
  },

  setTimelineDuration: (dur) => {
    const safe = Math.max(4, Math.min(120, Math.round(dur)));
    liveDirectorTimeline.duration = safe;
    set({ timelineDuration: safe });
  },

  setTimelineLoop: (timelineLoop) => {
    liveDirectorTimeline.loop = timelineLoop;
    set({ timelineLoop });
  },

  setTimelineFollowsPlayhead: (timelineFollowsPlayhead) => set({ timelineFollowsPlayhead }),

  setCustomBg: (url, name = "", kind = "image") => {
    const prev = get().customBgUrl;
    if (prev && prev !== url) URL.revokeObjectURL(prev);
    set({
      customBgUrl: url,
      customBgName: url ? name : "",
      customBgKind: kind,
      greenScreen: url ? false : get().greenScreen,
    });
  },

  addProp: (kind) => {
    const st = get();
    const order: Array<"left" | "right" | "center"> = ["left", "right", "center"];
    const slot = order[st.stageProps.length % order.length];
    set({
      stageProps: [...st.stageProps, { id: nextId("prop"), kind, slot }],
      bodyFraming: "full",
    });
  },

  updatePropSlot: (id, slot) =>
    set((st) => ({
      stageProps: st.stageProps.map((p) => (p.id === id ? { ...p, slot } : p)),
    })),

  removeProp: (id) =>
    set((st) => ({
      stageProps: st.stageProps.filter((p) => p.id !== id),
    })),

  clearProps: () => set({ stageProps: [] }),

  addAnimal: (kind) => {
    const st = get();
    const slot: "left" | "right" = st.stageAnimals.length % 2 === 0 ? "right" : "left";
    set({
      stageAnimals: [...st.stageAnimals, { id: nextId("animal"), kind, slot }],
      bodyFraming: "full",
    });
  },

  updateAnimalSlot: (id, slot) =>
    set((st) => ({
      stageAnimals: st.stageAnimals.map((a) => (a.id === id ? { ...a, slot } : a)),
    })),

  removeAnimal: (id) =>
    set((st) => ({
      stageAnimals: st.stageAnimals.filter((a) => a.id !== id),
    })),

  clearAnimals: () => set({ stageAnimals: [] }),

  saveScenePreset: (name) => {
    const st = get();
    const cleanName = name.trim() || `My Set ${st.savedPresets.length + 1}`;
    const preset: SavedScenePreset = {
      id: nextId("preset"),
      name: cleanName,
      stageSet: st.stageSet,
      stageProps: st.stageProps.map((p) => ({ ...p })),
      stageAnimals: st.stageAnimals.map((a) => ({ ...a })),
    };
    const savedPresets = [preset, ...st.savedPresets];
    savePersisted(st.castLibrary, savedPresets);
    set({ savedPresets });
  },

  applyScenePreset: (presetId) => {
    const preset = get().savedPresets.find((p) => p.id === presetId);
    if (!preset) return;
    set({
      stageSet: preset.stageSet,
      stageProps: preset.stageProps.map((p) => ({ ...p, id: nextId("prop") })),
      stageAnimals: preset.stageAnimals.map((a) => ({ ...a, id: nextId("animal") })),
      bodyFraming: "full",
    });
  },

  deleteScenePreset: (presetId) => {
    const st = get();
    const savedPresets = st.savedPresets.filter((p) => p.id !== presetId);
    savePersisted(st.castLibrary, savedPresets);
    set({ savedPresets });
  },

  setDirectorLook: (directorLook) => set({ directorLook }),
  setArtStyle2D: (artStyle2D) => set({ artStyle2D }),
  setSteppedFps: (steppedFps) => set({ steppedFps }),
  setDirectorCam: (directorCam) => {
    const labels: Record<DirectorCameraId, string> = {
      face: "Face Close",
      closeup: "Chest Close",
      ots: "Over-Shoulder",
      wide: "Wide Cast",
      hero: "Low Hero",
      drone: "High Drone",
      side: "Side Cut",
      orbit360: "360° Orbit",
    };
    set({ directorCam });
    get().upsertCameraKeyframeAt(get().timelineTime, {
      camId: directorCam,
      label: labels[directorCam] ?? directorCam,
    });
  },
  setBodyFraming: (bodyFraming) => set({ bodyFraming }),
  setFrameRatio: (frameRatio) => set({ frameRatio }),
  setPuppetFx: (puppetFx) => set({ puppetFx }),

  addTake: (take) =>
    set((st) => ({
      takes: [{ ...take, id: nextId("take"), createdAt: Date.now() }, ...st.takes],
    })),

  renameTake: (id, title) =>
    set((st) => ({
      takes: st.takes.map((t) => (t.id === id ? { ...t, title } : t)),
    })),

  deleteTake: (id) =>
    set((st) => {
      const target = st.takes.find((t) => t.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return { takes: st.takes.filter((t) => t.id !== id) };
    }),
}));
