export type RigType = "human" | "quadruped" | "blob";

export interface CharacterConfig {
  rig: RigType;
  species: string;
  // Human / memeoji / fantasy humanoids
  skin: string;
  hair: string;
  hairStyle: number; // 0 bald, 1 short, 2 long, 3 spiky, 4 bun, 5 afro
  top: string;
  bottom: string;
  shoes: string;
  hat: number; // 0 none,1 cap,2 top hat,3 crown,4 beanie,5 cowboy,6 party,7 wizard,8 antenna,9 halo
  hatColor: string;
  dress?: number; // 0 casual, 1 warrior armor, 2 royal saree/gown, 3 kurta & dhoti, 4 sage robe, 5 suit, 6 hoodie, 7 ninja, 8 emperor robe, 9 gladiator tunic
  dressTrim?: string; // secondary trim/gold/armor accent color
  accessory: number; // 0 none,1 glasses,2 bowtie,3 cape,4 backpack,5 headphones,6 scarf
  accessoryColor: string;
  wings: boolean;
  tail: boolean;
  horns: boolean;
  // Animals / creatures
  bodyColor: string;
  bellyColor: string;
  earStyle: number; // 0 pointy,1 round,2 floppy,3 long
  tailStyle: number; // 1 long,2 short,3 stub,4 fluffy,5 curl
  snout: number; // 0..1
  spots: boolean;
  blobEyes: number; // 1..3
  spikes: boolean;
  // Shared
  eyeColor: string;
  height: number;
  build: number;
  headScale: number;
}

export interface SceneCharacter {
  id: string;
  name: string;
  catalogId: string;
  category: string;
  config: CharacterConfig;
  position: [number, number, number];
  rotationY: number;
  voicePreset?: "female" | "male" | "kid" | "monk" | "robot" | "cartoon";
  voicePitch?: number;
  voiceRate?: number;
  voiceURI?: string;
}

export interface Clip {
  id: string;
  characterId: string;
  start: number;
  duration: number;
  kind: "action" | "take" | "footage";
  // procedural motion
  actionId?: string;
  style?: string;
  intensity?: number;
  speed?: number;
  mirror?: boolean;
  variant?: number;
  // mocap take
  takeId?: string;
  // face
  expression?: string;
  talk?: boolean;
  say?: string; // speech bubble dialogue
  footageId?: string;
  label?: string;
  // walking path
  startX?: number;
  startZ?: number;
  targetX?: number;
  targetZ?: number;
  walkToPoint?: boolean;
}

export interface TakeFrame {
  t: number;
  py: number;
  bones: Record<string, number[]>; // local quaternions [x,y,z,w]
  face: Record<string, number>;
}

export interface Take {
  id: string;
  name: string;
  duration: number;
  fps: number;
  source: "webcam" | "video";
  frames: TakeFrame[];
}

export interface Caption {
  id: string;
  start: number;
  duration: number;
  text: string;
}

export interface CameraKeyframe {
  id: string;
  time: number;
  pos: [number, number, number];
  target: [number, number, number];
  fov?: number;
  label?: string;
}

export type ShapeType =
  | "box"
  | "sphere"
  | "cylinder"
  | "cone"
  | "torus"
  | "plane"
  | "pyramid"
  | "capsule"
  | "custom-3d"
  | "glb-model"
  | "energy-flow"
  | "arrow-3d"
  | "solar-cell";

export interface Shape {
  id: string;
  name?: string;
  type: ShapeType;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  imageData?: string;
  customMode?: "extrude" | "relief" | "voxel";
  depth?: number;
  bevel?: number;
  glbId?: string;
  emissive?: boolean;
  emissiveIntensity?: number;
  glowColor?: string;
}

/** Timeline track id for imported video footage (not a character). */
export const FOOTAGE_TRACK = "__footage__";

export type Mode =
  | "film"
  | "sandbox"
  | "2d"
  | "3dflat"
  | "autodraft"
  | "studio2d"
  | "live3d"
  | "live2d"
  | "editor"
  | "mocaplab"
  | "global";
export type LeftTab = "cast" | "library" | "worlds" | "build";
export type RightTab = "inspector" | "mocap";
export type Aspect = "16:9" | "9:16" | "1:1";
export type Gizmo = "translate" | "rotate" | "scale";
export type BuildTool = "shape" | "block";
