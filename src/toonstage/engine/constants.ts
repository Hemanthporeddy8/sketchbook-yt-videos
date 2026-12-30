import type { CharacterPreset, PropPartDef, SceneData, SetId, SetPalette, StageObject } from '../types/studio';

export const CHARACTER_PRESETS: Record<string, CharacterPreset> = {
  Ravi: { skin: '#c08256', shirt: '#2b7bf4', pants: '#242f4d', hair: '#18131d', scale: 1, accent: '#62a4ff' },
  Farmer: { skin: '#b97a52', shirt: '#d4c38d', pants: '#0f766e', hair: '#18131d', scale: 1, accent: '#b91c1c' },
  Elder: { skin: '#c68963', shirt: '#f8fafc', pants: '#e2e8f0', hair: '#cbd5e1', scale: 1.02, accent: '#94a3b8' },
  Priya: { skin: '#d19268', shirt: '#ff4f81', pants: '#6830b5', hair: '#1e1310', scale: 0.98, longDress: true, accent: '#ffc93c' },
  Uncle: { skin: '#ab6d46', shirt: '#fff1c9', pants: '#4f5663', hair: '#9aa0a8', scale: 1.07, accent: '#d97706' },
  Aunty: { skin: '#bc7950', shirt: '#109c72', pants: '#be185d', hair: '#251714', scale: 0.98, longDress: true, accent: '#ffd23f' },
  Chintu: { skin: '#cd8d65', shirt: '#ffc93c', pants: '#d9482b', hair: '#17121c', scale: 0.78, accent: '#2f7df6' },
  Robo: { skin: '#c2cde0', shirt: '#38bdf8', pants: '#1e293b', hair: '#ef4444', scale: 1, accent: '#38bdf8' },
  Soldier: { skin: '#c08256', shirt: '#475569', pants: '#334155', hair: '#1e1b18', scale: 1.03, accent: '#f59e0b' },
};

export interface AnimalPreset {
  model: string;
  height: number;
  hoverY: number;
  color: string;
  headFrac: number;
  facingMinusZ?: boolean;
}

export const ANIMAL_PRESETS: Record<string, AnimalPreset> = {
  Fox: { model: 'Fox.glb', height: 0.92, hoverY: 0, color: '#ea580c', headFrac: 0.78 },
  Horse: { model: 'Horse.glb', height: 2.15, hoverY: 0, color: '#92400e', headFrac: 0.84 },
  Parrot: { model: 'Parrot.glb', height: 0.68, hoverY: 1.85, color: '#16a34a', headFrac: 0.62 },
  Flamingo: { model: 'Flamingo.glb', height: 1.05, hoverY: 1.65, color: '#ec4899', headFrac: 0.75 },
  Stork: { model: 'Stork.glb', height: 0.95, hoverY: 2.0, color: '#e2e8f0', headFrac: 0.72 },
};

const B = 'box' as const;
const U = 'tube' as const;
const C = 'cone' as const;
const O = 'ball' as const;

export const BUILTIN_PROPS: Record<string, PropPartDef[]> = {
  Chair: [
    [B, 0.8, 0.1, 0.8, 0, 0.58, 0, '#b26e37'],
    [B, 0.8, 0.88, 0.1, 0, 1.05, -0.35, '#9d5d2b'],
    [U, 0.1, 0.56, 0.1, -0.32, 0.28, -0.32, '#6b3c1b'],
    [U, 0.1, 0.56, 0.1, 0.32, 0.28, -0.32, '#6b3c1b'],
    [U, 0.1, 0.56, 0.1, -0.32, 0.28, 0.32, '#6b3c1b'],
    [U, 0.1, 0.56, 0.1, 0.32, 0.28, 0.32, '#6b3c1b'],
  ],
  Table: [
    [B, 1.7, 0.12, 1.05, 0, 0.9, 0, '#cf8f50'],
    [B, 1.56, 0.08, 0.9, 0, 0.82, 0, '#a66a35'],
    [U, 0.12, 0.84, 0.12, -0.68, 0.42, -0.36, '#754620'],
    [U, 0.12, 0.84, 0.12, 0.68, 0.42, -0.36, '#754620'],
    [U, 0.12, 0.84, 0.12, -0.68, 0.42, 0.36, '#754620'],
    [U, 0.12, 0.84, 0.12, 0.68, 0.42, 0.36, '#754620'],
  ],
  Tree: [
    [U, 0.38, 1.8, 0.38, 0, 0.9, 0, '#7a4b25'],
    [O, 2.1, 1.75, 2.1, 0, 2.35, 0, '#2d9d54'],
    [O, 1.45, 1.25, 1.45, 0.6, 2.95, 0.25, '#46b868'],
    [O, 1.2, 1.1, 1.2, -0.58, 2.75, -0.32, '#238243'],
  ],
  House: [
    [B, 3.2, 0.22, 2.3, 0, 0.11, 0, '#9ea3ad'],
    [B, 3.0, 2.1, 2.0, 0, 1.26, 0, '#ffe0ad'],
    [C, 4.15, 1.45, 3.1, 0, 3.0, 0, '#d9482b'],
    [B, 0.42, 0.9, 0.42, 0.95, 3.1, -0.45, '#8c4b39'],
    [B, 0.78, 1.38, 0.12, -0.25, 0.9, 1.02, '#623620'],
    [O, 0.1, 0.1, 0.1, 0.02, 0.88, 1.1, '#f5c542'],
    [B, 0.72, 0.68, 0.12, 0.88, 1.42, 1.02, '#86d9ff'],
    [B, 0.82, 0.09, 0.18, 0.88, 1.07, 1.05, '#a8643a'],
  ],
  Auto: [
    [B, 1.42, 0.68, 2.1, 0, 0.74, 0, '#ffc400'],
    [B, 1.46, 0.28, 2.12, 0, 0.48, 0, '#1f7a43'],
    [B, 1.44, 0.16, 1.85, 0, 2.02, -0.08, '#1a6e3b'],
    [U, 0.09, 0.95, 0.09, -0.64, 1.5, -0.82, '#22242a'],
    [U, 0.09, 0.95, 0.09, 0.64, 1.5, -0.82, '#22242a'],
    [U, 0.08, 0.95, 0.08, -0.64, 1.5, 0.72, '#22242a'],
    [U, 0.08, 0.95, 0.08, 0.64, 1.5, 0.72, '#22242a'],
    [B, 1.28, 0.76, 0.08, 0, 1.48, 0.8, '#b8e8ff'],
    [O, 0.24, 0.24, 0.14, 0, 0.72, 1.08, '#fff4b8'],
    [O, 0.28, 0.58, 0.58, -0.72, 0.29, -0.6, '#1a1c20'],
    [O, 0.28, 0.58, 0.58, 0.72, 0.29, -0.6, '#1a1c20'],
    [O, 0.28, 0.58, 0.58, 0, 0.29, 0.92, '#1a1c20'],
  ],
  Cot: [
    [B, 1.42, 0.26, 2.4, 0, 0.52, 0, '#ece7ff'],
    [B, 1.5, 0.92, 0.14, 0, 0.64, -1.2, '#7a4a22'],
    [B, 1.5, 0.58, 0.14, 0, 0.46, 1.2, '#7a4a22'],
    [B, 0.94, 0.22, 0.5, 0, 0.74, -0.82, '#ffffff'],
    [B, 1.38, 0.12, 1.15, 0, 0.68, 0.55, '#f06292'],
  ],
  Ball: [[O, 0.62, 0.62, 0.62, 0, 0.31, 0, '#ff5252']],
  Lamp: [
    [U, 0.46, 0.14, 0.46, 0, 0.07, 0, '#2c303a'],
    [U, 0.12, 2.38, 0.12, 0, 1.22, 0, '#363b47'],
    [C, 0.74, 0.48, 0.74, 0, 2.48, 0, '#ffd86b'],
    [O, 0.32, 0.32, 0.32, 0, 2.32, 0, '#fff7cc'],
  ],
  Pot: [
    [O, 0.82, 0.72, 0.82, 0, 0.36, 0, '#b5552b'],
    [U, 0.44, 0.2, 0.44, 0, 0.74, 0, '#8a3d1e'],
    [U, 0.5, 0.08, 0.5, 0, 0.84, 0, '#c86a3f'],
  ],
  Diya: [
    [C, 0.64, 0.24, 0.64, 0, 0.12, 0, '#b5552b'],
    [O, 0.18, 0.34, 0.18, 0, 0.4, 0, '#ffb300'],
  ],
  Temple: [
    [B, 2.4, 0.26, 2.4, 0, 0.13, 0, '#d8cab4'],
    [B, 2.0, 1.4, 2.0, 0, 0.96, 0, '#edd09f'],
    [B, 0.72, 0.98, 0.12, 0, 0.74, 1.02, '#693c22'],
    [C, 2.1, 1.65, 2.1, 0, 2.46, 0, '#d9482b'],
    [U, 0.5, 0.28, 0.5, 0, 3.25, 0, '#f59e0b'],
    [O, 0.28, 0.38, 0.28, 0, 3.55, 0, '#ffd23f'],
  ],
  Bench: [
    [B, 2.1, 0.14, 0.62, 0, 0.5, 0, '#a86933'],
    [B, 2.1, 0.42, 0.1, 0, 0.84, -0.26, '#8f5525'],
    [B, 0.18, 0.5, 0.56, -0.82, 0.25, 0, '#2e323b'],
    [B, 0.18, 0.5, 0.56, 0.82, 0.25, 0, '#2e323b'],
  ],
  Bike: [
    [B, 0.18, 0.26, 1.32, 0, 0.68, 0, '#e11d48'],
    [B, 0.16, 0.5, 0.16, 0, 0.92, 0.46, '#2e323b'],
    [B, 0.72, 0.08, 0.08, 0, 1.12, 0.5, '#2e323b'],
    [O, 0.2, 0.7, 0.7, 0, 0.35, -0.62, '#1a1c20'],
    [O, 0.2, 0.7, 0.7, 0, 0.35, 0.62, '#1a1c20'],
  ],
  Cart: [
    [B, 1.65, 0.28, 1.05, 0, 0.82, 0, '#965a28'],
    [B, 1.65, 0.34, 0.1, 0, 1.05, -0.48, '#7a451c'],
    [B, 1.65, 0.34, 0.1, 0, 1.05, 0.48, '#7a451c'],
    [O, 0.18, 0.9, 0.9, -0.85, 0.45, 0, '#22242a'],
    [O, 0.18, 0.9, 0.9, 0.85, 0.45, 0, '#22242a'],
  ],
  TV: [
    [B, 1.1, 0.68, 0.46, 0, 0.34, 0, '#734420'],
    [B, 1.68, 1.04, 0.14, 0, 1.24, 0, '#1e2026'],
    [B, 1.52, 0.86, 0.06, 0, 1.24, 0.08, '#58c4ff'],
  ],
  Laptop: [
    [B, 0.82, 0.06, 0.58, 0, 0.98, 0, '#b5bbc7'],
    [B, 0.82, 0.56, 0.05, 0, 1.27, -0.28, '#262a33'],
    [B, 0.74, 0.48, 0.03, 0, 1.27, -0.26, '#4fc3f7'],
  ],
  Book: [
    [B, 0.54, 0.14, 0.74, 0, 0.07, 0, '#3949ab'],
    [B, 0.5, 0.1, 0.7, 0.03, 0.07, 0, '#fff7eb'],
  ],
  Cup: [
    [U, 0.32, 0.36, 0.32, 0, 0.18, 0, '#f8fafc'],
    [U, 0.27, 0.04, 0.27, 0, 0.34, 0, '#6f4e37'],
  ],
  Bag: [
    [B, 0.72, 0.62, 0.36, 0, 0.31, 0, '#6d4c41'],
    [B, 0.34, 0.18, 0.1, 0, 0.66, 0, '#4e342e'],
  ],
  Well: [
    [U, 1.48, 0.84, 1.48, 0, 0.42, 0, '#969ba6'],
    [U, 1.2, 0.12, 1.2, 0, 0.82, 0, '#2e7bb8'],
    [C, 1.9, 0.64, 1.9, 0, 2.08, 0, '#8d3b2b'],
    [B, 0.12, 1.44, 0.12, 0.68, 1.22, 0, '#5a3b28'],
    [B, 0.12, 1.44, 0.12, -0.68, 1.22, 0, '#5a3b28'],
  ],
  Fence: [
    [B, 2.4, 0.12, 0.1, 0, 0.78, 0, '#be8c52'],
    [B, 2.4, 0.12, 0.1, 0, 0.4, 0, '#be8c52'],
    [B, 0.16, 1.05, 0.16, -1.0, 0.52, 0, '#966634'],
    [B, 0.16, 1.05, 0.16, 0, 0.52, 0, '#966634'],
    [B, 0.16, 1.05, 0.16, 1.0, 0.52, 0, '#966634'],
  ],
  Rock: [
    [O, 1.25, 0.82, 1.05, 0, 0.34, 0, '#868b96'],
    [O, 0.75, 0.5, 0.68, 0.45, 0.22, 0.3, '#6e737e'],
  ],
  Bush: [
    [O, 1.24, 0.86, 1.06, 0, 0.38, 0, '#2d9e54'],
    [O, 0.82, 0.68, 0.78, 0.42, 0.42, 0.18, '#3ec46a'],
    [O, 0.76, 0.64, 0.72, -0.4, 0.35, -0.2, '#228044'],
  ],
  Rocket: [
    [U, 0.82, 2.05, 0.82, 0, 1.48, 0, '#f1f5f9'],
    [C, 0.84, 0.88, 0.84, 0, 2.94, 0, '#e53935'],
    [C, 1.46, 0.74, 1.46, 0, 0.37, 0, '#e53935'],
    [O, 0.32, 0.32, 0.16, 0, 1.85, 0.38, '#38bdf8'],
  ],
  Boat: [
    [B, 1.08, 0.42, 2.48, 0, 0.24, 0, '#8d5524'],
    [U, 0.09, 1.9, 0.09, 0, 1.38, 0, '#33363f'],
    [C, 1.06, 1.46, 0.12, 0, 1.56, 0.12, '#f8fafc'],
  ],
  Drum: [
    [U, 0.82, 0.72, 0.82, 0, 0.36, 0, '#c62828'],
    [U, 0.86, 0.06, 0.86, 0, 0.72, 0, '#ffe0b2'],
    [U, 0.86, 0.06, 0.86, 0, 0.06, 0, '#f5c542'],
  ],
  Umbrella: [
    [C, 2.15, 0.62, 2.15, 0, 2.28, 0, '#9333ea'],
    [U, 0.08, 2.1, 0.08, 0, 1.05, 0, '#30343f'],
    [U, 0.56, 0.1, 0.56, 0, 0.05, 0, '#444854'],
  ],
  Flag: [
    [U, 0.32, 0.14, 0.32, 0, 0.07, 0, '#4b5563'],
    [U, 0.08, 2.65, 0.08, 0, 1.35, 0, '#9ca3af'],
    [B, 1.05, 0.62, 0.05, 0.56, 2.26, 0, '#ff9933'],
  ],
  Pipe: [
    [B, 0.55, 0.42, 0.55, 0, 0.21, 0, '#64748b'],
    [U, 0.2, 0.95, 0.2, 0, 0.85, 0, '#0284c7'],
    [U, 0.22, 1.3, 0.22, 0.55, 1.15, 0, '#0284c7'],
    [O, 0.3, 0.12, 0.3, 0, 1.35, 0, '#dc2626'],
  ],
  SoilCutaway: [
    [B, 2.5, 1.15, 1.7, 0, 0.6, 0, '#78350f'],
  ],
  CauliflowerRow: [
    [B, 2.8, 0.34, 1.1, 0, 0.17, 0, '#6b3e1f'],
  ],
  CashFan: [
    [B, 0.56, 0.06, 0.28, 0, 0.18, 0, '#16a34a'],
    [B, 0.56, 0.06, 0.28, 0.04, 0.25, 0.02, '#a855f7'],
    [B, 0.56, 0.06, 0.28, -0.04, 0.32, -0.02, '#22c55e'],
    [B, 0.14, 0.22, 0.3, 0, 0.25, 0, '#fde047'],
  ],
  StripedBarrier: [
    [U, 0.09, 1.1, 0.09, -0.95, 0.55, 0, '#334155'],
    [U, 0.09, 1.1, 0.09, 0.95, 0.55, 0, '#334155'],
    [B, 2.2, 0.26, 0.08, 0, 0.92, 0, '#facc15'],
    [B, 0.42, 0.27, 0.09, -0.68, 0.92, 0, '#dc2626'],
    [B, 0.42, 0.27, 0.09, 0, 0.92, 0, '#dc2626'],
    [B, 0.42, 0.27, 0.09, 0.68, 0.92, 0, '#dc2626'],
  ],
  DripPipe: [
    [U, 0.09, 2.9, 0.09, 0, 0.16, 0, '#0f172a'],
    [U, 0.18, 0.24, 0.18, -1.35, 0.22, 0, '#0284c7'],
    [U, 0.18, 0.24, 0.18, 1.35, 0.22, 0, '#dc2626'],
  ],
};

export const BASE_PROP_NAMES = Object.keys(BUILTIN_PROPS);

export const SETS: Record<SetId, SetPalette> = {
  Day: {
    id: 'Day',
    label: 'Day',
    skyTop: '#3e8ef7',
    skyHorizon: '#bfe6ff',
    ground: '#70b85c',
    groundAccent: '#5da64a',
    fog: '#c4e8ff',
    fogNear: 18,
    fogFar: 62,
    sunColor: '#fff4dc',
    sunIntensity: 1.55,
    sunPos: [8, 13, 9],
    hemiSky: '#a8dcff',
    hemiGround: '#547348',
    hemiIntensity: 0.9,
    rimColor: '#fff0d4',
    rimIntensity: 0.6,
    preview: 'linear-gradient(180deg,#3e8ef7 0%,#bfe6ff 60%,#70b85c 60%,#4f8e3f 100%)',
  },
  Paddy: {
    id: 'Paddy',
    label: 'Paddy Field',
    skyTop: '#60a5fa',
    skyHorizon: '#dbeafe',
    ground: '#65a30d',
    groundAccent: '#4d7c0f',
    fog: '#d9f0ff',
    fogNear: 20,
    fogFar: 64,
    sunColor: '#fff7e6',
    sunIntensity: 1.72,
    sunPos: [9, 14, 8],
    hemiSky: '#bae6fd',
    hemiGround: '#3f6212',
    hemiIntensity: 0.95,
    rimColor: '#fef3c7',
    rimIntensity: 0.65,
    preview: 'linear-gradient(180deg,#60a5fa 0%,#dbeafe 55%,#38bdf8 55%,#38bdf8 64%,#65a30d 64%,#3f6212 100%)',
  },
  Sunset: {
    id: 'Sunset',
    label: 'Sunset',
    skyTop: '#5b3b8c',
    skyHorizon: '#ff9d6e',
    ground: '#ad7d4d',
    groundAccent: '#94673c',
    fog: '#f5a17a',
    fogNear: 16,
    fogFar: 58,
    sunColor: '#ffb578',
    sunIntensity: 1.65,
    sunPos: [-9, 6, 8],
    hemiSky: '#ffba91',
    hemiGround: '#4a3345',
    hemiIntensity: 0.78,
    rimColor: '#ffd28a',
    rimIntensity: 0.85,
    preview: 'linear-gradient(180deg,#5b3b8c 0%,#ff9d6e 60%,#ad7d4d 60%,#734f2f 100%)',
  },
  Night: {
    id: 'Night',
    label: 'Night',
    skyTop: '#0b1026',
    skyHorizon: '#1e2c5c',
    ground: '#263a45',
    groundAccent: '#1f3039',
    fog: '#19254d',
    fogNear: 14,
    fogFar: 52,
    sunColor: '#a8c4ff',
    sunIntensity: 0.95,
    sunPos: [-6, 12, 7],
    hemiSky: '#4460b0',
    hemiGround: '#1a2433',
    hemiIntensity: 0.65,
    rimColor: '#8cb2ff',
    rimIntensity: 0.85,
    preview: 'linear-gradient(180deg,#0b1026 0%,#1e2c5c 60%,#263a45 60%,#16232a 100%)',
  },
  Room: {
    id: 'Room',
    label: 'Room',
    skyTop: '#e8c298',
    skyHorizon: '#f4dcc0',
    ground: '#966341',
    groundAccent: '#7d4f32',
    fog: '#ead0b3',
    fogNear: 20,
    fogFar: 55,
    sunColor: '#ffedd1',
    sunIntensity: 1.4,
    sunPos: [6, 10, 8],
    hemiSky: '#ffe8cc',
    hemiGround: '#634029',
    hemiIntensity: 0.95,
    rimColor: '#ffe0b3',
    rimIntensity: 0.55,
    preview: 'linear-gradient(180deg,#e8c298 0%,#f4dcc0 60%,#966341 60%,#6a4227 100%)',
  },
  Forest: {
    id: 'Forest',
    label: 'Forest',
    skyTop: '#4f8f7b',
    skyHorizon: '#c9e8d3',
    ground: '#4a8544',
    groundAccent: '#3d7038',
    fog: '#bfe0cb',
    fogNear: 15,
    fogFar: 54,
    sunColor: '#fff5d4',
    sunIntensity: 1.45,
    sunPos: [7, 14, 6],
    hemiSky: '#bde3cb',
    hemiGround: '#2f4f2b',
    hemiIntensity: 0.85,
    rimColor: '#dcf7cc',
    rimIntensity: 0.65,
    preview: 'linear-gradient(180deg,#4f8f7b 0%,#c9e8d3 60%,#4a8544 60%,#30592b 100%)',
  },
  Beach: {
    id: 'Beach',
    label: 'Beach',
    skyTop: '#0ea5e9',
    skyHorizon: '#b9f3ff',
    ground: '#f2d399',
    groundAccent: '#e2bf7f',
    fog: '#c4f2ff',
    fogNear: 18,
    fogFar: 64,
    sunColor: '#fff7e0',
    sunIntensity: 1.7,
    sunPos: [10, 14, 8],
    hemiSky: '#bae6fd',
    hemiGround: '#c49d5d',
    hemiIntensity: 0.95,
    rimColor: '#fff3d6',
    rimIntensity: 0.6,
    preview: 'linear-gradient(180deg,#0ea5e9 0%,#b9f3ff 48%,#0284c7 48%,#0284c7 62%,#f2d399 62%,#d9b26f 100%)',
  },
  Studio: {
    id: 'Studio',
    label: 'Studio',
    skyTop: '#242733',
    skyHorizon: '#3c4257',
    ground: '#2f3444',
    groundAccent: '#272b38',
    fog: '#353a4c',
    fogNear: 18,
    fogFar: 60,
    sunColor: '#fff9ed',
    sunIntensity: 1.6,
    sunPos: [7, 11, 9],
    hemiSky: '#c7d2fe',
    hemiGround: '#2b2d38',
    hemiIntensity: 0.8,
    rimColor: '#fbbf24',
    rimIntensity: 0.9,
    preview: 'linear-gradient(180deg,#242733 0%,#3c4257 60%,#2f3444 60%,#1c1f29 100%)',
  },
};

export const SET_IDS = Object.keys(SETS) as SetId[];

export const QUICK_ACTIONS = [
  'idle',
  'talk',
  'wave',
  'dance',
  'jump',
  'sit',
  'laugh',
  'cry',
  'angry',
  'point',
  'namaste',
  'fall',
] as const;

export const OUTFITS = [
  'Saree',
  'Half Saree',
  'Lehenga Choli',
  'Anarkali Suit',
  'Salwar Kameez',
  'Ghagra Choli',
  'Mekhela Chador',
  'Kurta Pajama',
  'Dhoti Kurta',
  'Lungi & Shirt',
  'Sherwani',
  'Nehru Jacket',
  'Angavastram & Pancha',
  'Casual Shirt',
  'Suit',
] as const;

export const JEWELRY = [
  'Jhumkas',
  'Necklace',
  'Bangles',
  'Maang tikka',
  'Nose ring',
  'Bindi',
  'Turban',
  'Crown',
  'Glasses',
] as const;

export const SKIN_TONES = ['#f1c7a5', '#d9a577', '#b97a50', '#7a4a30'] as const;
export const SKIN_LABELS = ['Fair', 'Wheat', 'Brown', 'Deep'] as const;
export const SIZE_LABELS = ['Child', 'Adult', 'Tall'] as const;
export const SIZE_SCALES = [0.72, 1, 1.15] as const;
export const BODY_BASES = ['Male', 'Female', 'Hero', 'Cyber'] as const;
export const DRESS_PATTERNS = [
  'Solid Silk',
  'Zari Gold Border',
  'Madras Lungi Check',
  'Pochampally Ikat',
  'Bandhani Tie-Dye',
  'Banarasi Brocade',
  'Khadi Stripes',
] as const;

export interface IndianDressQuickStyle {
  label: string;
  outfitIdx: number;
  bodyIdx: number;
  patternIdx: number;
  c1: string;
  c2: string;
  jw: number[];
}

export const INDIAN_DRESS_PRESETS: IndianDressQuickStyle[] = [
  { label: 'Bridal Saree', outfitIdx: 0, bodyIdx: 1, patternIdx: 1, c1: '#b91c1c', c2: '#f59e0b', jw: [0, 1, 2, 3, 5] },
  { label: 'Half Saree', outfitIdx: 1, bodyIdx: 1, patternIdx: 1, c1: '#15803d', c2: '#db2777', jw: [0, 1, 2, 5] },
  { label: 'Lehenga', outfitIdx: 2, bodyIdx: 1, patternIdx: 5, c1: '#be185d', c2: '#fbbf24', jw: [0, 1, 2, 3, 5] },
  { label: 'Anarkali', outfitIdx: 3, bodyIdx: 1, patternIdx: 5, c1: '#4338ca', c2: '#f59e0b', jw: [0, 1, 5] },
  { label: 'Salwar', outfitIdx: 4, bodyIdx: 1, patternIdx: 4, c1: '#0f766e', c2: '#fbbf24', jw: [0, 5] },
  { label: 'Ghagra', outfitIdx: 5, bodyIdx: 1, patternIdx: 4, c1: '#ea580c', c2: '#facc15', jw: [0, 1, 2, 4, 5] },
  { label: 'Mekhela', outfitIdx: 6, bodyIdx: 1, patternIdx: 1, c1: '#fef3c7', c2: '#dc2626', jw: [1, 2, 5] },
  { label: 'Kurta Pajama', outfitIdx: 7, bodyIdx: 0, patternIdx: 6, c1: '#f59e0b', c2: '#f8fafc', jw: [] },
  { label: 'Dhoti Kurta', outfitIdx: 8, bodyIdx: 0, patternIdx: 1, c1: '#f8fafc', c2: '#d97706', jw: [6] },
  { label: 'Village Lungi', outfitIdx: 9, bodyIdx: 0, patternIdx: 2, c1: '#e2e8f0', c2: '#0f766e', jw: [6] },
  { label: 'Sherwani', outfitIdx: 10, bodyIdx: 0, patternIdx: 5, c1: '#fffbeb', c2: '#b91c1c', jw: [6, 1] },
  { label: 'Nehru Jacket', outfitIdx: 11, bodyIdx: 0, patternIdx: 3, c1: '#1e3a8a', c2: '#f8fafc', jw: [] },
  { label: 'Angavastram', outfitIdx: 12, bodyIdx: 0, patternIdx: 1, c1: '#fef3c7', c2: '#b45309', jw: [] },
];
export const PROP_SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL'] as const;
export const PROP_FORMS = ['Normal', 'Tall', 'Wide'] as const;
export const MOTION_MODES = ['Still', 'Spin', 'Slide', 'Pump', 'Swing'] as const;

export const BASE_SHOTS = ['Wide', 'Close', 'Side', 'High', 'Low'] as const;
export const EXTRA_SHOTS = ['Front', 'Left', 'Right', 'Back', 'Top', 'Shoulder', 'Face', 'Orbit', 'Zoom'] as const;
export const ALL_SHOTS = [...BASE_SHOTS, ...EXTRA_SHOTS] as const;

export const ARM_KEYS = [
  'rest', 'up', 'wave', 'clap', 'namaste', 'point', 'swim', 'drum',
  'hips', 'fly', 'think', 'salute', 'phone', 'row', 'punch', 'swing',
] as const;
export const LEG_KEYS = [
  'stand', 'squat', 'march', 'kick', 'sit', 'hop', 'run', 'bhangra',
  'kneel', 'tiptoe', 'shuffle', 'lunge',
] as const;
export const HEAD_KEYS = [
  'still', 'nod', 'shake', 'tilt', 'down', 'up', 'left', 'right', 'circle', 'bob',
] as const;
export const FACE_KEYS = [
  'calm', 'happy', 'shock', 'angry', 'sad', 'sleepy', 'focus', 'chatter',
] as const;
export const SPEED_VALUES = [0.4, 0.7, 1, 1.4, 2, 2.8, 4] as const;

export function makeStageObject(
  id: number,
  type: string,
  char: 0 | 1,
  x: number,
  z: number,
  rot = 0,
): StageObject {
  return { id, type, char, x, z, rot, scale: 1, moves: [], acts: [] };
}

export function createDemoScene(): SceneData {
  const ravi = makeStageObject(1, 'Ravi', 1, -4, 1, 0);
  ravi.moves = [{ t: 2, x: -0.8, z: 1 }];
  ravi.acts = [
    { t: 2.5, a: 'talk' },
    { t: 9, a: 'idle' },
    { t: 11, a: 'dance' },
  ];

  const priya = makeStageObject(2, 'Priya', 1, 0.8, 1, 0);
  priya.acts = [
    { t: 1, a: 'wave' },
    { t: 6, a: 'idle' },
    { t: 9, a: 'laugh' },
    { t: 11, a: 'dance' },
  ];

  return {
    set: 'Day',
    len: 20,
    noFace: true,
    noFaceV2: true,
    objs: [
      ravi,
      priya,
      makeStageObject(3, 'House', 0, -1.5, -5, 0),
      makeStageObject(4, 'Tree', 0, 2.6, -3, 0),
      makeStageObject(5, 'Auto', 0, 2.5, -0.8, 0),
    ],
    caps: [
      { t: 2.6, who: 1, text: 'Priya! Guess what?', dur: 2.6 },
      { t: 5.6, who: 1, text: 'I built my own cartoon studio!', dur: 2.6 },
      { t: 8.8, who: 2, text: 'No way! Show me!', dur: 2.6 },
      { t: 11.5, who: 1, text: 'Lights, camera, dance!', dur: 2.6 },
    ],
    shots: [
      { t: 0, s: 'Wide' },
      { t: 2.5, s: 'Close', id: 1 },
      { t: 8.6, s: 'Close', id: 2 },
      { t: 11, s: 'Low' },
    ],
  };
}

export function createPaddyDemoScene(): SceneData {
  const farmer = makeStageObject(1, 'Farmer', 1, 1.4, 0.2, -0.5);
  farmer.acts = [
    { t: 0, a: 'point' },
    { t: 5.5, a: 'talk' },
    { t: 9.5, a: 'wave' },
  ];

  const elder = makeStageObject(2, 'Elder', 1, -1.6, 1.6, 0.7);
  elder.acts = [
    { t: 0, a: 'idle' },
    { t: 2.8, a: 'talk' },
    { t: 6.0, a: 'idle' },
  ];

  const friend = makeStageObject(3, 'Ravi', 1, -2.8, 1.4, 0.6);
  friend.acts = [{ t: 0, a: 'idle' }, { t: 5.0, a: 'shock' }];

  return {
    set: 'Paddy',
    len: 14,
    noFace: false,
    noFaceV2: true,
    objs: [
      farmer,
      elder,
      friend,
      makeStageObject(4, 'Pipe', 0, 2.6, 2.2, 0),
      makeStageObject(5, 'House', 0, -5.5, -9, 0),
      makeStageObject(6, 'SoilCutaway', 0, -0.35, 2.35, 0.12),
    ],
    caps: [
      { t: 0.2, who: 1, text: 'WATER LET OUT', dur: 2.4 },
      { t: 2.8, who: 2, text: 'EMAYYA! FIELD DRYING!', dur: 2.8 },
      { t: 5.8, who: 3, text: 'OORANTHA SHOCK!', dur: 2.5 },
      { t: 8.6, who: 1, text: 'ALTERNATE WETTING & DRYING!', dur: 3.5 },
    ],
    shots: [
      { t: 0, s: 'High' },
      { t: 2.8, s: 'Face', id: 2 },
      { t: 5.8, s: 'Wide' },
      { t: 8.6, s: 'Face', id: 1 },
    ],
  };
}

export function createCauliflowerFarmScene(): SceneData {
  // Inspired by Katti Chupista 3D Shorts: furrowed CauliflowerRows, DripPipe, StripedBarrier & CashFan
  const farmer = makeStageObject(1, 'Farmer', 1, -0.35, 1.35, 0.15);
  farmer.moves = [
    { t: 5.0, x: -0.35, z: 1.35 },
    { t: 6.8, x: 1.05, z: 1.45 },
  ];
  farmer.acts = [
    { t: 0, a: 'point', dur: 3.2 },
    { t: 3.2, a: 'talk', dur: 3.3 },
    { t: 6.6, a: 'up|hop|nod|happy|1.2', dur: 3.2 },
    { t: 9.8, a: 'namaste', dur: 3.2 },
  ];

  return {
    set: 'Paddy',
    len: 13,
    noFace: false,
    noFaceV2: true,
    objs: [
      farmer,
      makeStageObject(2, 'CauliflowerRow', 0, -1.6, -1.4, 0),
      makeStageObject(3, 'CauliflowerRow', 0, 1.6, -1.4, 0),
      makeStageObject(4, 'CauliflowerRow', 0, -1.6, -3.2, 0),
      makeStageObject(5, 'CauliflowerRow', 0, 1.6, -3.2, 0),
      makeStageObject(6, 'DripPipe', 0, 0, -2.3, 0),
      makeStageObject(7, 'StripedBarrier', 0, 2.2, 1.2, -0.25),
      makeStageObject(8, 'CashFan', 0, 0.65, 2.1, 0),
      makeStageObject(9, 'Tree', 0, -4.4, -5.8, 0),
      makeStageObject(10, 'House', 0, 4.8, -7.2, -0.3),
    ],
    caps: [
      { t: 0.3, who: 1, text: '65 DAYS · 1 ACRE CAULIFLOWER FARM!', dur: 2.8 },
      { t: 3.4, who: 1, text: 'DRIP IRRIGATION SAVES 50% WATER!', dur: 3.0 },
      { t: 6.8, who: 1, text: 'UP TO ₹1.35 LAKHS PROFIT PER HARVEST!', dur: 3.0 },
      { t: 10.0, who: 1, text: 'SUBSCRIBE FOR NEXT FARM 3D STORY!', dur: 2.8 },
    ],
    shots: [
      { t: 0, s: 'Wide' },
      { t: 3.3, s: 'Close', id: 2 },
      { t: 6.6, s: 'Face', id: 1 },
      { t: 9.8, s: 'Low', id: 1 },
    ],
  };
}

export function createAllCastStoryScene(): SceneData {
  // Complete 26-second storyline featuring all cast presets, Indian dresses, rigged animals & SoilCutaway
  const ravi = makeStageObject(1, 'Ravi', 1, -3.2, 1.4, 0.35);
  ravi.moves = [
    { t: 1.5, x: -1.6, z: 1.2 },
    { t: 18, x: -1.2, z: 1.4 },
  ];
  ravi.acts = [
    { t: 0, a: 'namaste', dur: 2.5 },
    { t: 2.5, a: 'talk', dur: 4 },
    { t: 10, a: 'point', dur: 3 },
    { t: 19, a: 'dance', dur: 7 },
  ];

  // Priya in Bridal Silk Saree with Jhumkas, Necklace, Bangles, Maang tikka & Bindi
  const priya = makeStageObject(2, 'Priya~1~0~#b91c1c~#f59e0b~0.1.2.3.5~1~1~1~#1e1310', 1, 1.4, 1.2, -0.4);
  priya.moves = [{ t: 17, x: 0.9, z: 1.5 }];
  priya.acts = [
    { t: 0, a: 'wave', dur: 2.5 },
    { t: 6, a: 'talk', dur: 3.5 },
    { t: 14, a: 'laugh', dur: 3 },
    { t: 19, a: 'dance', dur: 7 },
  ];

  const farmer = makeStageObject(3, 'Farmer', 1, -0.2, 0.2, 0.1);
  farmer.acts = [
    { t: 4.5, a: 'point', dur: 3.5 },
    { t: 8, a: 'talk', dur: 4 },
    { t: 19, a: 'dance', dur: 7 },
  ];

  const elder = makeStageObject(4, 'Elder', 1, 3.2, -0.2, -0.65);
  elder.moves = [{ t: 13.5, x: 2.0, z: 0.6 }];
  elder.acts = [
    { t: 14, a: 'namaste', dur: 2 },
    { t: 16, a: 'talk', dur: 3 },
    { t: 19, a: 'laugh', dur: 7 },
  ];

  const chintu = makeStageObject(5, 'Chintu', 1, -4.6, 2.2, 0.55);
  chintu.moves = [{ t: 8.5, x: -2.6, z: 2.1, run: true }];
  chintu.acts = [
    { t: 0, a: 'jump', dur: 3 },
    { t: 10, a: 'clap|hop|bob|happy|1.4', dur: 3.5 },
    { t: 19, a: 'dance', dur: 7 },
  ];

  const soldier = makeStageObject(6, 'Soldier', 1, 4.4, 1.5, -0.75);
  soldier.acts = [
    { t: 0, a: 'salute|stand|still|focus|1', dur: 3.5 },
    { t: 11, a: 'talk', dur: 3 },
    { t: 19, a: 'dance', dur: 7 },
  ];

  const robo = makeStageObject(7, 'Robo', 1, 2.2, -1.8, -0.3);
  robo.moves = [{ t: 8, x: 0.6, z: -0.9 }];
  robo.acts = [
    { t: 9.5, a: 'point', dur: 2.5 },
    { t: 12, a: 'talk', dur: 3 },
    { t: 19, a: 'dance', dur: 7 },
  ];

  const fox = makeStageObject(8, 'Fox', 1, -2.5, 3.1, 0.8);
  fox.moves = [
    { t: 15, x: -2.5, z: 3.1 },
    { t: 18.5, x: 2.2, z: 3.1, run: true },
  ];

  const horse = makeStageObject(9, 'Horse', 1, -5.2, -2.2, 0.9);
  horse.moves = [{ t: 13, x: 4.5, z: -2.4, run: true }];

  const parrot = makeStageObject(10, 'Parrot', 1, -3.5, -0.5, 0.7);
  parrot.moves = [{ t: 2, x: 3.6, z: 0.8 }];

  return {
    set: 'Paddy',
    len: 26,
    noFace: false,
    noFaceV2: true,
    objs: [
      ravi,
      priya,
      farmer,
      elder,
      chintu,
      soldier,
      robo,
      fox,
      horse,
      parrot,
      makeStageObject(11, 'SoilCutaway', 0, -0.2, 1.95, 0.1),
      makeStageObject(12, 'Temple', 0, 5.5, -7.2, -0.3),
      makeStageObject(13, 'House', 0, -5.8, -7.5, 0.25),
      makeStageObject(14, 'Well', 0, -3.8, -3.6, 0),
      makeStageObject(15, 'Tree', 0, 2.8, -4.5, 0),
      makeStageObject(16, 'Auto', 0, -6.2, -2.8, 0.4),
      makeStageObject(17, 'Diya', 0, 0.6, 2.4, 0),
    ],
    caps: [
      { t: 0.5, who: 1, text: 'Namaste village! Harvest festival begins today!', dur: 3.2 },
      { t: 4.5, who: 3, text: 'Look inside the paddy soil — roots & water are balanced!', dur: 3.6 },
      { t: 8.5, who: 2, text: 'Even Robo came to inspect our green crops!', dur: 3.0 },
      { t: 11.8, who: 7, text: 'Moisture optimal! Oxygen bubbles thriving underground!', dur: 3.0 },
      { t: 15.2, who: 4, text: 'Nature, science, and tradition together bring prosperity!', dur: 3.6 },
      { t: 19.5, who: 5, text: 'Hurray! Harvest dance time everyone!', dur: 4.5 },
    ],
    shots: [
      { t: 0, s: 'Wide' },
      { t: 2.2, s: 'Face', id: 1 },
      { t: 4.5, s: 'Close', id: 3 },
      { t: 7.5, s: 'Face', id: 2 },
      { t: 9.8, s: 'Shoulder', id: 2 },
      { t: 11.8, s: 'Close', id: 7 },
      { t: 15.0, s: 'Face', id: 4 },
      { t: 18.8, s: 'Orbit', id: 1 },
      { t: 22.8, s: 'Wide' },
    ],
  };
}

export function createEmptyScene(set: SetId = 'Day'): SceneData {
  return {
    set,
    len: 30,
    noFace: true,
    noFaceV2: true,
    objs: [],
    caps: [],
    shots: [{ t: 0, s: 'Wide' }],
  };
}

export function getDisplayName(type: string): string {
  return type.split('~')[0] || 'Object';
}
