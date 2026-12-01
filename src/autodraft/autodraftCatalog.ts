import type { Appearance, Species } from "../twod/types2d";

export type TurnaroundAngle = "front" | "three_quarter_front" | "three_quarter_back" | "back" | "side";

export const TURNAROUND_ANGLES: { id: TurnaroundAngle; label: string }[] = [
  { id: "front", label: "FRONT" },
  { id: "three_quarter_front", label: "3/4 FRONT" },
  { id: "three_quarter_back", label: "3/4 BACK" },
  { id: "back", label: "BACK" },
  { id: "side", label: "SIDE" },
];

export type CharacterCategory =
  | "All"
  | "Desi"
  | "Western"
  | "Indonesian"
  | "Village"
  | "Birds"
  | "Animals"
  | "Vehicles"
  | "Religious"
  | "Horror"
  | "Latest"
  | "Pinned";

export const CHARACTER_CATEGORIES: CharacterCategory[] = [
  "All",
  "Desi",
  "Western",
  "Indonesian",
  "Village",
  "Birds",
  "Animals",
  "Vehicles",
  "Religious",
  "Horror",
  "Latest",
  "Pinned",
];

export interface AutoDraftPreset {
  id: string;
  name: string;
  categories: CharacterCategory[];
  species: Species;
  voicePreset: "male" | "female" | "kid" | "monk" | "robot" | "cartoon";
  scale: number;
  defaultAngle: TurnaroundAngle;
  app: Appearance;
  shirtPattern?: "solid" | "splatter" | "stripes" | "batik" | "sash";
}

function baseApp(over: Partial<Appearance>): Appearance {
  return {
    skin: "#f1c29b",
    hair: "#1f2937",
    hairStyle: 1,
    beard: false,
    beardColor: "#1f2937",
    shirt: "#ffffff",
    pants: "#1f2937",
    shoes: "#111827",
    eyes: "#111827",
    build: 1,
    hat: 0,
    hatColor: "#1f2937",
    dress: false,
    dressColor: "#ec4899",
    outfit: 0,
    accentColor: "#1e3a8a",
    bottomCut: 0,
    glasses: 0,
    glassesColor: "#111827",
    neckwear: 0,
    neckwearColor: "#1e3a8a",
    ...over,
  };
}

export const AUTODRAFT_CHARACTERS: AutoDraftPreset[] = [
  {
    id: "james",
    name: "JAMES",
    categories: ["Western", "Latest"],
    species: "human",
    voicePreset: "male",
    scale: 1.0,
    defaultAngle: "three_quarter_front",
    app: baseApp({
      skin: "#eab68e",
      hair: "#2b1d14",
      hairStyle: 1,
      beard: true,
      beardColor: "#2b1d14",
      shirt: "#f8fafc",
      pants: "#1c1917",
      shoes: "#0c0a09",
      outfit: 4,
      neckwear: 1,
      neckwearColor: "#2e4b7e",
      accentColor: "#2e4b7e",
      build: 1,
    }),
  },
  {
    id: "rohan",
    name: "ROHAN",
    categories: ["Desi", "Latest"],
    species: "human",
    voicePreset: "male",
    scale: 1.0,
    defaultAngle: "three_quarter_front",
    shirtPattern: "splatter",
    app: baseApp({
      skin: "#d99b72",
      hair: "#b91c1c",
      hairStyle: 3,
      beard: true,
      beardColor: "#1f2937",
      shirt: "#fef3c7",
      accentColor: "#e11d48",
      pants: "#7c8429",
      shoes: "#18181b",
      outfit: 0,
      build: 0.96,
    }),
  },
  {
    id: "arjun",
    name: "ARJUN",
    categories: ["Desi", "Latest"],
    species: "human",
    voicePreset: "male",
    scale: 1.0,
    defaultAngle: "three_quarter_front",
    app: baseApp({
      skin: "#d29166",
      hair: "#111827",
      hairStyle: 1,
      beard: true,
      beardColor: "#111827",
      shirt: "#18181b",
      pants: "#334155",
      shoes: "#0f172a",
      outfit: 5,
      accentColor: "#38bdf8",
    }),
  },
  {
    id: "vikram",
    name: "VIKRAM",
    categories: ["Desi", "Western"],
    species: "human",
    voicePreset: "male",
    scale: 1.02,
    defaultAngle: "three_quarter_front",
    app: baseApp({
      skin: "#c68657",
      hair: "#27272a",
      hairStyle: 1,
      beard: true,
      beardColor: "#27272a",
      shirt: "#d97706",
      pants: "#1e293b",
      shoes: "#111827",
      outfit: 4,
      accentColor: "#f59e0b",
      neckwear: 1,
      neckwearColor: "#b45309",
    }),
  },
  {
    id: "priya",
    name: "PRIYA",
    categories: ["Desi", "Latest"],
    species: "girl",
    voicePreset: "female",
    scale: 0.96,
    defaultAngle: "three_quarter_front",
    shirtPattern: "sash",
    app: baseApp({
      skin: "#d7986f",
      hair: "#171717",
      hairStyle: 2,
      shirt: "#0d9488",
      dress: true,
      dressColor: "#0d9488",
      accentColor: "#facc15",
      pants: "#0f766e",
      shoes: "#92400e",
      outfit: 2,
      neckwear: 4,
      neckwearColor: "#facc15",
    }),
  },
  {
    id: "claire",
    name: "CLAIRE",
    categories: ["Western"],
    species: "girl",
    voicePreset: "female",
    scale: 0.96,
    defaultAngle: "three_quarter_front",
    app: baseApp({
      skin: "#f5cbb0",
      hair: "#92400e",
      hairStyle: 9,
      shirt: "#e11d48",
      dress: true,
      dressColor: "#be123c",
      accentColor: "#fda4af",
      pants: "#1e293b",
      shoes: "#111827",
      outfit: 1,
    }),
  },
  {
    id: "budi",
    name: "BUDI",
    categories: ["Indonesian", "Village"],
    species: "human",
    voicePreset: "male",
    scale: 0.98,
    defaultAngle: "three_quarter_front",
    shirtPattern: "batik",
    app: baseApp({
      skin: "#c88a5b",
      hair: "#111827",
      hairStyle: 1,
      shirt: "#7c2d12",
      accentColor: "#f59e0b",
      pants: "#1c1917",
      shoes: "#292524",
      outfit: 7,
      hat: 4,
      hatColor: "#111827",
    }),
  },
  {
    id: "sari",
    name: "SARI",
    categories: ["Indonesian"],
    species: "girl",
    voicePreset: "female",
    scale: 0.95,
    defaultAngle: "three_quarter_front",
    shirtPattern: "batik",
    app: baseApp({
      skin: "#d1976d",
      hair: "#171717",
      hairStyle: 4,
      shirt: "#7e22ce",
      dress: true,
      dressColor: "#7e22ce",
      accentColor: "#fbbf24",
      pants: "#581c87",
      shoes: "#3f3f46",
      outfit: 6,
    }),
  },
  {
    id: "ramu_kaka",
    name: "KAKA",
    categories: ["Village", "Desi"],
    species: "human",
    voicePreset: "male",
    scale: 1.0,
    defaultAngle: "three_quarter_front",
    app: baseApp({
      skin: "#b87a4e",
      hair: "#d4d4d8",
      hairStyle: 1,
      beard: true,
      beardColor: "#d4d4d8",
      shirt: "#f5f5f4",
      accentColor: "#b45309",
      pants: "#e7e5e4",
      shoes: "#451a03",
      outfit: 7,
      neckwear: 3,
      neckwearColor: "#ea580c",
    }),
  },
  {
    id: "chotu",
    name: "CHOTU",
    categories: ["Village", "Desi", "Latest"],
    species: "human",
    voicePreset: "kid",
    scale: 0.78,
    defaultAngle: "three_quarter_front",
    shirtPattern: "stripes",
    app: baseApp({
      skin: "#d6986d",
      hair: "#18181b",
      hairStyle: 3,
      shirt: "#2563eb",
      accentColor: "#facc15",
      pants: "#1e3a8a",
      shoes: "#dc2626",
      bottomCut: 1,
      build: 0.9,
    }),
  },
  {
    id: "swami",
    name: "SWAMI JI",
    categories: ["Religious", "Desi"],
    species: "human",
    voicePreset: "monk",
    scale: 1.0,
    defaultAngle: "three_quarter_front",
    shirtPattern: "sash",
    app: baseApp({
      skin: "#c98b5b",
      hair: "#18181b",
      hairStyle: 0,
      beard: true,
      beardColor: "#e4e4e7",
      shirt: "#ea580c",
      accentColor: "#fde047",
      pants: "#c2410c",
      shoes: "#7c2d12",
      outfit: 7,
      neckwear: 4,
      neckwearColor: "#78350f",
    }),
  },
  {
    id: "phantom",
    name: "SHADOW",
    categories: ["Horror"],
    species: "human",
    voicePreset: "monk",
    scale: 1.04,
    defaultAngle: "three_quarter_front",
    app: baseApp({
      skin: "#9ca3af",
      hair: "#09090b",
      hairStyle: 2,
      eyes: "#ef4444",
      shirt: "#18181b",
      accentColor: "#dc2626",
      pants: "#09090b",
      shoes: "#000000",
      outfit: 8,
    }),
  },
  {
    id: "dr_anita",
    name: "DR. ANITA",
    categories: ["Western", "Desi"],
    species: "girl",
    voicePreset: "female",
    scale: 0.98,
    defaultAngle: "three_quarter_front",
    app: baseApp({
      skin: "#e3ac87",
      hair: "#292524",
      hairStyle: 6,
      shirt: "#f8fafc",
      accentColor: "#0284c7",
      pants: "#0f172a",
      shoes: "#1e293b",
      outfit: 9,
      glasses: 3,
      glassesColor: "#18181b",
    }),
  },
  {
    id: "chirpy",
    name: "CHIRPY",
    categories: ["Birds"],
    species: "bird",
    voicePreset: "cartoon",
    scale: 0.85,
    defaultAngle: "three_quarter_front",
    app: baseApp({
      skin: "#38bdf8",
      shirt: "#0284c7",
      accentColor: "#facc15",
      pants: "#0369a1",
      shoes: "#f97316",
    }),
  },
  {
    id: "bruno",
    name: "BRUNO DOG",
    categories: ["Animals"],
    species: "dog",
    voicePreset: "cartoon",
    scale: 0.85,
    defaultAngle: "three_quarter_front",
    app: baseApp({
      skin: "#b45309",
      shirt: "#dc2626",
      accentColor: "#facc15",
      pants: "#78350f",
      shoes: "#451a03",
    }),
  },
  {
    id: "coco_cat",
    name: "COCO CAT",
    categories: ["Animals"],
    species: "cat",
    voicePreset: "cartoon",
    scale: 0.82,
    defaultAngle: "three_quarter_front",
    app: baseApp({
      skin: "#f97316",
      shirt: "#06b6d4",
      accentColor: "#fef08a",
      pants: "#ea580c",
      shoes: "#9a3412",
    }),
  },
];

export type AnimationTabKind = "all" | "actions" | "movements" | "emotions";

export interface AutoDraftAnimationItem {
  id: string;
  label: string;
  category: "actions" | "movements" | "emotions";
  stance?: string;
  gesture?: string;
  expression?: string;
  moveMode?: "right" | "left" | "run-right" | "run-left" | "enter-left" | "exit-right";
  speed?: number;
  talk?: boolean;
  poseKind: "walk" | "run" | "wave" | "explain" | "point" | "cheer" | "clap" | "think" | "dance" | "jump" | "sit" | "idle" | "move-right" | "move-left" | "emotion";
  emoji?: string;
}

export const AUTODRAFT_ANIMATIONS: AutoDraftAnimationItem[] = [
  // Actions (Screenshot 3 top row starts with Walk, Run, etc.)
  { id: "anim_walk", label: "Walk", category: "actions", stance: "walk", gesture: "none", speed: 1, poseKind: "walk" },
  { id: "anim_run", label: "Run", category: "actions", stance: "run", gesture: "none", speed: 1.5, poseKind: "run" },
  { id: "anim_idle", label: "Idle Stand", category: "actions", stance: "stand", gesture: "none", poseKind: "idle" },
  { id: "anim_wave", label: "Wave Hand", category: "actions", stance: "stand", gesture: "wave", poseKind: "wave" },
  { id: "anim_explain", label: "Explain / Talk", category: "actions", stance: "stand", gesture: "explain", talk: true, poseKind: "explain" },
  { id: "anim_point", label: "Point Forward", category: "actions", stance: "stand", gesture: "point", poseKind: "point" },
  { id: "anim_cheer", label: "Cheer Up", category: "actions", stance: "stand", gesture: "cheer", poseKind: "cheer" },
  { id: "anim_clap", label: "Clap Hands", category: "actions", stance: "stand", gesture: "clap", poseKind: "clap" },
  { id: "anim_think", label: "Thinking", category: "actions", stance: "stand", gesture: "think", poseKind: "think" },
  { id: "anim_dance", label: "Dance Groove", category: "actions", stance: "stand", gesture: "dance-groove", poseKind: "dance" },
  { id: "anim_jump", label: "Joy Jump", category: "actions", stance: "jump", gesture: "cheer", poseKind: "jump" },
  { id: "anim_sit", label: "Sit Down", category: "actions", stance: "sit", gesture: "explain", poseKind: "sit" },
  { id: "anim_thumbs", label: "Thumbs Up", category: "actions", stance: "stand", gesture: "thumbs-up", poseKind: "point" },
  { id: "anim_shrug", label: "Shrug", category: "actions", stance: "stand", gesture: "shrug", poseKind: "explain" },
  { id: "anim_facepalm", label: "Facepalm", category: "actions", stance: "stand", gesture: "facepalm", poseKind: "think" },
  { id: "anim_punch", label: "Action Punch", category: "actions", stance: "stand", gesture: "punch", poseKind: "run" },

  // Movements (path & camera traversal)
  { id: "mov_walk_right", label: "Walk Right →", category: "movements", moveMode: "right", speed: 1, poseKind: "move-right" },
  { id: "mov_walk_left", label: "← Walk Left", category: "movements", moveMode: "left", speed: 1, poseKind: "move-left" },
  { id: "mov_run_right", label: "Sprint Right ⇉", category: "movements", moveMode: "run-right", speed: 1.7, poseKind: "run" },
  { id: "mov_run_left", label: "⇇ Sprint Left", category: "movements", moveMode: "run-left", speed: 1.7, poseKind: "run" },
  { id: "mov_enter", label: "Enter Stage →", category: "movements", moveMode: "enter-left", speed: 1.1, poseKind: "move-right" },
  { id: "mov_exit", label: "Exit Stage →", category: "movements", moveMode: "exit-right", speed: 1.2, poseKind: "move-right" },

  // Emotions (facial expressions)
  { id: "emo_happy", label: "Happy Smile", category: "emotions", expression: "happy", poseKind: "emotion", emoji: "😊" },
  { id: "emo_laugh", label: "Big Laugh", category: "emotions", expression: "laugh", poseKind: "emotion", emoji: "😂" },
  { id: "emo_surprised", label: "Surprised", category: "emotions", expression: "surprised", poseKind: "emotion", emoji: "😲" },
  { id: "emo_angry", label: "Angry Brow", category: "emotions", expression: "angry", poseKind: "emotion", emoji: "😠" },
  { id: "emo_sad", label: "Sad / Down", category: "emotions", expression: "sad", poseKind: "emotion", emoji: "😢" },
  { id: "emo_cry", label: "Crying Tears", category: "emotions", expression: "cry", poseKind: "emotion", emoji: "😭" },
  { id: "emo_wink", label: "Playful Wink", category: "emotions", expression: "wink", poseKind: "emotion", emoji: "😉" },
  { id: "emo_love", label: "Heart Eyes", category: "emotions", expression: "love", poseKind: "emotion", emoji: "😍" },
  { id: "emo_sleepy", label: "Sleepy / Tired", category: "emotions", expression: "sleepy", poseKind: "emotion", emoji: "😴" },
  { id: "emo_neutral", label: "Neutral Calm", category: "emotions", expression: "neutral", poseKind: "emotion", emoji: "😐" },
];

export interface StoryTemplatePreset {
  id: string;
  title: string;
  badge: string;
  desc: string;
  sceneKind: number;
  scenePalette: number;
  bgColor: string;
  actorPresets: { presetId: string; x: number; angle: TurnaroundAngle; facing: 1 | -1 }[];
  lines: { actorIdx: number; stance: string; gesture: string; expression: string; say: string; duration: number; moveToX?: number }[];
}

export const AUTODRAFT_TEMPLATES: StoryTemplatePreset[] = [
  {
    id: "office_pitch",
    title: "Office Explainer Duo",
    badge: "Business",
    desc: "James explains an idea while Priya reacts with questions & camera close-ups.",
    sceneKind: 0,
    scenePalette: 0,
    bgColor: "#ffffff",
    actorPresets: [
      { presetId: "james", x: 430, angle: "three_quarter_front", facing: 1 },
      { presetId: "priya", x: 840, angle: "three_quarter_front", facing: -1 },
    ],
    lines: [
      { actorIdx: 0, stance: "stand", gesture: "explain", expression: "happy", say: "Here is our 3-step plan for rapid growth!", duration: 2.8 },
      { actorIdx: 1, stance: "stand", gesture: "think", expression: "surprised", say: "Wait — how fast can we launch this?", duration: 2.5 },
      { actorIdx: 0, stance: "walk", gesture: "point", expression: "laugh", say: "Starting right today, watch this!", duration: 2.8, moveToX: 620 },
    ],
  },
  {
    id: "desi_comedy",
    title: "Desi Street Comedy",
    badge: "Desi",
    desc: "Rohan & Kaka in a lively village street banter with dramatic reactions.",
    sceneKind: 2,
    scenePalette: 1,
    bgColor: "#fef3c7",
    actorPresets: [
      { presetId: "rohan", x: 380, angle: "three_quarter_front", facing: 1 },
      { presetId: "ramu_kaka", x: 860, angle: "three_quarter_front", facing: -1 },
    ],
    lines: [
      { actorIdx: 0, stance: "stand", gesture: "wave", expression: "happy", say: "Namaste Kaka! Today something crazy happened!", duration: 2.8 },
      { actorIdx: 1, stance: "stand", gesture: "shrug", expression: "surprised", say: "Arre Rohan, what did you break now?!", duration: 2.6 },
      { actorIdx: 0, stance: "stand", gesture: "dance-groove", expression: "laugh", say: "Nothing! We hit one million views!", duration: 3.0 },
    ],
  },
  {
    id: "horror_reveal",
    title: "Mystery Suspense Cut",
    badge: "Horror",
    desc: "Chotu explores at night until Shadow steps into frame.",
    sceneKind: 3,
    scenePalette: 2,
    bgColor: "#0f172a",
    actorPresets: [
      { presetId: "chotu", x: 410, angle: "three_quarter_front", facing: 1 },
      { presetId: "phantom", x: 930, angle: "three_quarter_front", facing: -1 },
    ],
    lines: [
      { actorIdx: 0, stance: "walk", gesture: "think", expression: "surprised", say: "Who is standing over there in the dark?", duration: 2.8, moveToX: 540 },
      { actorIdx: 1, stance: "stand", gesture: "point", expression: "angry", say: "You shouldn't have come here after midnight.", duration: 3.0 },
      { actorIdx: 0, stance: "run", gesture: "cheer", expression: "cry", say: "Run!! Run away fast!", duration: 2.4, moveToX: 160 },
    ],
  },
];
