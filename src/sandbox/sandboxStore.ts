import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { CharacterConfig, Gizmo } from "../lib/types";
import { catalogById, defaultConfig } from "../lib/catalog";
import { uid } from "../lib/util";
import { ASSET_MAP } from "./assets";
import { defaultDialogue, type DLine } from "./dialogue";
import type { CamMode } from "./camera";

/* Sandbox is a separate workspace: nothing here is part of the film timeline. */

export type SandboxTool = "select" | "asset" | "block";
export type MechType = "none" | "spin" | "oscillate" | "bounce" | "forward";
export type Behavior = "idle" | "wander" | "patrol" | "vendor";
export type TimeOfDay = "dawn" | "day" | "golden" | "sunset" | "night";
export type BeatCameraMode = "wide" | "actor" | "object" | "orbit-sweep" | "birdseye";
export type BeatSoundCue = "none" | "chime" | "whoosh" | "footsteps" | "dramatic";

export interface EnvSettings {
  timeOfDay: TimeOfDay;
  fogDensity: number; // 0 to 1
  sunYaw: number; // degrees 0..360
  showGrid: boolean;
  snapGrid: 0 | 0.5 | 1 | 2;
}

export interface StoryBeat {
  id: string;
  title: string;
  duration: number;
  cameraMode: BeatCameraMode;
  cameraTargetId: string;
  speakerId: string; // actor id or "narrator" or ""
  line: string;
  expression: string;
  stance: string;
  gesture: string;
  moveToX?: number;
  moveToZ?: number;
  soundCue: BeatSoundCue;
}

export interface Mech {
  type: MechType;
  speed: number;
  amount: number;
  axis: "x" | "y" | "z";
}

export interface SObject {
  id: string;
  assetId: string;
  position: [number, number, number];
  rotationY: number;
  scale?: [number, number, number];
  color?: string;
  mech: Mech;
}

export const NO_MECH: Mech = { type: "none", speed: 1, amount: 0, axis: "y" };

export type Target =
  | { kind: "point"; x: number; z: number }
  | { kind: "actor"; id: string }
  | { kind: "player" }
  | { kind: "object"; id: string };

export type Cmd =
  | { id: string; type: "walk"; target: Target }
  | { id: "follow" | string; type: "follow"; target: Target; seconds: number }
  | { id: string; type: "face"; target: Target }
  | { id: string; type: "perform"; stance: string; gesture: string; seconds: number }
  | { id: string; type: "say"; text: string; seconds: number }
  | { id: string; type: "grab"; objectId: string | null }
  | { id: string; type: "drop" }
  | { id: string; type: "throw" }
  | { id: string; type: "wait"; seconds: number }
  | { id: string; type: "expression"; expression: string };

export interface SActor {
  id: string;
  name: string;
  catalogId: string;
  category: string;
  config: CharacterConfig;
  startX: number;
  startZ: number;
  startYaw: number;
  queue: Cmd[];
  role: string;
  behavior: Behavior;
  wanderRadius: number;
  greeting: string;
  dialogue: DLine[];
}

/** The conversation currently open in the viewport. */
export interface Convo {
  actorId: string;
  text: string;
  options: { label: string; idx: number }[];
  ended: boolean;
}

export const PLAYER_ID = "p-you";

/** Your character: deliberately different from every NPC (cyan hoodie, cap, white headphones). */
export const PLAYER_CONFIG: CharacterConfig = {
  ...defaultConfig("human"),
  skin: "#e0a66b",
  hair: "#1c1c2e",
  hairStyle: 3,
  top: "#0ea5e9",
  bottom: "#0f172a",
  shoes: "#f8fafc",
  hat: 1,
  hatColor: "#0ea5e9",
  accessory: 5,
  accessoryColor: "#22d3ee",
};

export const SANDBOX_COLORS = [
  "#94a3b8", "#f97316", "#ef4444", "#facc15", "#22c55e", "#06b6d4", "#3b82f6", "#a855f7",
  "#ec4899", "#f8fafc", "#1f2937", "#78716c", "#a16207", "#4ade80", "#38bdf8", "#f472b6",
];

export const DEFAULT_ENV: EnvSettings = {
  timeOfDay: "day",
  fogDensity: 0.35,
  sunYaw: 38,
  showGrid: true,
  snapGrid: 0.5,
};

interface Snap {
  objects: SObject[];
  blocks: Record<string, string>;
}

/** Fills in fields that older saves do not have, so every actor always has a role, dialogue and behaviour. */
export function fillActor(a: SActor): SActor {
  const role = a.role || "Villager";
  const dd = defaultDialogue(role, a.name);
  return {
    ...a,
    role,
    behavior: a.behavior ?? "idle",
    wanderRadius: a.wanderRadius ?? 4,
    greeting: a.greeting || dd.greeting,
    dialogue: a.dialogue && a.dialogue.length ? a.dialogue : dd.lines,
    startYaw: a.startYaw ?? 0,
  };
}

const mkAt = (assetId: string, x: number, y: number, z: number, yaw = 0, scale?: [number, number, number]): SObject => {
  const a = ASSET_MAP[assetId];
  const m = a?.mech;
  return {
    id: uid(),
    assetId,
    position: [x, y, z],
    rotationY: yaw,
    scale,
    color: a?.colorable ? "#f97316" : undefined,
    mech: m ? { type: m.type, speed: m.speed, amount: m.amount, axis: m.axis } : { ...NO_MECH },
  };
};

const mkActor = (
  id: string,
  catalogId: string,
  name: string,
  x: number,
  z: number,
  queue: Cmd[],
  extra: Partial<SActor> = {},
): SActor => {
  const e = catalogById(catalogId);
  return fillActor({
    id,
    name,
    catalogId,
    category: e?.category ?? "People",
    config: e?.config ?? defaultConfig("human"),
    startX: x,
    startZ: z,
    startYaw: 0,
    queue,
    role: "Villager",
    behavior: "idle",
    wanderRadius: 4,
    greeting: "",
    dialogue: [],
    ...extra,
  });
};

const playerActor = (): SActor =>
  fillActor({
    id: PLAYER_ID,
    name: "You",
    catalogId: "custom",
    category: "Player",
    config: PLAYER_CONFIG,
    startX: 0,
    startZ: 4,
    startYaw: 0,
    queue: [],
    role: "You",
    behavior: "idle",
    wanderRadius: 4,
    greeting: "",
    dialogue: [],
  });

const starterObjects = (): SObject[] => [
  mkAt("house-cottage-0", -11, 0, -11, Math.PI * 0.12),
  mkAt("house-shop-0", 12, 0, -11, -Math.PI * 0.15),
  mkAt("road-straight", 0, 0, -6),
  mkAt("road-straight", 0, 0, 0),
  mkAt("road-crosswalk", 0, 0, 6),
  mkAt("road-cross", 0, 0, 12),
  mkAt("car-sedan-0", 4.5, 0, 3, Math.PI / 2),
  mkAt("street-lamp", -4.2, 0, -2, Math.PI / 2),
  mkAt("street-lamp", 4.2, 0, 9, -Math.PI / 2),
  mkAt("bench", -5.2, 0, 4.5, Math.PI / 2),
  mkAt("tree-oak-l", 9.5, 0, -4),
  mkAt("tree-pine-s", -10, 0, 9),
  mkAt("tree-cherry-l", -15, 0, -4),
  mkAt("prop-fountain", -7, 0, 0),
  mkAt("prop-crate", -2.2, 0, -3.5),
  mkAt("prop-ball", 2.2, 0, -3),
];

const starterActors = (): SActor[] => [
  playerActor(),
  mkActor("a-kai", "p11", "Kai", -3.2, -1.5, [
    { id: uid(), type: "walk", target: { kind: "point", x: -0.5, z: 2.5 } },
    { id: uid(), type: "say", text: "Welcome to the town square!", seconds: 2.5 },
    { id: uid(), type: "perform", stance: "stand", gesture: "wave", seconds: 2.5 },
  ], { role: "Guard", behavior: "wander", wanderRadius: 4 }),
];

const starterBeats = (): StoryBeat[] => [
  {
    id: "beat-1",
    title: "Establishing Town",
    duration: 3.5,
    cameraMode: "orbit-sweep",
    cameraTargetId: "",
    speakerId: "narrator",
    line: "Morning light settles over the town square as our story begins.",
    expression: "neutral",
    stance: "stand",
    gesture: "none",
    soundCue: "chime",
  },
  {
    id: "beat-2",
    title: "Kai Greets You",
    duration: 3.8,
    cameraMode: "actor",
    cameraTargetId: "a-kai",
    speakerId: "a-kai",
    line: "Hey! The car is fueled up and ready—want to explore the valley?",
    expression: "happy",
    stance: "stand",
    gesture: "wave",
    moveToX: -1.4,
    moveToZ: 2.0,
    soundCue: "whoosh",
  },
  {
    id: "beat-3",
    title: "Your Answer",
    duration: 3.5,
    cameraMode: "actor",
    cameraTargetId: PLAYER_ID,
    speakerId: PLAYER_ID,
    line: "Let's roll! Show me where the road leads.",
    expression: "happy",
    stance: "stand",
    gesture: "thumbs-up",
    soundCue: "none",
  },
];

/** A market scene: stalls, a vendor who shops and grabs goods, and two NPCs who follow her. */
export function marketScene() {
  const objects: SObject[] = [
    mkAt("road-cross", 0, 0, 0),
    mkAt("road-straight", 0, 0, -6),
    mkAt("road-straight", 0, 0, 6),
    mkAt("prop-table", -6, 0, -3),
    mkAt("prop-boxes", -6, 0.75, -3),
    mkAt("prop-ball", -5.5, 0.75, -2.5),
    mkAt("prop-table", 6, 0, -3),
    mkAt("prop-barrel", 6.2, 0, -1.2),
    mkAt("prop-crate", 5.4, 0, -4.2),
    mkAt("prop-table", -6, 0, 4),
    mkAt("prop-ball", -6, 0.75, 4),
    mkAt("prop-table", 6, 0, 4),
    mkAt("prop-boxes", 6, 0.75, 4),
    mkAt("street-lamp", -9, 0, 0),
    mkAt("street-lamp", 9, 0, 0),
    mkAt("bin", -3, 0, -1),
    mkAt("tree-apple-l", -13, 0, -9),
    mkAt("tree-oak-s", 13, 0, -9),
    mkAt("tree-palm-s", 13, 0, 9),
    mkAt("bench", 3, 0, 8),
  ];
  const mia: Cmd[] = [
    { id: uid(), type: "walk", target: { kind: "point", x: -6, z: -1 } },
    { id: uid(), type: "say", text: "Let's go shopping!", seconds: 2.5 },
    { id: uid(), type: "grab", objectId: null },
    { id: uid(), type: "walk", target: { kind: "point", x: 4, z: -1 } },
    { id: uid(), type: "drop" },
    { id: uid(), type: "say", text: "Here you go!", seconds: 2 },
    { id: uid(), type: "perform", stance: "stand", gesture: "wave", seconds: 3 },
    { id: uid(), type: "walk", target: { kind: "point", x: 0, z: 5 } },
    { id: uid(), type: "say", text: "Follow me, everyone!", seconds: 2.5 },
  ];
  const kai: Cmd[] = [
    { id: uid(), type: "follow", target: { kind: "actor", id: "a-mia" }, seconds: 25 },
    { id: uid(), type: "perform", stance: "stand", gesture: "cheer", seconds: 3 },
  ];
  const zoe: Cmd[] = [
    { id: uid(), type: "wait", seconds: 1 },
    { id: uid(), type: "follow", target: { kind: "actor", id: "a-mia" }, seconds: 24 },
    { id: uid(), type: "perform", stance: "relaxed", gesture: "dance-groove", seconds: 4 },
  ];
  const actors: SActor[] = [
    playerActor(),
    mkActor("a-mia", "p3", "Mia the vendor", -4, -7, mia, { role: "Vendor", behavior: "vendor", wanderRadius: 3 }),
    mkActor("a-kai", "p11", "Kai", -5, -6, kai, { role: "Guard", behavior: "wander", wanderRadius: 3 }),
    mkActor("a-zoe", "m4", "Zoe", -3, -6, zoe, { role: "Kid", behavior: "idle" }),
  ];
  const storyBeats: StoryBeat[] = [
    {
      id: uid(),
      title: "Market Opens",
      duration: 3.5,
      cameraMode: "orbit-sweep",
      cameraTargetId: "",
      speakerId: "narrator",
      line: "At sunset, the village market fills with fresh crates and chatter.",
      expression: "neutral",
      stance: "stand",
      gesture: "none",
      soundCue: "chime",
    },
    {
      id: uid(),
      title: "Mia's Delivery",
      duration: 4,
      cameraMode: "actor",
      cameraTargetId: "a-mia",
      speakerId: "a-mia",
      line: "Fresh fruit and crates just arrived! Come take a look!",
      expression: "happy",
      stance: "stand",
      gesture: "explain",
      moveToX: -2,
      moveToZ: -1,
      soundCue: "whoosh",
    },
    {
      id: uid(),
      title: "Crowd Cheers",
      duration: 3.5,
      cameraMode: "actor",
      cameraTargetId: "a-zoe",
      speakerId: "a-zoe",
      line: "Best festival in the valley!",
      expression: "happy",
      stance: "relaxed",
      gesture: "cheer",
      soundCue: "none",
    },
  ];
  return { objects, actors, storyBeats };
}

export type SceneTemplateId = "starter" | "market" | "forest-camp" | "city-chase" | "desert-oasis";

function buildSceneTemplate(id: SceneTemplateId): {
  objects: SObject[];
  actors: SActor[];
  worldId: string;
  env: EnvSettings;
  storyBeats: StoryBeat[];
} {
  if (id === "market") {
    const m = marketScene();
    return {
      ...m,
      worldId: "village",
      env: { ...DEFAULT_ENV, timeOfDay: "golden", fogDensity: 0.3 },
    };
  }
  if (id === "forest-camp") {
    const objects: SObject[] = [
      mkAt("log-0", -2.2, 0, -1, 0.3),
      mkAt("log-1", 2.2, 0, -1, -0.35),
      mkAt("prop-lamp", 0, 0, -2.5),
      mkAt("crystal-0", 0, 0, -8, 0, [1.5, 1.5, 1.5]),
      mkAt("tree-pine-l", -8, 0, -6),
      mkAt("tree-pine-l", 8, 0, -7),
      mkAt("tree-willow-l", -11, 0, 4),
      mkAt("tree-oak-s", 10, 0, 6),
      mkAt("rock-2", -5, 0, -7),
      mkAt("rock-4", 5.5, 0, -7.5),
      mkAt("mush-0", -3.2, 0, -4),
      mkAt("mush-1", 3.4, 0, -4.5),
      mkAt("prop-crate", -4.2, 0, 2),
      mkAt("heli-0", 12, 0, 11, -0.8),
    ];
    const actors: SActor[] = [
      playerActor(),
      mkActor("a-scout", "p8", "Maya", -2, -2, [], { role: "Traveler", behavior: "idle", startYaw: 0.4 }),
      mkActor("a-ranger", "p11", "Liam", 2.5, -2.2, [], { role: "Guard", behavior: "patrol", startYaw: -0.5 }),
    ];
    const storyBeats: StoryBeat[] = [
      {
        id: uid(),
        title: "Deep Woods Discovery",
        duration: 4,
        cameraMode: "birdseye",
        cameraTargetId: "",
        speakerId: "narrator",
        line: "Dusk fell over Whispering Pines—and something beneath the clearing started glowing.",
        expression: "neutral",
        stance: "stand",
        gesture: "none",
        soundCue: "dramatic",
      },
      {
        id: uid(),
        title: "Maya Points Ahead",
        duration: 3.8,
        cameraMode: "actor",
        cameraTargetId: "a-scout",
        speakerId: "a-scout",
        line: "Look by those boulders! That cyan crystal wasn't here yesterday.",
        expression: "surprised",
        stance: "stand",
        gesture: "point",
        moveToX: -1.1,
        moveToZ: -4.2,
        soundCue: "whoosh",
      },
      {
        id: uid(),
        title: "Liam Stands Watch",
        duration: 3.6,
        cameraMode: "actor",
        cameraTargetId: "a-ranger",
        speakerId: "a-ranger",
        line: "Stay alert. Let's inspect it carefully before sunset fades.",
        expression: "angry",
        stance: "hands-hips",
        gesture: "look-left",
        soundCue: "chime",
      },
    ];
    return {
      objects,
      actors,
      worldId: "forest",
      env: { ...DEFAULT_ENV, timeOfDay: "sunset", fogDensity: 0.55 },
      storyBeats,
    };
  }
  if (id === "city-chase") {
    const objects: SObject[] = [
      mkAt("road-straight", 0, 0, -12),
      mkAt("road-straight", 0, 0, -6),
      mkAt("road-cross", 0, 0, 0),
      mkAt("road-straight", 0, 0, 6),
      mkAt("road-straight", 0, 0, 12),
      mkAt("road-straight", -6, 0, 0, Math.PI / 2),
      mkAt("road-straight", 6, 0, 0, Math.PI / 2),
      mkAt("car-sports-0", -1.4, 0, 7, 0),
      mkAt("car-sedan-0", 1.5, 0, -7, Math.PI),
      mkAt("bus-0", -8, 0, -1.6, Math.PI / 2),
      mkAt("traffic-light", 4.2, 0, 4.2, -Math.PI * 0.75),
      mkAt("street-lamp", -4.2, 0, -4.2, Math.PI * 0.25),
      mkAt("street-lamp", 4.2, 0, -10, -Math.PI / 2),
      mkAt("bus-stop", 6.5, 0, 4.5, -Math.PI / 2),
      mkAt("hydrant", -4.2, 0, 4.2),
      mkAt("road-cone", 2.4, 0, 2.2),
      mkAt("road-cone", 2.4, 0, 4.2),
    ];
    const actors: SActor[] = [
      playerActor(),
      mkActor("a-driver", "p5", "Rico", -3.4, 7.5, [], { role: "Traveler", behavior: "idle", startYaw: 1.4 }),
      mkActor("a-officer", "p11", "Officer Sam", 4.5, 2.2, [], { role: "Guard", behavior: "patrol", startYaw: -1.4 }),
    ];
    const storyBeats: StoryBeat[] = [
      {
        id: uid(),
        title: "Midnight Intersection",
        duration: 3.5,
        cameraMode: "orbit-sweep",
        cameraTargetId: "",
        speakerId: "narrator",
        line: "Neon signs hummed above Midnight Avenue right before the getaway began.",
        expression: "neutral",
        stance: "stand",
        gesture: "none",
        soundCue: "dramatic",
      },
      {
        id: uid(),
        title: "Rico Signals Go",
        duration: 3.5,
        cameraMode: "actor",
        cameraTargetId: "a-driver",
        speakerId: "a-driver",
        line: "Get in the orange coupe—press E near the door and hit the gas!",
        expression: "smirk",
        stance: "stand",
        gesture: "beckon",
        soundCue: "whoosh",
      },
      {
        id: uid(),
        title: "Officer Sam Notices",
        duration: 3.5,
        cameraMode: "actor",
        cameraTargetId: "a-officer",
        speakerId: "a-officer",
        line: "Hold it right there! Nobody leaves this block!",
        expression: "angry",
        stance: "stand",
        gesture: "stop-hand",
        moveToX: 1.5,
        moveToZ: 3,
        soundCue: "none",
      },
    ];
    return {
      objects,
      actors,
      worldId: "city",
      env: { ...DEFAULT_ENV, timeOfDay: "night", fogDensity: 0.4 },
      storyBeats,
    };
  }
  if (id === "desert-oasis") {
    const objects: SObject[] = [
      mkAt("prop-fountain", 0, 0, -3, 0, [1.4, 1, 1.4]),
      mkAt("tree-palm-l", -5.5, 0, -5),
      mkAt("tree-palm-l", 5.5, 0, -5),
      mkAt("tree-palm-s", -7, 0, 2),
      mkAt("house-cottage-1", -11, 0, -10, 0.4),
      mkAt("wall-stone-0", 9, 0, -8, -0.4),
      mkAt("cactus-0", -12, 0, 6),
      mkAt("cactus-1", 11, 0, 5),
      mkAt("prop-barrel", -3.5, 0, 1.2),
      mkAt("prop-crate", 3.5, 0, 1.2),
      mkAt("plane-1", 13, 0, -1, -Math.PI * 0.65),
    ];
    const actors: SActor[] = [
      playerActor(),
      mkActor("a-pilot", "p4", "Captain Ari", 8.5, -1, [], { role: "Traveler", behavior: "idle", startYaw: -1.2 }),
    ];
    const storyBeats: StoryBeat[] = [
      {
        id: uid(),
        title: "Desert Oasis Landing",
        duration: 3.8,
        cameraMode: "wide",
        cameraTargetId: "",
        speakerId: "narrator",
        line: "Golden dunes stretched for miles around the forgotten oasis airstrip.",
        expression: "neutral",
        stance: "stand",
        gesture: "none",
        soundCue: "chime",
      },
      {
        id: uid(),
        title: "Captain Ari Briefs",
        duration: 3.8,
        cameraMode: "actor",
        cameraTargetId: "a-pilot",
        speakerId: "a-pilot",
        line: "Propeller plane is cleared for takeoff—hop in when you're ready to fly!",
        expression: "happy",
        stance: "stand",
        gesture: "salute",
        moveToX: 4,
        moveToZ: 1,
        soundCue: "whoosh",
      },
    ];
    return {
      objects,
      actors,
      worldId: "desert",
      env: { ...DEFAULT_ENV, timeOfDay: "golden", fogDensity: 0.25 },
      storyBeats,
    };
  }
  return {
    objects: starterObjects(),
    actors: starterActors(),
    worldId: "meadow",
    env: { ...DEFAULT_ENV },
    storyBeats: starterBeats(),
  };
}

export interface SandboxState {
  objects: SObject[];
  blocks: Record<string, string>;
  history: Snap[];
  selectedId: string | null;
  tool: SandboxTool;
  assetId: string;
  ghostYaw: number;
  blockColor: string;
  play: boolean;
  worldId: string;
  env: EnvSettings;
  editingId: string | null;
  gizmo: Gizmo;
  recState: "idle" | "recording" | "done";
  recLabel: string;
  camCmd: { preset: string; nonce: number };
  camMode: CamMode;
  drawerOpen: boolean;
  shading: "solid" | "wireframe" | "material" | "xray";
  xrayOpacity: number;

  actors: SActor[];
  playerId: string | null;
  selectedActorId: string | null;
  scriptRunning: boolean;
  scriptRepeat: boolean;
  convo: Convo | null;

  storyBeats: StoryBeat[];
  storyPlaying: boolean;
  storyBeatIdx: number;
  storyCaption: { speaker: string; text: string; title: string } | null;

  setShading: (s: "solid" | "wireframe" | "material" | "xray") => void;
  setXrayOpacity: (o: number) => void;
  updateEnv: (patch: Partial<EnvSettings>) => void;

  setSbCam: (preset: string) => void;
  setCamMode: (m: CamMode) => void;
  setDrawer: (open: boolean) => void;
  setConvo: (c: Convo | null) => void;
  addObject: (assetId: string, pos: [number, number, number], yaw: number) => string;
  patchObject: (id: string, patch: Partial<SObject>) => void;
  removeObject: (id: string) => void;
  duplicateObject: (id: string) => void;
  rotateObject: (id: string, deg: number) => void;
  rotateGhost: (deg: number) => void;
  selectObj: (id: string | null) => void;
  setTool: (t: SandboxTool) => void;
  setAssetId: (id: string) => void;
  setBlockColor: (c: string) => void;
  placeBlock: (key: string, color: string) => void;
  removeBlock: (key: string) => void;
  fillFloor: (size: number, color: string) => void;
  clearBlocks: () => void;
  beginEdit: () => void;
  setEditing: (id: string | null) => void;
  setGizmo: (g: Gizmo) => void;
  setPlay: (v: boolean) => void;
  setWorld: (id: string) => void;
  undo: () => void;
  setRec: (s: "idle" | "recording" | "done", label: string) => void;
  resetSandbox: () => void;
  clearScene: () => void;

  addActor: (catalogId: string) => string;
  removeActor: (id: string) => void;
  patchActor: (id: string, patch: Partial<SActor>) => void;
  setPlayer: (id: string | null) => void;
  selectActor: (id: string | null) => void;
  addCmd: (actorId: string, cmd: Cmd) => void;
  removeCmd: (actorId: string, idx: number) => void;
  moveCmd: (actorId: string, idx: number, dir: -1 | 1) => void;
  clearQueue: (actorId: string) => void;
  setScriptRunning: (v: boolean) => void;
  setScriptRepeat: (v: boolean) => void;
  loadMarketDemo: () => void;
  loadSceneTemplate: (id: SceneTemplateId) => void;

  addStoryBeat: (beat?: Partial<StoryBeat>) => void;
  patchStoryBeat: (id: string, patch: Partial<StoryBeat>) => void;
  removeStoryBeat: (id: string) => void;
  moveStoryBeat: (idx: number, dir: -1 | 1) => void;
  setStoryState: (playing: boolean, beatIdx: number, caption: { speaker: string; text: string; title: string } | null) => void;
}

const pushHist = (s: { objects: SObject[]; blocks: Record<string, string>; history: Snap[] }) => [
  ...s.history.slice(-59),
  { objects: s.objects, blocks: s.blocks },
];

export const useSandbox = create<SandboxState>()(
  persist(
    (set, get) => ({
      objects: starterObjects(),
      blocks: {},
      history: [],
      selectedId: null,
      tool: "select",
      assetId: "tree-oak-l",
      ghostYaw: 0,
      blockColor: SANDBOX_COLORS[4],
      play: false,
      worldId: "meadow",
      env: { ...DEFAULT_ENV },
      editingId: null,
      gizmo: "translate",
      recState: "idle",
      recLabel: "",
      camCmd: { preset: "wide", nonce: 0 },
      camMode: "orbit",
      drawerOpen: true,
      shading: "material",
      xrayOpacity: 0.45,

      actors: starterActors(),
      playerId: PLAYER_ID,
      selectedActorId: null,
      scriptRunning: false,
      scriptRepeat: false,
      convo: null,

      storyBeats: starterBeats(),
      storyPlaying: false,
      storyBeatIdx: 0,
      storyCaption: null,

      setShading: (s) => set({ shading: s }),
      setXrayOpacity: (o) => set({ xrayOpacity: o }),
      updateEnv: (patch) => set((s) => ({ env: { ...s.env, ...patch } })),

      setSbCam: (preset) => {
        if (preset === "chase") {
          set({ camMode: "third" });
          return;
        }
        if (preset === "free") {
          set({ camMode: "fly" });
          return;
        }
        set((s) => ({ camMode: "orbit", camCmd: { preset, nonce: s.camCmd.nonce + 1 } }));
      },
      setCamMode: (m) => set({ camMode: m }),
      setDrawer: (open) => set({ drawerOpen: open }),
      setConvo: (c) => set({ convo: c }),

      addObject: (assetId, pos, yaw) => {
        const snap = get().env.snapGrid;
        const snapped: [number, number, number] =
          snap > 0
            ? [Math.round(pos[0] / snap) * snap, pos[1], Math.round(pos[2] / snap) * snap]
            : pos;
        const o = mkAt(assetId, snapped[0], snapped[1], snapped[2], yaw);
        set((s) => ({ history: pushHist(s), objects: [...s.objects, o], selectedId: o.id, selectedActorId: null, tool: "select" }));
        return o.id;
      },
      patchObject: (id, patch) => set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, ...patch } : o)) })),
      removeObject: (id) => set((s) => ({ history: pushHist(s), objects: s.objects.filter((o) => o.id !== id), selectedId: null })),
      duplicateObject: (id) => {
        const src = get().objects.find((o) => o.id === id);
        if (!src) return;
        const nid = uid();
        set((s) => ({
          history: pushHist(s),
          objects: [...s.objects, { ...src, id: nid, position: [src.position[0] + 2, src.position[1], src.position[2] + 2] }],
          selectedId: nid,
        }));
      },
      rotateObject: (id, deg) =>
        set((s) => ({ objects: s.objects.map((o) => (o.id === id ? { ...o, rotationY: o.rotationY + (deg * Math.PI) / 180 } : o)) })),
      rotateGhost: (deg) => set((s) => ({ ghostYaw: s.ghostYaw + (deg * Math.PI) / 180 })),
      selectObj: (id) =>
        set({
          selectedId: id,
          selectedActorId: id ? null : get().selectedActorId,
          tool: id ? "select" : get().tool === "asset" ? "asset" : "select",
        }),
      setTool: (t) => set({ tool: t, selectedId: t === "select" ? get().selectedId : null }),
      setAssetId: (id) => set({ assetId: id, tool: "asset", selectedId: null }),
      setBlockColor: (c) => set({ blockColor: c, tool: "block", selectedId: null }),

      placeBlock: (key, color) =>
        set((s) => {
          if (s.blocks[key] === color) return s;
          return { history: pushHist(s), blocks: { ...s.blocks, [key]: color } };
        }),
      removeBlock: (key) =>
        set((s) => {
          if (!(key in s.blocks)) return s;
          const next = { ...s.blocks };
          delete next[key];
          return { history: pushHist(s), blocks: next };
        }),
      fillFloor: (size, color) =>
        set((s) => {
          const next = { ...s.blocks };
          const half = Math.floor(size / 2);
          for (let x = -half; x < size - half; x++) for (let z = -half; z < size - half; z++) next[`${x},0,${z}`] = color;
          return { history: pushHist(s), blocks: next };
        }),
      clearBlocks: () => set((s) => ({ history: pushHist(s), blocks: {} })),

      beginEdit: () => set((s) => ({ history: pushHist(s) })),
      setEditing: (id) => set({ editingId: id }),
      setGizmo: (g) => set({ gizmo: g }),
      setPlay: (v) => set({ play: v, storyPlaying: v ? false : get().storyPlaying, storyCaption: v ? null : get().storyCaption }),
      setWorld: (id) => set({ worldId: id }),
      undo: () =>
        set((s) => {
          const last = s.history[s.history.length - 1];
          if (!last) return s;
          return { history: s.history.slice(0, -1), objects: last.objects, blocks: last.blocks, selectedId: null };
        }),
      setRec: (st, label) => set({ recState: st, recLabel: label }),
      resetSandbox: () =>
        set({
          objects: starterObjects(),
          blocks: {},
          history: [],
          selectedId: null,
          play: false,
          worldId: "meadow",
          env: { ...DEFAULT_ENV },
          tool: "select",
          actors: starterActors(),
          playerId: PLAYER_ID,
          selectedActorId: null,
          scriptRunning: false,
          storyPlaying: false,
          storyBeatIdx: 0,
          storyCaption: null,
          storyBeats: starterBeats(),
          convo: null,
        }),
      clearScene: () =>
        set({
          objects: [],
          blocks: {},
          history: [],
          selectedId: null,
          play: false,
          tool: "select",
          actors: [playerActor()],
          playerId: PLAYER_ID,
          selectedActorId: null,
          scriptRunning: false,
          storyPlaying: false,
          storyCaption: null,
          convo: null,
        }),

      addActor: (catalogId) => {
        const e = catalogById(catalogId);
        const id = uid();
        const n = get().actors.length;
        const a = fillActor({
          id,
          name: e?.name ?? "NPC",
          catalogId,
          category: e?.category ?? "People",
          config: e?.config ?? defaultConfig("human"),
          startX: ((n % 5) - 2) * 2,
          startZ: -4 - Math.floor(n / 5) * 2,
          startYaw: 0,
          queue: [],
          role: "Villager",
          behavior: "wander",
          wanderRadius: 4,
          greeting: "",
          dialogue: [],
        });
        set((s) => ({ actors: [...s.actors, a], selectedActorId: id, selectedId: null }));
        return id;
      },
      removeActor: (id) =>
        set((s) => ({
          actors: s.actors.filter((a) => a.id !== id || a.id === s.playerId),
          selectedActorId: s.selectedActorId === id ? null : s.selectedActorId,
        })),
      patchActor: (id, patch) => set((s) => ({ actors: s.actors.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
      setPlayer: (id) => set({ playerId: id }),
      selectActor: (id) => set({ selectedActorId: id, selectedId: null }),
      addCmd: (actorId, cmd) =>
        set((s) => ({ actors: s.actors.map((a) => (a.id === actorId ? { ...a, queue: [...a.queue, cmd] } : a)) })),
      removeCmd: (actorId, idx) =>
        set((s) => ({ actors: s.actors.map((a) => (a.id === actorId ? { ...a, queue: a.queue.filter((_, i) => i !== idx) } : a)) })),
      moveCmd: (actorId, idx, dir) =>
        set((s) => ({
          actors: s.actors.map((a) => {
            if (a.id !== actorId) return a;
            const j = idx + dir;
            if (j < 0 || j >= a.queue.length) return a;
            const q = [...a.queue];
            [q[idx], q[j]] = [q[j], q[idx]];
            return { ...a, queue: q };
          }),
        })),
      clearQueue: (actorId) => set((s) => ({ actors: s.actors.map((a) => (a.id === actorId ? { ...a, queue: [] } : a)) })),
      setScriptRunning: (v) => set({ scriptRunning: v }),
      setScriptRepeat: (v) => set({ scriptRepeat: v }),
      loadMarketDemo: () => get().loadSceneTemplate("market"),
      loadSceneTemplate: (id) => {
        const tpl = buildSceneTemplate(id);
        set({
          objects: tpl.objects,
          blocks: {},
          history: [],
          actors: tpl.actors,
          playerId: PLAYER_ID,
          selectedActorId: null,
          selectedId: null,
          worldId: tpl.worldId,
          env: tpl.env,
          storyBeats: tpl.storyBeats,
          play: false,
          scriptRunning: false,
          storyPlaying: false,
          storyBeatIdx: 0,
          storyCaption: null,
          convo: null,
        });
      },

      addStoryBeat: (beat) =>
        set((s) => {
          const n = s.storyBeats.length + 1;
          const firstNpc = s.actors.find((a) => a.id !== s.playerId)?.id ?? s.playerId ?? "narrator";
          const next: StoryBeat = {
            id: uid(),
            title: beat?.title ?? `Beat ${n}`,
            duration: beat?.duration ?? 3.5,
            cameraMode: beat?.cameraMode ?? "actor",
            cameraTargetId: beat?.cameraTargetId ?? firstNpc,
            speakerId: beat?.speakerId ?? firstNpc,
            line: beat?.line ?? "Look over here—something is happening!",
            expression: beat?.expression ?? "happy",
            stance: beat?.stance ?? "stand",
            gesture: beat?.gesture ?? "wave",
            moveToX: beat?.moveToX,
            moveToZ: beat?.moveToZ,
            soundCue: beat?.soundCue ?? "whoosh",
          };
          return { storyBeats: [...s.storyBeats, next] };
        }),
      patchStoryBeat: (id, patch) =>
        set((s) => ({
          storyBeats: s.storyBeats.map((b) => (b.id === id ? { ...b, ...patch } : b)),
        })),
      removeStoryBeat: (id) =>
        set((s) => ({ storyBeats: s.storyBeats.filter((b) => b.id !== id) })),
      moveStoryBeat: (idx, dir) =>
        set((s) => {
          const j = idx + dir;
          if (j < 0 || j >= s.storyBeats.length) return s;
          const arr = [...s.storyBeats];
          [arr[idx], arr[j]] = [arr[j], arr[idx]];
          return { storyBeats: arr };
        }),
      setStoryState: (playing, beatIdx, caption) =>
        set({ storyPlaying: playing, storyBeatIdx: beatIdx, storyCaption: caption }),
    }),
    {
      name: "pixelstage-sandbox-v3",
      storage: createJSONStorage(() => localStorage),
      partialize: (s) => ({
        objects: s.objects,
        blocks: s.blocks,
        worldId: s.worldId,
        env: s.env,
        blockColor: s.blockColor,
        actors: s.actors,
        playerId: s.playerId,
        scriptRepeat: s.scriptRepeat,
        storyBeats: s.storyBeats,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<SandboxState>;
        return {
          ...current,
          ...p,
          env: { ...DEFAULT_ENV, ...(p.env ?? {}) },
          actors: (p.actors ?? current.actors).map(fillActor),
          storyBeats: p.storyBeats && p.storyBeats.length ? p.storyBeats : current.storyBeats,
        } as SandboxState;
      },
    },
  ),
);

