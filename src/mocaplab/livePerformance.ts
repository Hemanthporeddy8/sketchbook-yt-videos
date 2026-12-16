import * as THREE from "three";
import { FaceLandmarker, FilesetResolver, PoseLandmarker } from "@mediapipe/tasks-vision";
import { create } from "zustand";

/* -------------------------------------------------------------------------- */
/* Unified 52-Blendshape + Head + Full-Body Performance Engine                */
/* Drives all 4 animation styles simultaneously from Webcam, Video, or Demo.  */
/* Uses MediaPipe 3D Facial Transformation Matrix + direct lip geometry.      */
/* -------------------------------------------------------------------------- */

export type InputSource = "demo" | "webcam" | "video";
export type DemoMood = "comedy" | "mythic" | "shock" | "storytime";

export interface LandmarkPt {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export interface PerformanceFrame {
  time: number;
  /** Full ARKit-style facial blendshapes (52 shapes keyed by standard name) */
  bs: Record<string, number>;
  /** Direct geometric lip opening (0..1) and width ratio (0.6..1.4) for tight lip sync */
  lipOpen: number;
  lipWidth: number;
  /** Smooth head orientation in radians (+pitch = nod DOWN, +yaw = turn RIGHT on screen) */
  headPitch: number;
  headYaw: number;
  headRoll: number;
  /** Subtle head translation (-1..1) */
  headX: number;
  headY: number;
  /** Upper body lean & twist */
  torsoRoll: number;
  torsoYaw: number;
  shoulderLiftL: number;
  shoulderLiftR: number;
  /** Arm joint angles (radians) */
  lArmPitch: number;
  lArmRoll: number;
  lElbowBend: number;
  rArmPitch: number;
  rArmRoll: number;
  rElbowBend: number;
  /** Normalized hand targets for 2D IK (-1..1) */
  lHandX: number;
  lHandY: number;
  rHandX: number;
  rHandY: number;
  /** Full-body hip & leg motion */
  hipX: number;
  hipY: number;
  lHipPitch: number;
  lKneeBend: number;
  rHipPitch: number;
  rKneeBend: number;
  /** Live microphone amplitude 0..1 */
  micLevel: number;
  faceDetected: boolean;
  bodyDetected: boolean;
}

/** Shared raw landmarks buffer for drawing the live tracking mesh over the webcam preview. */
export const liveOverlay: {
  face: LandmarkPt[] | null;
  pose: LandmarkPt[] | null;
  lipOpen: number;
  mirror: boolean;
} = {
  face: null,
  pose: null,
  lipOpen: 0,
  mirror: true,
};

const ARKIT_KEYS = [
  "browDownLeft", "browDownRight", "browInnerUp", "browOuterUpLeft", "browOuterUpRight",
  "cheekPuff", "cheekSquintLeft", "cheekSquintRight",
  "eyeBlinkLeft", "eyeBlinkRight", "eyeLookDownLeft", "eyeLookDownRight",
  "eyeLookInLeft", "eyeLookInRight", "eyeLookOutLeft", "eyeLookOutRight",
  "eyeLookUpLeft", "eyeLookUpRight", "eyeSquintLeft", "eyeSquintRight",
  "eyeWideLeft", "eyeWideRight",
  "jawForward", "jawLeft", "jawOpen", "jawRight",
  "mouthClose", "mouthDimpleLeft", "mouthDimpleRight", "mouthFrownLeft", "mouthFrownRight",
  "mouthFunnel", "mouthLeft", "mouthLowerDownLeft", "mouthLowerDownRight",
  "mouthPressLeft", "mouthPressRight", "mouthPucker", "mouthRight",
  "mouthRollLower", "mouthRollUpper", "mouthShrugLower", "mouthShrugUpper",
  "mouthSmileLeft", "mouthSmileRight", "mouthStretchLeft", "mouthStretchRight",
  "mouthUpperUpLeft", "mouthUpperUpRight",
  "noseSneerLeft", "noseSneerRight", "tongueOut",
] as const;

const FAST_LIP_KEYS = new Set<string>([
  "jawOpen", "jawLeft", "jawRight", "mouthClose", "mouthPucker", "mouthFunnel",
  "mouthSmileLeft", "mouthSmileRight", "mouthFrownLeft", "mouthFrownRight",
  "mouthStretchLeft", "mouthStretchRight", "mouthUpperUpLeft", "mouthUpperUpRight",
  "mouthLowerDownLeft", "mouthLowerDownRight", "mouthPressLeft", "mouthPressRight",
  "tongueOut",
]);

function makeEmptyBlendshapes(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const k of ARKIT_KEYS) out[k] = 0;
  return out;
}

export const livePerf: PerformanceFrame = {
  time: 0,
  bs: makeEmptyBlendshapes(),
  lipOpen: 0,
  lipWidth: 1,
  headPitch: 0,
  headYaw: 0,
  headRoll: 0,
  headX: 0,
  headY: 0,
  torsoRoll: 0,
  torsoYaw: 0,
  shoulderLiftL: 0,
  shoulderLiftR: 0,
  lArmPitch: 0.12,
  lArmRoll: 0.16,
  lElbowBend: 0.35,
  rArmPitch: 0.12,
  rArmRoll: -0.16,
  rElbowBend: 0.35,
  lHandX: -0.55,
  lHandY: -0.35,
  rHandX: 0.55,
  rHandY: -0.35,
  hipX: 0,
  hipY: 0,
  lHipPitch: 0,
  lKneeBend: 0.05,
  rHipPitch: 0,
  rKneeBend: 0.05,
  micLevel: 0,
  faceDetected: true,
  bodyDetected: true,
};

export function bsVal(key: string, exaggeration = 1): number {
  const raw = livePerf.bs[key] ?? 0;
  return Math.min(1, Math.max(0, raw * exaggeration));
}

export interface MocapLabUIState {
  source: InputSource;
  cameraStarting: boolean;
  demoMood: DemoMood;
  exaggeration: number;
  lowLightBoost: boolean;
  voiceLipAssist: boolean;
  loadingModels: boolean;
  error: string | null;
  status: string;
  faceOk: boolean;
  bodyOk: boolean;
  micActive: boolean;
  videoName: string;
  mirrorCamera: boolean;
  customGlbUrl: string | null;
  customGlbName: string | null;
  setDemoMood: (m: DemoMood) => void;
  setExaggeration: (v: number) => void;
  setLowLightBoost: (v: boolean) => void;
  setVoiceLipAssist: (v: boolean) => void;
  setMirrorCamera: (v: boolean) => void;
  setCustomGlb: (url: string | null, name: string | null) => void;
}

export const useMocapLab = create<MocapLabUIState>()((set) => ({
  source: "demo",
  cameraStarting: false,
  demoMood: "comedy",
  exaggeration: 1.35,
  lowLightBoost: true,
  voiceLipAssist: true,
  loadingModels: false,
  error: null,
  status: "Demo acting active — start camera or drop a video anytime",
  faceOk: true,
  bodyOk: true,
  micActive: false,
  videoName: "",
  mirrorCamera: true,
  customGlbUrl: null,
  customGlbName: null,
  setDemoMood: (demoMood) => set({ demoMood }),
  setExaggeration: (exaggeration) => set({ exaggeration }),
  setLowLightBoost: (lowLightBoost) => set({ lowLightBoost }),
  setVoiceLipAssist: (voiceLipAssist) => set({ voiceLipAssist }),
  setMirrorCamera: (mirrorCamera) => set({ mirrorCamera }),
  setCustomGlb: (customGlbUrl, customGlbName) =>
    set((prev) => {
      if (prev.customGlbUrl && prev.customGlbUrl !== customGlbUrl) {
        URL.revokeObjectURL(prev.customGlbUrl);
      }
      return { customGlbUrl, customGlbName };
    }),
}));

/* -------------------------------------------------------------------------- */
/* Expressive Procedural Acting Demo                                          */
/* -------------------------------------------------------------------------- */

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function evalDemoPerformance(t: number, mood: DemoMood) {
  const bs = livePerf.bs;
  for (const k of ARKIT_KEYS) bs[k] = 0;

  const blinkCycle = t % 3.4;
  const blink = blinkCycle < 0.14 ? Math.sin((blinkCycle / 0.14) * Math.PI) : 0;
  bs.eyeBlinkLeft = blink;
  bs.eyeBlinkRight = blink;

  const phrase = Math.sin(t * 1.15) * 0.5 + 0.5;
  const syllable = Math.max(0, Math.sin(t * 11.5) * 0.65 + Math.sin(t * 7.2) * 0.35);
  const talking = phrase > 0.22 ? syllable : 0;

  if (mood === "comedy") {
    const beat = (t % 6.0) / 6.0;
    const smirkPhase = Math.sin(beat * Math.PI * 2);
    bs.jawOpen = clamp01(talking * 0.68 + (beat > 0.72 && beat < 0.88 ? 0.55 : 0));
    bs.mouthSmileLeft = clamp01(0.45 + Math.max(0, smirkPhase) * 0.55);
    bs.mouthSmileRight = clamp01(0.18 + Math.max(0, -smirkPhase) * 0.45);
    bs.mouthPucker = clamp01(Math.max(0, Math.sin(t * 3.1 - 0.5)) * 0.45 * talking);
    bs.mouthFunnel = clamp01(Math.max(0, Math.cos(t * 4.4)) * 0.35 * talking);
    bs.browOuterUpLeft = clamp01(Math.max(0, smirkPhase) * 0.85);
    bs.browDownRight = clamp01(Math.max(0, smirkPhase) * 0.45);
    bs.browInnerUp = clamp01(beat > 0.68 && beat < 0.9 ? 0.85 : 0.15);
    bs.cheekSquintLeft = bs.mouthSmileLeft * 0.55;
    bs.cheekSquintRight = bs.mouthSmileRight * 0.55;
    bs.cheekPuff = clamp01(beat > 0.42 && beat < 0.56 ? Math.sin(((beat - 0.42) / 0.14) * Math.PI) * 0.75 : 0);
    bs.noseSneerLeft = clamp01(beat > 0.25 && beat < 0.38 ? 0.55 : 0);
    bs.eyeWideLeft = clamp01(beat > 0.7 && beat < 0.88 ? 0.75 : 0);
    bs.eyeWideRight = bs.eyeWideLeft;
    const glance = Math.sin(t * 1.6);
    bs.eyeLookOutLeft = clamp01(glance * 0.55);
    bs.eyeLookInRight = clamp01(glance * 0.55);
    bs.eyeLookInLeft = clamp01(-glance * 0.55);
    bs.eyeLookOutRight = clamp01(-glance * 0.55);

    livePerf.headYaw = Math.sin(t * 1.45) * 0.28;
    livePerf.headPitch = Math.sin(t * 2.9) * 0.11;
    livePerf.headRoll = Math.sin(t * 1.15) * 0.18;
    livePerf.torsoRoll = Math.sin(t * 1.15) * 0.07;
    livePerf.torsoYaw = Math.sin(t * 0.85) * 0.12;
    livePerf.shoulderLiftL = Math.max(0, smirkPhase) * 0.25;
    livePerf.shoulderLiftR = Math.max(0, -smirkPhase) * 0.25;

    livePerf.rArmPitch = 0.45 + Math.sin(t * 3.8) * 0.42;
    livePerf.rArmRoll = -0.35 - Math.cos(t * 2.1) * 0.2;
    livePerf.rElbowBend = 0.85 + Math.sin(t * 4.2) * 0.35;
    livePerf.lArmPitch = 0.25 + Math.cos(t * 2.7) * 0.3;
    livePerf.lArmRoll = 0.28 + Math.sin(t * 1.9) * 0.15;
    livePerf.lElbowBend = 0.65 + Math.cos(t * 3.1) * 0.25;
    livePerf.rHandX = 0.55 + Math.sin(t * 3.2) * 0.24;
    livePerf.rHandY = 0.05 + Math.sin(t * 4.5) * 0.28;
    livePerf.lHandX = -0.55 + Math.cos(t * 2.3) * 0.18;
    livePerf.lHandY = -0.15 + Math.sin(t * 2.9) * 0.22;

    // Subtle full-body weight shift
    livePerf.hipX = Math.sin(t * 1.2) * 0.06;
    livePerf.hipY = Math.abs(Math.sin(t * 2.4)) * 0.025;
    livePerf.lHipPitch = Math.sin(t * 1.2) * 0.12;
    livePerf.rHipPitch = -Math.sin(t * 1.2) * 0.12;
    livePerf.lKneeBend = 0.08 + Math.max(0, -Math.sin(t * 1.2)) * 0.14;
    livePerf.rKneeBend = 0.08 + Math.max(0, Math.sin(t * 1.2)) * 0.14;
  } else if (mood === "mythic") {
    const surge = Math.sin(t * 1.3) * 0.5 + 0.5;
    bs.browDownLeft = clamp01(0.65 + surge * 0.35);
    bs.browDownRight = clamp01(0.65 + surge * 0.35);
    bs.eyeSquintLeft = 0.4;
    bs.eyeSquintRight = 0.4;
    bs.jawOpen = clamp01(talking * 0.55 + (surge > 0.82 ? 0.35 : 0));
    bs.mouthFrownLeft = 0.35;
    bs.mouthFrownRight = 0.35;
    bs.mouthShrugUpper = 0.3;
    bs.noseSneerLeft = surge * 0.45;
    bs.noseSneerRight = surge * 0.45;
    bs.mouthFunnel = talking * 0.3;

    livePerf.headYaw = Math.sin(t * 0.75) * 0.22;
    livePerf.headPitch = -0.06 + Math.sin(t * 1.5) * 0.08;
    livePerf.headRoll = Math.sin(t * 0.65) * 0.07;
    livePerf.torsoRoll = Math.sin(t * 0.7) * 0.05;
    livePerf.torsoYaw = Math.sin(t * 0.6) * 0.15;
    livePerf.shoulderLiftL = 0.15;
    livePerf.shoulderLiftR = 0.15;

    livePerf.rArmPitch = 0.65 + surge * 0.45;
    livePerf.rArmRoll = -0.35;
    livePerf.rElbowBend = 0.75 + Math.sin(t * 2.4) * 0.25;
    livePerf.lArmPitch = 0.25;
    livePerf.lArmRoll = 0.25;
    livePerf.lElbowBend = 0.55;
    livePerf.rHandX = 0.6 + surge * 0.22;
    livePerf.rHandY = 0.15 + surge * 0.35;
    livePerf.lHandX = -0.58;
    livePerf.lHandY = -0.25;

    livePerf.hipX = Math.sin(t * 0.6) * 0.04;
    livePerf.hipY = -0.02 + surge * 0.02;
    livePerf.lHipPitch = 0.12;
    livePerf.rHipPitch = -0.1;
    livePerf.lKneeBend = 0.14;
    livePerf.rKneeBend = 0.12;
  } else if (mood === "shock") {
    const cycle = (t % 4.0) / 4.0;
    const pop = cycle > 0.25 && cycle < 0.8 ? Math.sin(((cycle - 0.25) / 0.55) * Math.PI) : 0;
    bs.eyeWideLeft = clamp01(0.2 + pop * 0.8);
    bs.eyeWideRight = clamp01(0.2 + pop * 0.8);
    bs.browInnerUp = clamp01(0.2 + pop * 0.8);
    bs.browOuterUpLeft = clamp01(pop * 0.9);
    bs.browOuterUpRight = clamp01(pop * 0.9);
    bs.jawOpen = clamp01(pop * 0.9 + talking * 0.25);
    bs.mouthFunnel = clamp01(pop * 0.65);
    bs.eyeBlinkLeft = pop > 0.2 ? 0 : blink;
    bs.eyeBlinkRight = pop > 0.2 ? 0 : blink;

    livePerf.headYaw = Math.sin(t * 2.4) * 0.24 * (1 - pop * 0.5);
    livePerf.headPitch = -pop * 0.14;
    livePerf.headRoll = Math.sin(t * 3.1) * 0.14;
    livePerf.torsoRoll = Math.sin(t * 2.2) * 0.06;
    livePerf.torsoYaw = 0;
    livePerf.shoulderLiftL = pop * 0.45;
    livePerf.shoulderLiftR = pop * 0.45;

    livePerf.lArmPitch = 0.2 + pop * 0.95;
    livePerf.lArmRoll = 0.25 + pop * 0.35;
    livePerf.lElbowBend = 0.4 + pop * 0.85;
    livePerf.rArmPitch = 0.2 + pop * 0.95;
    livePerf.rArmRoll = -0.25 - pop * 0.35;
    livePerf.rElbowBend = 0.4 + pop * 0.85;
    livePerf.lHandX = -0.52 + pop * 0.15;
    livePerf.lHandY = -0.25 + pop * 0.65;
    livePerf.rHandX = 0.52 - pop * 0.15;
    livePerf.rHandY = -0.25 + pop * 0.65;

    livePerf.hipX = 0;
    livePerf.hipY = pop * 0.06;
    livePerf.lHipPitch = -pop * 0.1;
    livePerf.rHipPitch = -pop * 0.1;
    livePerf.lKneeBend = 0.08 + pop * 0.18;
    livePerf.rKneeBend = 0.08 + pop * 0.18;
  } else {
    bs.mouthSmileLeft = 0.45 + Math.sin(t * 1.4) * 0.15;
    bs.mouthSmileRight = 0.45 + Math.sin(t * 1.4) * 0.15;
    bs.jawOpen = clamp01(talking * 0.6);
    bs.mouthPucker = clamp01(Math.sin(t * 5.2) * 0.3 * talking);
    bs.browInnerUp = clamp01(Math.max(0, Math.sin(t * 2.1)) * 0.45);
    bs.browOuterUpLeft = bs.browInnerUp * 0.6;
    bs.browOuterUpRight = bs.browInnerUp * 0.6;
    bs.cheekSquintLeft = 0.25;
    bs.cheekSquintRight = 0.25;

    livePerf.headYaw = Math.sin(t * 1.1) * 0.18;
    livePerf.headPitch = Math.sin(t * 2.3) * 0.08;
    livePerf.headRoll = Math.sin(t * 0.9) * 0.1;
    livePerf.torsoRoll = Math.sin(t * 0.9) * 0.04;
    livePerf.torsoYaw = Math.sin(t * 0.7) * 0.08;
    livePerf.shoulderLiftL = 0.05;
    livePerf.shoulderLiftR = 0.05;

    livePerf.rArmPitch = 0.45 + Math.sin(t * 2.8) * 0.22;
    livePerf.rArmRoll = -0.28;
    livePerf.rElbowBend = 0.75 + Math.sin(t * 3.1) * 0.2;
    livePerf.lArmPitch = 0.35 + Math.cos(t * 2.2) * 0.2;
    livePerf.lArmRoll = 0.28;
    livePerf.lElbowBend = 0.7 + Math.cos(t * 2.5) * 0.18;
    livePerf.rHandX = 0.5 + Math.sin(t * 2.6) * 0.16;
    livePerf.rHandY = -0.05 + Math.sin(t * 3.4) * 0.16;
    livePerf.lHandX = -0.5 + Math.cos(t * 2.2) * 0.14;
    livePerf.lHandY = -0.08 + Math.cos(t * 2.9) * 0.14;

    livePerf.hipX = Math.sin(t * 0.9) * 0.04;
    livePerf.hipY = Math.sin(t * 1.8) * 0.015;
    livePerf.lHipPitch = 0.04;
    livePerf.rHipPitch = -0.04;
    livePerf.lKneeBend = 0.06;
    livePerf.rKneeBend = 0.06;
  }

  livePerf.lipOpen = bs.jawOpen;
  livePerf.lipWidth = 1 + (bs.mouthSmileLeft + bs.mouthSmileRight) * 0.15 - bs.mouthPucker * 0.3;
  livePerf.headX = Math.sin(t * 0.9) * 0.08;
  livePerf.headY = Math.sin(t * 1.8) * 0.04;
  livePerf.micLevel = talking * 0.7;
  livePerf.faceDetected = true;
  livePerf.bodyDetected = true;
  liveOverlay.face = null;
  liveOverlay.pose = null;
}

/* -------------------------------------------------------------------------- */
/* MediaPipe Face + Pose Live Tracker (Webcam & Uploaded Video)               */
/* -------------------------------------------------------------------------- */

const WASM_URL = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const POSE_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task";
const FACE_URL = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task";

let faceLM: FaceLandmarker | null = null;
let poseLM: PoseLandmarker | null = null;
let modelPromise: Promise<void> | null = null;

let videoEl: HTMLVideoElement | null = null;
let mediaStream: MediaStream | null = null;
const activeStreams = new Set<MediaStream>();
let sessionToken = 0;
let videoObjectUrl: string | null = null;
let audioCtx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let audioBuf: Uint8Array<ArrayBuffer> | null = null;
let rafId = 0;
let lastVideoTime = -1;
let lastUiTick = 0;
let running = false;
let hipBaseY = -1;

// Pre-allocated math helpers for zero-GC matrix Euler extraction
const _faceMat = new THREE.Matrix4();
const _faceEuler = new THREE.Euler(0, 0, 0, "YXZ");

async function withDelegate<T>(fn: (delegate: "GPU" | "CPU") => Promise<T>): Promise<T> {
  try {
    return await fn("GPU");
  } catch {
    return await fn("CPU");
  }
}

async function ensureTrackers(): Promise<void> {
  if (faceLM && poseLM) return;
  if (modelPromise) return modelPromise;
  modelPromise = (async () => {
    useMocapLab.setState({ loadingModels: true, error: null, status: "Loading AI face & body trackers…" });
    try {
      const vision = await FilesetResolver.forVisionTasks(WASM_URL);
      // Lower confidence thresholds so low-res or dim laptop webcams stay locked onto face & lips
      faceLM = await withDelegate((delegate) =>
        FaceLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_URL, delegate },
          runningMode: "VIDEO",
          numFaces: 1,
          minFaceDetectionConfidence: 0.32,
          minFacePresenceConfidence: 0.32,
          minTrackingConfidence: 0.32,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
        }),
      );
      poseLM = await withDelegate((delegate) =>
        PoseLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: POSE_URL, delegate },
          runningMode: "VIDEO",
          numPoses: 1,
          minPoseDetectionConfidence: 0.35,
          minPosePresenceConfidence: 0.35,
          minTrackingConfidence: 0.35,
        }),
      );
      useMocapLab.setState({ loadingModels: false, error: null, status: "Trackers ready" });
    } catch (err) {
      modelPromise = null;
      useMocapLab.setState({
        loadingModels: false,
        error: "Could not load MediaPipe AI models. Check your internet connection.",
        status: "Tracker load failed",
      });
      throw err;
    }
  })();
  return modelPromise;
}

function sampleMicLevel(): number {
  if (!analyser || !audioBuf) return 0;
  analyser.getByteTimeDomainData(audioBuf);
  let sum = 0;
  for (let i = 0; i < audioBuf.length; i++) {
    const v = (audioBuf[i] - 128) / 128;
    sum += v * v;
  }
  const rms = Math.sqrt(sum / audioBuf.length);
  return clamp01((rms - 0.015) * 5.2);
}

function setupMicAnalyser(stream: MediaStream) {
  try {
    const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtor();
    const src = audioCtx.createMediaStreamSource(stream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 256;
    src.connect(analyser);
    audioBuf = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    useMocapLab.setState({ micActive: true });
  } catch {
    useMocapLab.setState({ micActive: false });
  }
}

function teardownAudio() {
  if (audioCtx) {
    audioCtx.close().catch(() => undefined);
    audioCtx = null;
  }
  analyser = null;
  audioBuf = null;
  useMocapLab.setState({ micActive: false });
}

export function getActiveMediaStream(): MediaStream | null {
  return mediaStream;
}

export function getActiveVideoElement(): HTMLVideoElement | null {
  return videoEl;
}

function processLiveFrame(nowMs: number) {
  const st = useMocapLab.getState();
  livePerf.time = nowMs / 1000;

  if (st.source === "demo") {
    evalDemoPerformance(livePerf.time, st.demoMood);
    return;
  }

  if (!videoEl || videoEl.readyState < 2 || !faceLM || !poseLM) return;
  if (videoEl.currentTime === lastVideoTime) return;
  lastVideoTime = videoEl.currentTime;

  const ts = st.source === "webcam" ? nowMs : Math.max(1, videoEl.currentTime * 1000);
  let fr: ReturnType<FaceLandmarker["detectForVideo"]> | null = null;
  let pr: ReturnType<PoseLandmarker["detectForVideo"]> | null = null;
  try {
    fr = faceLM.detectForVideo(videoEl, ts);
    pr = poseLM.detectForVideo(videoEl, ts);
  } catch {
    return;
  }

  const isMirrored = st.source === "webcam" && st.mirrorCamera;
  const mirror = isMirrored ? -1 : 1;
  const aspect = (videoEl.videoWidth || 640) / (videoEl.videoHeight || 480);
  const mic = sampleMicLevel();
  livePerf.micLevel = lerp(livePerf.micLevel, mic, 0.55);

  liveOverlay.mirror = isMirrored;

  let faceOk = false;
  if (fr?.faceLandmarks?.[0]) {
    faceOk = true;
    const fl = fr.faceLandmarks[0];
    liveOverlay.face = fl;

    // 1. Direct real-time lip geometry from inner lip landmarks (13 upper, 14 lower, 61 & 291 corners)
    const eyeSpan = Math.hypot((fl[263].x - fl[33].x) * aspect, fl[263].y - fl[33].y) || 0.14;
    const innerLipGap = Math.hypot((fl[14].x - fl[13].x) * aspect, fl[14].y - fl[13].y) / eyeSpan;
    const mouthWidthNorm = Math.hypot((fl[291].x - fl[61].x) * aspect, fl[291].y - fl[61].y) / eyeSpan;

    // Scale-invariant geometric lip opening (0 = shut, 1 = wide open)
    const geoLipOpen = clamp01((innerLipGap - 0.016) / 0.21);
    const geoWidthRatio = clamp(mouthWidthNorm / 0.54, 0.62, 1.38);

    livePerf.lipOpen = lerp(livePerf.lipOpen, geoLipOpen, 0.85);
    livePerf.lipWidth = lerp(livePerf.lipWidth, geoWidthRatio, 0.78);
    liveOverlay.lipOpen = livePerf.lipOpen;

    // 2. Full 52 ARKit blendshapes (snappy 0.82 lerp for lips, smooth 0.6 for brows/cheeks)
    const cats = fr.faceBlendshapes?.[0]?.categories;
    if (cats) {
      for (const c of cats) {
        if (c.categoryName in livePerf.bs) {
          const alpha = FAST_LIP_KEYS.has(c.categoryName) ? 0.84 : 0.62;
          livePerf.bs[c.categoryName] = lerp(livePerf.bs[c.categoryName], c.score, alpha);
        }
      }
      // Fuse direct lip geometry + optional mic voice assist for low-res webcams
      const voiceBoost = st.voiceLipAssist && mic > 0.08 ? mic * 0.65 : 0;
      const lipsClosed = livePerf.bs.mouthClose > 0.5 && geoLipOpen < 0.07 && voiceBoost < 0.14;
      if (lipsClosed) {
        livePerf.bs.jawOpen = lerp(livePerf.bs.jawOpen, 0, 0.9);
      } else {
        const fusedOpen = Math.max(livePerf.bs.jawOpen, geoLipOpen * 0.95, voiceBoost);
        livePerf.bs.jawOpen = clamp01(fusedOpen);
        livePerf.lipOpen = Math.max(livePerf.lipOpen, voiceBoost * 0.85);
      }
      // Enhance pucker when real lips narrow visibly
      if (geoWidthRatio < 0.86) {
        const narrowBoost = clamp01((0.86 - geoWidthRatio) * 3.2);
        livePerf.bs.mouthPucker = Math.max(livePerf.bs.mouthPucker, narrowBoost);
      }
    } else {
      livePerf.bs.jawOpen = livePerf.lipOpen;
    }

    // 3. Exact 3D Head Pose from MediaPipe Facial Transformation Matrix (fixes inverted pitch!)
    let rawPitch: number;
    let rawYaw: number;
    let rawRoll: number;

    const mtx = fr.facialTransformationMatrixes?.[0]?.data;
    if (mtx && mtx.length === 16) {
      _faceMat.fromArray(mtx);
      _faceEuler.setFromRotationMatrix(_faceMat, "YXZ");
      // MediaPipe canonical face: +X = viewer right, +Y = up, +Z = toward camera
      // Nodding DOWN makes _faceEuler.x POSITIVE; in Three.js head.rotation.x POSITIVE tilts face DOWN!
      rawPitch = clamp(_faceEuler.x * 1.15, -0.62, 0.62);
      // Mirroring flips horizontal yaw and Z roll
      rawYaw = clamp(_faceEuler.y * mirror * 1.15, -0.85, 0.85);
      rawRoll = clamp(_faceEuler.z * mirror * 1.05, -0.58, 0.58);
    } else {
      const earMidX = (fl[234].x + fl[454].x) / 2;
      const earW = Math.abs(fl[454].x - fl[234].x) || 0.1;
      rawYaw = clamp(((fl[1].x - earMidX) / earW) * 2.1 * mirror, -0.85, 0.85);
      const eyeMidY = (fl[33].y + fl[263].y) / 2;
      const ratio = (fl[1].y - eyeMidY) / (fl[152].y - eyeMidY || 0.1);
      // Fixed sign: nodding DOWN increases ratio (> 0.43) -> POSITIVE pitch -> tilts head DOWN!
      rawPitch = clamp((ratio - 0.43) * 3.4, -0.62, 0.62);
      rawRoll = clamp(Math.atan2(fl[263].y - fl[33].y, (fl[263].x - fl[33].x) * aspect) * mirror, -0.58, 0.58);
    }

    livePerf.headYaw = lerp(livePerf.headYaw, rawYaw, 0.48);
    livePerf.headPitch = lerp(livePerf.headPitch, rawPitch, 0.48);
    livePerf.headRoll = lerp(livePerf.headRoll, rawRoll, 0.48);
    livePerf.headX = lerp(livePerf.headX, clamp((fl[1].x - 0.5) * 1.4 * mirror, -0.45, 0.45), 0.35);
    livePerf.headY = lerp(livePerf.headY, clamp((0.46 - fl[1].y) * 1.2, -0.35, 0.35), 0.35);
  } else {
    liveOverlay.face = null;
  }

  let bodyOk = false;
  const lm = pr?.landmarks?.[0];
  if (lm && lm[11] && lm[12]) {
    bodyOk = true;
    liveOverlay.pose = lm;

    const lSh = lm[11];
    const rSh = lm[12];
    const lEl = lm[13];
    const rEl = lm[14];
    const lWr = lm[15];
    const rWr = lm[16];
    const lHip = lm[23];
    const rHip = lm[24];
    const lKnee = lm[25];
    const rKnee = lm[26];
    const lAnk = lm[27];
    const rAnk = lm[28];

    const shDx = (rSh.x - lSh.x) * aspect;
    const shDy = rSh.y - lSh.y;
    const torsoRoll = clamp(Math.atan2(shDy, Math.abs(shDx) || 0.1) * mirror * 0.65, -0.35, 0.35);
    const torsoYaw = clamp(((lSh.z ?? 0) - (rSh.z ?? 0)) * 0.7 * mirror, -0.45, 0.45);
    livePerf.torsoRoll = lerp(livePerf.torsoRoll, torsoRoll, 0.38);
    livePerf.torsoYaw = lerp(livePerf.torsoYaw, torsoYaw, 0.38);

    const shWidth = Math.hypot(shDx, shDy) || 0.25;
    livePerf.shoulderLiftL = lerp(livePerf.shoulderLiftL, clamp((0.68 - lSh.y) * 0.7, -0.1, 0.45), 0.32);
    livePerf.shoulderLiftR = lerp(livePerf.shoulderLiftR, clamp((0.68 - rSh.y) * 0.7, -0.1, 0.45), 0.32);

    // Arms (swap L/R properly when webcam is mirrored so raising your right hand raises the screen-right hand!)
    const driveArm = (
      sh: LandmarkPt,
      el: LandmarkPt | undefined,
      wr: LandmarkPt | undefined,
      isScreenRight: boolean,
    ) => {
      if (el && (el.visibility ?? 1) > 0.3) {
        const dx = (el.x - sh.x) * aspect * mirror;
        const dy = -(el.y - sh.y);
        const lift = clamp(Math.atan2(dy, Math.abs(dx) + 0.08) + 0.85, -0.45, 2.2);
        const roll = isScreenRight
          ? clamp((dx / shWidth) * 0.85, -1.2, 0.25)
          : clamp((dx / shWidth) * 0.85, -0.25, 1.2);
        if (isScreenRight) {
          livePerf.rArmPitch = lerp(livePerf.rArmPitch, lift, 0.45);
          livePerf.rArmRoll = lerp(livePerf.rArmRoll, roll, 0.45);
        } else {
          livePerf.lArmPitch = lerp(livePerf.lArmPitch, lift, 0.45);
          livePerf.lArmRoll = lerp(livePerf.lArmRoll, roll, 0.45);
        }
      }
      if (wr && el && (wr.visibility ?? 1) > 0.28) {
        const bend = clamp((el.y - wr.y) * 3.0 + 0.65, 0.08, 2.0);
        const midX = (lSh.x + rSh.x) / 2;
        const midY = (lSh.y + rSh.y) / 2;
        const hx = clamp(((wr.x - midX) / shWidth) * 0.9 * mirror, -1.25, 1.25);
        const hy = clamp(((midY - wr.y) / shWidth) * 0.9, -1.0, 1.15);
        if (isScreenRight) {
          livePerf.rElbowBend = lerp(livePerf.rElbowBend, bend, 0.45);
          livePerf.rHandX = lerp(livePerf.rHandX, hx, 0.45);
          livePerf.rHandY = lerp(livePerf.rHandY, hy, 0.45);
        } else {
          livePerf.lElbowBend = lerp(livePerf.lElbowBend, bend, 0.45);
          livePerf.lHandX = lerp(livePerf.lHandX, hx, 0.45);
          livePerf.lHandY = lerp(livePerf.lHandY, hy, 0.45);
        }
      }
    };

    if (isMirrored) {
      driveArm(rSh, rEl, rWr, false);
      driveArm(lSh, lEl, lWr, true);
    } else {
      driveArm(lSh, lEl, lWr, false);
      driveArm(rSh, rEl, rWr, true);
    }

    // Full-body hip & leg tracking (when hips/knees are visible in frame!)
    if (lHip && rHip && (lHip.visibility ?? 0) > 0.35 && (rHip.visibility ?? 0) > 0.35) {
      const hipMidX = (lHip.x + rHip.x) / 2;
      const hipMidY = (lHip.y + rHip.y) / 2;
      if (hipBaseY < 0) hipBaseY = hipMidY;
      hipBaseY = lerp(hipBaseY, hipMidY, 0.015);

      livePerf.hipX = lerp(livePerf.hipX, clamp((hipMidX - 0.5) * 1.1 * mirror, -0.45, 0.45), 0.32);
      livePerf.hipY = lerp(livePerf.hipY, clamp((hipBaseY - hipMidY) * 1.4, -0.25, 0.35), 0.35);

      const solveLeg = (hip: LandmarkPt, knee?: LandmarkPt, ank?: LandmarkPt) => {
        if (!knee || (knee.visibility ?? 0) < 0.3) return { hipP: 0, kneeB: 0.06 };
        const thighDy = Math.max(0.02, knee.y - hip.y);
        const thighDz = (hip.z ?? 0) - (knee.z ?? 0);
        const hipP = clamp(Math.atan2(thighDz, thighDy) * 1.35, -0.8, 1.1);
        let kneeB = 0.08;
        if (ank && (ank.visibility ?? 0) > 0.28) {
          const shinDy = Math.max(0.02, ank.y - knee.y);
          const shinDz = (knee.z ?? 0) - (ank.z ?? 0);
          const shinAng = Math.atan2(shinDz, shinDy);
          kneeB = clamp(Math.max(0.05, hipP - shinAng + 0.12), 0.05, 1.45);
        }
        return { hipP, kneeB };
      };

      const leftLeg = solveLeg(lHip, lKnee, lAnk);
      const rightLeg = solveLeg(rHip, rKnee, rAnk);
      if (isMirrored) {
        livePerf.lHipPitch = lerp(livePerf.lHipPitch, rightLeg.hipP, 0.38);
        livePerf.lKneeBend = lerp(livePerf.lKneeBend, rightLeg.kneeB, 0.38);
        livePerf.rHipPitch = lerp(livePerf.rHipPitch, leftLeg.hipP, 0.38);
        livePerf.rKneeBend = lerp(livePerf.rKneeBend, leftLeg.kneeB, 0.38);
      } else {
        livePerf.lHipPitch = lerp(livePerf.lHipPitch, leftLeg.hipP, 0.38);
        livePerf.lKneeBend = lerp(livePerf.lKneeBend, leftLeg.kneeB, 0.38);
        livePerf.rHipPitch = lerp(livePerf.rHipPitch, rightLeg.hipP, 0.38);
        livePerf.rKneeBend = lerp(livePerf.rKneeBend, rightLeg.kneeB, 0.38);
      }
    }
  } else {
    liveOverlay.pose = null;
  }

  livePerf.faceDetected = faceOk;
  livePerf.bodyDetected = bodyOk;

  if (nowMs - lastUiTick > 350) {
    lastUiTick = nowMs;
    useMocapLab.setState({
      faceOk,
      bodyOk,
      status: faceOk
        ? bodyOk
          ? "Tracking live: Face + Lips + Body"
          : "Tracking live: Face + Lips (step back for arms/full body)"
        : "Move into camera view to track face & body",
    });
  }
}

function loop(nowMs: number) {
  if (!running) return;
  processLiveFrame(nowMs);
  rafId = requestAnimationFrame(loop);
}

export function startPerformanceLoop() {
  if (running) return;
  running = true;
  rafId = requestAnimationFrame(loop);
}

export function stopPerformanceLoop() {
  running = false;
  cancelAnimationFrame(rafId);
  stopLiveInput(false);
}

function releaseMediaStream(stream: MediaStream | null | undefined) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.enabled = false;
      track.stop();
    } catch {
      // Ignore already stopped tracks
    }
  }
  activeStreams.delete(stream);
}

export async function startWebcamMocap(el: HTMLVideoElement, withMic = true) {
  stopLiveInput(false, el);
  const myToken = ++sessionToken;

  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error("Camera API is unavailable in this browser context. Try opening in HTTPS or use Upload Acting Video.");
    }

    useMocapLab.setState({
      cameraStarting: true,
      error: null,
      status: "Requesting camera access…",
    });

    // Prefer crisp 720p@30fps when webcam supports it; gracefully fall back to standard camera
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280, min: 320 },
          height: { ideal: 720, min: 240 },
          frameRate: { ideal: 30 },
          facingMode: "user",
        },
        audio: withMic,
      });
    } catch (firstErr) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user" },
          audio: withMic,
        });
      } catch {
        if (withMic) {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
          } catch {
            throw firstErr;
          }
        } else {
          throw firstErr;
        }
      }
    }

    // If user clicked Stop Camera while browser prompt was open, shut off hardware immediately!
    if (myToken !== sessionToken) {
      releaseMediaStream(stream);
      return;
    }

    activeStreams.add(stream);
    mediaStream = stream;
    if (stream.getAudioTracks().length > 0) setupMicAnalyser(stream);

    videoEl = el;
    el.srcObject = stream;
    el.muted = true;
    el.playsInline = true;

    // Immediately switch UI to webcam mode so "Stop Camera" works even while AI trackers download
    useMocapLab.setState({
      source: "webcam",
      cameraStarting: false,
      error: null,
      videoName: "",
      status: "Camera ON — loading AI face & body trackers…",
    });

    await el.play();
    if (myToken !== sessionToken) {
      stopLiveInput(true, el);
      return;
    }

    await ensureTrackers();
    if (myToken !== sessionToken) {
      stopLiveInput(true, el);
      return;
    }

    lastVideoTime = -1;
    hipBaseY = -1;
    useMocapLab.setState({
      source: "webcam",
      cameraStarting: false,
      error: null,
      videoName: "",
      status: "Camera live — act normally and watch all styles copy you",
    });
    startPerformanceLoop();
  } catch (err) {
    if (myToken !== sessionToken) return;
    stopLiveInput(false, el);
    const name = err instanceof DOMException ? err.name : "";
    let msg = err instanceof Error ? err.message : "Camera access denied";
    if (name === "NotAllowedError" || name === "PermissionDeniedError" || /permission denied/i.test(msg)) {
      msg = "Camera blocked by browser/frame. Click the camera icon in your address bar to Allow (or open in a new tab), or use Upload Acting Video.";
    } else if (name === "NotFoundError") {
      msg = "No webcam detected. Connect a camera or use Upload Acting Video.";
    }
    useMocapLab.setState({ source: "demo", cameraStarting: false, error: msg, status: "Demo acting active" });
  }
}

export async function startVideoFileMocap(el: HTMLVideoElement, file: File) {
  stopLiveInput(false, el);
  const myToken = ++sessionToken;
  try {
    await ensureTrackers();
    if (myToken !== sessionToken) return;
    videoObjectUrl = URL.createObjectURL(file);
    videoEl = el;
    el.srcObject = null;
    el.src = videoObjectUrl;
    el.loop = true;
    el.muted = false;
    el.playsInline = true;
    await el.play();
    if (myToken !== sessionToken) {
      stopLiveInput(true, el);
      return;
    }
    lastVideoTime = -1;
    hipBaseY = -1;
    useMocapLab.setState({
      source: "video",
      cameraStarting: false,
      error: null,
      videoName: file.name,
      status: `Mirroring acting video: ${file.name}`,
    });
    startPerformanceLoop();
  } catch (err) {
    if (myToken !== sessionToken) return;
    const msg = err instanceof Error ? err.message : "Could not play video file";
    useMocapLab.setState({ source: "demo", cameraStarting: false, error: msg, status: "Switched back to Demo acting" });
  }
}

export function stopLiveInput(switchToDemo = true, explicitVideoEl?: HTMLVideoElement | null) {
  // Invalidate any in-flight getUserMedia or tracker load promises immediately
  sessionToken++;

  // Stop every MediaStream ever opened in this session so webcam LED turns off reliably
  releaseMediaStream(mediaStream);
  mediaStream = null;
  for (const s of Array.from(activeStreams)) {
    releaseMediaStream(s);
  }
  activeStreams.clear();

  teardownAudio();

  const els = new Set<HTMLVideoElement>();
  if (videoEl) els.add(videoEl);
  if (explicitVideoEl) els.add(explicitVideoEl);

  for (const v of els) {
    const srcStream = v.srcObject;
    if (srcStream instanceof MediaStream) {
      releaseMediaStream(srcStream);
    }
    try {
      v.pause();
      v.srcObject = null;
      if (v.src) v.removeAttribute("src");
      v.load();
    } catch {
      // Safe cleanup
    }
  }

  if (videoObjectUrl) {
    URL.revokeObjectURL(videoObjectUrl);
    videoObjectUrl = null;
  }
  videoEl = null;
  lastVideoTime = -1;
  hipBaseY = -1;
  liveOverlay.face = null;
  liveOverlay.pose = null;
  if (switchToDemo) {
    useMocapLab.setState({
      source: "demo",
      cameraStarting: false,
      loadingModels: false,
      videoName: "",
      faceOk: true,
      bodyOk: true,
      status: "Camera turned off — Demo acting active",
    });
  }
}
