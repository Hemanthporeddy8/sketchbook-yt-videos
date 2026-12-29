export type SetId = 'Day' | 'Paddy' | 'Sunset' | 'Night' | 'Room' | 'Forest' | 'Beach' | 'Studio';

export type PropShape = 'box' | 'ball' | 'tube' | 'cone' | 'gear';

/** [shape, w, h, d, x, y, z, color, motionMode?] */
export type PropPartDef = [
  PropShape,
  number,
  number,
  number,
  number,
  number,
  number,
  string,
  (number | string)?,
];

export interface MoveKeyframe {
  t: number;
  x: number;
  z: number;
  run?: boolean;
}

export type ActionMode = 'loop' | 'freeze' | 'once';

export interface ActionKeyframe {
  t: number;
  a: string;
  dur?: number;
  mode?: ActionMode;
  freezeAt?: number;
}

export interface ShotKeyframe {
  t: number;
  s: string;
  id?: number;
  v?: [number, number, number, number, number, number];
}

export interface CaptionLine {
  t: number;
  who: number;
  text: string;
  dur?: number;
}

export interface MocapFrame {
  h?: [number, number, number];
  m?: number;
  w?: number;
  br?: number;
  e0?: number;
  e1?: number;
  b?: number[];
}

export interface StageObject {
  id: number;
  type: string;
  char: 0 | 1;
  x: number;
  z: number;
  rot: number;
  scale?: number;
  moves: MoveKeyframe[];
  acts: ActionKeyframe[];
  take?: (MocapFrame | undefined)[];
  frozen?: boolean;
  frozenAt?: number;
}

export interface SceneData {
  set: SetId;
  len?: number;
  noFace?: boolean;
  noFaceV2?: boolean;
  objs: StageObject[];
  caps: CaptionLine[];
  shots: ShotKeyframe[];
}

export type InspectorTab = 'Cast' | 'Act' | 'Camera' | 'Words' | 'Mocap' | 'Build';

export type BlockSelection =
  | { kind: 'act'; objId: number; index: number }
  | { kind: 'move'; objId: number; index: number }
  | { kind: 'shot'; index: number }
  | { kind: 'cap'; index: number };

export interface ExportState {
  active: boolean;
  elapsed: number;
  total: number;
  format: string;
  statusText: string;
}

export interface CharacterPreset {
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  scale: number;
  longDress?: boolean;
  accent?: string;
}

export interface SetPalette {
  id: SetId;
  label: string;
  skyTop: string;
  skyHorizon: string;
  ground: string;
  groundAccent: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  sunColor: string;
  sunIntensity: number;
  sunPos: [number, number, number];
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  rimIntensity: number;
  preview: string;
}
