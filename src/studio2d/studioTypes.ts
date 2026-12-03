export type EaseMode = "linear" | "easeInOut" | "overshoot" | "bounce" | "step";

export type StudioTool =
  | "select"
  | "ik"
  | "ffd"
  | "smartbone"
  | "draw"
  | "erase"
  | "camera";

export type HandSwitch = "relaxed" | "open" | "point" | "fist" | "peace";
export type VisemeSwitch = "auto" | "rest" | "AI" | "E" | "O" | "U" | "FV" | "MBP";

export type PuppetKind = "luna" | "kai" | "pepper" | "rex" | "frosty" | "hopper";

export interface SmartBonesState {
  headTurn: number;   // -1 (left) .. 0 (front) .. +1 (right)
  headTilt: number;   // -25 .. +25 deg
  bodyTurn: number;   // -1 .. +1
  eyeLookX: number;   // -1 .. +1
  eyeLookY: number;   // -1 .. +1
  browMood: number;   // -1 (angry) .. 0 .. +1 (surprised/happy)
  smile: number;      // -1 (frown) .. 0 .. +1 (smile)
  mouthOpen: number;  // 0 .. 1
  blinkL: number;     // 0 .. 1
  blinkR: number;     // 0 .. 1
}

export interface IKTargetsState {
  enabled: boolean;
  /** Local coordinates relative to puppet hip root (pixels in puppet space -220..+220) */
  handL: [number, number];
  handR: [number, number];
  footL: [number, number];
  footR: [number, number];
}

export interface SpringSettings {
  stiffness: number; // 40..280
  damping: number;   // 4..20
  hairBounce: number;
  hatBounce: number;
  scarfBounce: number;
}

export interface PuppetColors {
  skin: string;
  hair: string;
  primary: string;
  secondary: string;
  accent: string;
  eyes: string;
}

export interface PuppetKeyframe {
  id: string;
  time: number;
  ease: EaseMode;
  x: number;
  y: number;
  scale: number;
  squashX: number;
  squashY: number;
  facing: 1 | -1;
  smart: SmartBonesState;
  ik: IKTargetsState;
  /** 16 [dx, dy] offsets for 4x4 Free-Form Deformation cage */
  ffd: [number, number][];
  handL: HandSwitch;
  handR: HandSwitch;
  viseme: VisemeSwitch;
  say?: string;
}

export interface StudioPuppet {
  id: string;
  name: string;
  kind: PuppetKind;
  zOrder: number;
  colors: PuppetColors;
  springs: SpringSettings;
  keyframes: PuppetKeyframe[];
}

export interface CameraKeyframe25D {
  id: string;
  time: number;
  ease: EaseMode;
  x: number;      // -400..400
  y: number;      // -250..250
  zoom: number;   // 0.5..2.5
  tilt: number;   // -15..15 deg
  parallax: number; // 0..2
}

export interface DrawStroke {
  id: string;
  tool: "pen" | "brush" | "eraser";
  color: string;
  width: number;
  opacity: number;
  points: [number, number][];
}

export interface OnionSkinSettings {
  enabled: boolean;
  prevCount: number;
  nextCount: number;
  opacity: number;
}

export type SceneEnvId = "sunset-cabin" | "moon-cliff" | "pastel-sky" | "meadow-stage" | "cel-white";

export interface LightingSettings {
  bloom: number;     // 0..1.5
  rimLight: number;  // 0..1.2
  rimColor: string;
  vignette: number;  // 0..1
  dust: boolean;
  exposure: number;  // 0.7..1.4
}

export interface AudioSpeakLine {
  id: string;
  puppetId: string;
  start: number;
  duration: number;
  text: string;
  voicePreset: "female" | "male" | "kid" | "cartoon";
}

export function createIdentityFFD(): [number, number][] {
  return Array.from({ length: 16 }, () => [0, 0]);
}

export function defaultSmartBones(): SmartBonesState {
  return {
    headTurn: 0.18,
    headTilt: 0,
    bodyTurn: 0.12,
    eyeLookX: 0.1,
    eyeLookY: 0,
    browMood: 0.1,
    smile: 0.35,
    mouthOpen: 0,
    blinkL: 0,
    blinkR: 0,
  };
}

export function defaultIKTargets(): IKTargetsState {
  return {
    enabled: true,
    handL: [-68, -28],
    handR: [68, -28],
    footL: [-28, 125],
    footR: [28, 125],
  };
}
