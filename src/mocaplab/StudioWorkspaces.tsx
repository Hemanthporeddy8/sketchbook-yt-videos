import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Camera,
  CameraOff,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  Clapperboard,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Mic,
  Palette,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Save,
  ScanFace,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Video,
} from "lucide-react";
import {
  getActiveMediaStream,
  liveOverlay,
  startPerformanceLoop,
  startVideoFileMocap,
  startWebcamMocap,
  stopLiveInput,
  useMocapLab,
  type DemoMood,
} from "./livePerformance";
import { VideoEditorWorkspace } from "./VideoEditorWorkspace";
import { DirectorTimelineDock } from "./DirectorTimelineDock";
import { Mocap3DStage, type Director3DActorSpec, type DirectorCameraId } from "./Mocap3DStage";
import { Style2DPuppet, type Director2DActorSpec } from "./Style2DPuppet";
import type { ActorForm, FolkArchetype2D } from "./sculptedRig";
import type { ActionPreset, CastKind, PropKind, StageSetId } from "./stageExtras";
import {
  liveStageMove,
  useStudioDirector,
  type CustomCharacter,
  type PuppetFxKind,
} from "./studioDirectorStore";
import { useStore } from "../store";
import { cn } from "../utils/cn";
import { LeftPanel } from "../ui/LeftPanel";
import { RightPanel } from "../ui/RightPanel";
import { SceneView } from "../three/SceneView";
import { Timeline } from "../ui/Timeline";

/* -------------------------------------------------------------------------- */
/* Shared Constants & FaceMesh Overlay Indices                                */
/* -------------------------------------------------------------------------- */

const FACE_OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109, 10];
const LEFT_EYE = [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246, 33];
const RIGHT_EYE = [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398, 362];
const LEFT_BROW = [70, 63, 105, 66, 107];
const RIGHT_BROW = [336, 296, 334, 293, 300];
const OUTER_LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146, 61];
const INNER_LIPS = [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95, 78];
const POSE_EDGES: Array<[number, number]> = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16],
  [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
];

const ACTION_LIST: { id: ActionPreset; label: string }[] = [
  { id: "live", label: "Live Body" },
  { id: "explain", label: "Explain" },
  { id: "talk", label: "Talk" },
  { id: "point", label: "Point" },
  { id: "wave", label: "Wave" },
  { id: "namaste", label: "Namaste" },
  { id: "salute", label: "Salute" },
  { id: "think", label: "Think" },
  { id: "clap", label: "Clap" },
  { id: "thumbsup", label: "Thumbs Up" },
  { id: "laugh", label: "Laugh" },
  { id: "shock", label: "Shocked" },
  { id: "angry", label: "Angry" },
  { id: "sad", label: "Sad" },
  { id: "walk", label: "Walk" },
  { id: "run", label: "Run" },
  { id: "dance", label: "Dance" },
  { id: "bhangra", label: "Bhangra" },
  { id: "march", label: "March" },
  { id: "jump", label: "Jump" },
  { id: "kick", label: "Kick" },
  { id: "punch", label: "Punch" },
  { id: "hero", label: "Hero Pose" },
  { id: "sit", label: "Sit" },
];

const DIRECTOR_CAMS: { id: DirectorCameraId; label: string }[] = [
  { id: "face", label: "Face Close" },
  { id: "closeup", label: "Chest Close" },
  { id: "ots", label: "Over-Shoulder" },
  { id: "wide", label: "Wide Cast" },
  { id: "hero", label: "Low Hero" },
  { id: "drone", label: "High Drone" },
  { id: "side", label: "Side Cut" },
  { id: "orbit360", label: "360° Orbit" },
];

const PUPPET_FX_LIST: { id: PuppetFxKind; label: string }[] = [
  { id: "none", label: "Live" },
  { id: "smirk", label: "Smirk" },
  { id: "shock", label: "Shock" },
  { id: "rage", label: "Rage" },
  { id: "blush", label: "Blush" },
];

const STAGE_SET_LIST: { id: StageSetId; label: string; desc: string }[] = [
  { id: "palace", label: "Palace Chamber (KTB)", desc: "Ochre lotus dado wall & palace alcove" },
  { id: "coconut", label: "Coconut Palms (KTB)", desc: "Blue sky, clouds & segmented palms" },
  { id: "farm", label: "Village Paddy", desc: "Rice field, canal, palms & mud hut" },
  { id: "temple", label: "Mythic Temple", desc: "Stone pillars, braziers & embers" },
  { id: "park", label: "Park & Trees", desc: "Daylight sky, grass & trees" },
  { id: "street", label: "Street Alley", desc: "Urban wall, lamp & crate" },
  { id: "podcast", label: "Podcast Desk", desc: "Desk, boom mic & mug" },
  { id: "studio", label: "Clean Studio", desc: "Soft cyclorama & rim light" },
];

const PROP_ITEMS: { kind: PropKind; label: string }[] = [
  { kind: "carpet", label: "Golden Mat" },
  { kind: "basket", label: "Rice Basket" },
  { kind: "cutlery", label: "Fork & Knife" },
  { kind: "coconut", label: "Coconut Palm" },
  { kind: "hut", label: "Mud Hut" },
  { kind: "pot", label: "Clay Pot" },
  { kind: "tree", label: "Tree" },
  { kind: "sofa", label: "Sofa" },
  { kind: "desk", label: "Desk & Laptop" },
  { kind: "lamp", label: "Street Lamp" },
  { kind: "crate", label: "Wood Crate" },
  { kind: "brazier", label: "Fire Brazier" },
  { kind: "phone", label: "Giant Phone" },
  { kind: "rock", label: "Boulder" },
];

const FOLK_ARCHETYPES: Array<{ id: FolkArchetype2D; label: string }> = [
  { id: "standard", label: "Standard 2D" },
  { id: "rakshas", label: "Rakshas (KTB)" },
  { id: "king", label: "Raja King (KTB)" },
  { id: "rani", label: "Rani Queen (KTB)" },
  { id: "villager", label: "Villager (KTB)" },
];

const ANIMAL_ITEMS: { kind: CastKind; label: string }[] = [
  { kind: "dog", label: "Dog" },
  { kind: "cat", label: "Cat" },
  { kind: "horse", label: "Horse" },
  { kind: "bird", label: "Flying Bird" },
];

const DEMO_MOODS: { id: DemoMood; label: string }[] = [
  { id: "comedy", label: "Comedy" },
  { id: "mythic", label: "Mythic" },
  { id: "shock", label: "Shock" },
  { id: "storytime", label: "Story" },
];

const SKIN_SWATCHES: Array<[string, string]> = [
  ["#f6d0b1", "#dfae8b"],
  ["#eab996", "#d49c78"],
  ["#e3ab82", "#cf8f66"],
  ["#c6865c", "#a86942"],
  ["#9d623e", "#7d4a2b"],
  ["#6f4128", "#542f1b"],
];

const HAIR_SWATCHES = ["#141622", "#3c2419", "#6b3e26", "#b45309", "#d97706", "#e2e8f0", "#7c3aed", "#dc2626"];
const OUTFIT_SWATCHES = ["#e05a3a", "#1f4e5f", "#8a1c24", "#24283b", "#2563eb", "#15803d", "#7c3aed", "#d97706"];
const ACCENT_SWATCHES = ["#f5c26b", "#f4a261", "#c93b2b", "#38bdf8", "#34d399", "#fb7185", "#e2e8f0", "#fbbf24"];
const EYE_SWATCHES = ["#2d7dd2", "#10b981", "#f59e0b", "#6b4226", "#ef4444", "#8b5cf6"];

function useResolvedDirectorCast(): Array<Director3DActorSpec & Director2DActorSpec> {
  const castLibrary = useStudioDirector((s) => s.castLibrary);
  const stageActors = useStudioDirector((s) => s.stageActors);

  return useMemo(() => {
    const byId = new Map(castLibrary.map((c) => [c.id, c]));
    return stageActors.map((slot) => {
      const char = byId.get(slot.characterId) ?? castLibrary[0];
      return {
        slotId: slot.slotId,
        name: char?.name ?? "Actor",
        palette: char?.palette ?? castLibrary[0].palette,
        x: slot.x,
        z: slot.z,
        facing: slot.facing,
        action: slot.action,
      };
    });
  }, [castLibrary, stageActors]);
}

/* -------------------------------------------------------------------------- */
/* TAB 1 & TAB 2: Pro Live Mocap Stage (3D Film Lot & 2D Live Puppet)         */
/* -------------------------------------------------------------------------- */

const ACTOR_FORMS: Array<{ id: ActorForm; label: string; group: "Human" | "Non-Human"; defaultColor: string; defaultAccent: string }> = [
  { id: "human", label: "Human", group: "Human", defaultColor: "#e05a3a", defaultAccent: "#f5c26b" },
  { id: "blob", label: "Clay Blob", group: "Non-Human", defaultColor: "#38bdf8", defaultAccent: "#fde047" },
  { id: "coffee", label: "Coffee Cup", group: "Non-Human", defaultColor: "#d97706", defaultAccent: "#f59e0b" },
  { id: "apple", label: "Talking Apple", group: "Non-Human", defaultColor: "#dc2626", defaultAccent: "#22c55e" },
  { id: "phone", label: "Smartphone", group: "Non-Human", defaultColor: "#1e293b", defaultAccent: "#38bdf8" },
  { id: "planet", label: "Earth Planet", group: "Non-Human", defaultColor: "#2563eb", defaultAccent: "#facc15" },
  { id: "robot", label: "Retro Bot", group: "Non-Human", defaultColor: "#6366f1", defaultAccent: "#34d399" },
  { id: "cat", label: "Talking Cat", group: "Non-Human", defaultColor: "#fb923c", defaultAccent: "#fed7aa" },
  { id: "frog", label: "Talking Frog", group: "Non-Human", defaultColor: "#22c55e", defaultAccent: "#fef08a" },
  { id: "duck", label: "Talking Duck", group: "Non-Human", defaultColor: "#facc15", defaultAccent: "#fb923c" },
  { id: "custom_png", label: "Upload PNG", group: "Non-Human", defaultColor: "#38bdf8", defaultAccent: "#f472b6" },
];

export function DirectorStageWorkspace({ stageKind }: { stageKind: "3d" | "2d" }) {
  const [subView, setSubView] = useState<"stage" | "characters" | "sets" | "editor">("stage");
  const [camResetToken, setCamResetToken] = useState(0);

  const source = useMocapLab((s) => s.source);
  const cameraStarting = useMocapLab((s) => s.cameraStarting);
  const demoMood = useMocapLab((s) => s.demoMood);
  const exaggeration = useMocapLab((s) => s.exaggeration);
  const lowLightBoost = useMocapLab((s) => s.lowLightBoost);
  const voiceLipAssist = useMocapLab((s) => s.voiceLipAssist);
  const loadingModels = useMocapLab((s) => s.loadingModels);
  const error = useMocapLab((s) => s.error);
  const status = useMocapLab((s) => s.status);
  const mirrorCamera = useMocapLab((s) => s.mirrorCamera);
  const setDemoMood = useMocapLab((s) => s.setDemoMood);
  const setExaggeration = useMocapLab((s) => s.setExaggeration);
  const setLowLightBoost = useMocapLab((s) => s.setLowLightBoost);
  const setVoiceLipAssist = useMocapLab((s) => s.setVoiceLipAssist);
  const setMirrorCamera = useMocapLab((s) => s.setMirrorCamera);

  const activeActorSlotId = useStudioDirector((s) => s.activeActorSlotId);
  const stageSet = useStudioDirector((s) => s.stageSet);
  const customBgUrl = useStudioDirector((s) => s.customBgUrl);
  const customBgKind = useStudioDirector((s) => s.customBgKind);
  const customBgName = useStudioDirector((s) => s.customBgName);
  const greenScreen = useStudioDirector((s) => s.greenScreen);
  const greenScreenMode = useStudioDirector((s) => s.greenScreenMode);
  const screenMediaUrl = useStudioDirector((s) => s.screenMediaUrl);
  const screenMediaKind = useStudioDirector((s) => s.screenMediaKind);
  const screenMediaName = useStudioDirector((s) => s.screenMediaName);
  const stageProps = useStudioDirector((s) => s.stageProps);
  const stageAnimals = useStudioDirector((s) => s.stageAnimals);
  const directorLook = useStudioDirector((s) => s.directorLook);
  const artStyle2D = useStudioDirector((s) => s.artStyle2D);
  const steppedFps = useStudioDirector((s) => s.steppedFps);
  const directorCam = useStudioDirector((s) => s.directorCam);
  const bodyFraming = useStudioDirector((s) => s.bodyFraming);
  const frameRatio = useStudioDirector((s) => s.frameRatio);
  const puppetFx = useStudioDirector((s) => s.puppetFx);
  const takes = useStudioDirector((s) => s.takes);

  const setActiveActorSlot = useStudioDirector((s) => s.setActiveActorSlot);
  const setActiveActorAction = useStudioDirector((s) => s.setActiveActorAction);
  const resetActorPositions = useStudioDirector((s) => s.resetActorPositions);
  const castLibrary = useStudioDirector((s) => s.castLibrary);
  const savedPresets = useStudioDirector((s) => s.savedPresets);
  const addActorToStage = useStudioDirector((s) => s.addActorToStage);
  const setStageSet = useStudioDirector((s) => s.setStageSet);
  const addProp = useStudioDirector((s) => s.addProp);
  const updatePropSlot = useStudioDirector((s) => s.updatePropSlot);
  const removeProp = useStudioDirector((s) => s.removeProp);
  const clearProps = useStudioDirector((s) => s.clearProps);
  const addAnimal = useStudioDirector((s) => s.addAnimal);
  const removeAnimal = useStudioDirector((s) => s.removeAnimal);
  const clearAnimals = useStudioDirector((s) => s.clearAnimals);
  const applyScenePreset = useStudioDirector((s) => s.applyScenePreset);
  const setGreenScreenMode = useStudioDirector((s) => s.setGreenScreenMode);
  const setScreenMedia = useStudioDirector((s) => s.setScreenMedia);
  const setCustomBg = useStudioDirector((s) => s.setCustomBg);
  const setDirectorLook = useStudioDirector((s) => s.setDirectorLook);
  const setArtStyle2D = useStudioDirector((s) => s.setArtStyle2D);
  const setSteppedFps = useStudioDirector((s) => s.setSteppedFps);
  const setDirectorCam = useStudioDirector((s) => s.setDirectorCam);
  const setBodyFraming = useStudioDirector((s) => s.setBodyFraming);
  const setFrameRatio = useStudioDirector((s) => s.setFrameRatio);
  const setPuppetFx = useStudioDirector((s) => s.setPuppetFx);
  const addTake = useStudioDirector((s) => s.addTake);

  const directorCast = useResolvedDirectorCast();
  const activeActor = directorCast.find((a) => a.slotId === activeActorSlotId) ?? directorCast[0];

  const [dockOpen, setDockOpen] = useState(true);
  const [timelineOpen, setTimelineOpen] = useState(true);
  const [sceneDrawerOpen, setSceneDrawerOpen] = useState(false);
  const [castQuickOpen, setCastQuickOpen] = useState(false);
  const [showCameraPip, setShowCameraPip] = useState(true);
  const [largePip, setLargePip] = useState(false);
  const [showTrackingMesh, setShowTrackingMesh] = useState(true);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recording, setRecording] = useState(false);
  const [recSec, setRecSec] = useState(0);
  const [recNotice, setRecNotice] = useState<string | null>(null);
  const [calloutText, setCalloutText] = useState("");

  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const bgMediaInputRef = useRef<HTMLInputElement | null>(null);
  const screenMediaInputRef = useRef<HTMLInputElement | null>(null);
  const activeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recStartRef = useRef<number>(0);

  // Keep performance loop running whenever on stage
  useEffect(() => {
    startPerformanceLoop();
    return () => {
      liveStageMove.moveX = 0;
      liveStageMove.moveZ = 0;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
    };
  }, []);

  // Live WASD / Arrow Keys character walking + 1-4 actor switching + H dock toggle
  useEffect(() => {
    const keys = new Set<string>();
    const syncMove = () => {
      liveStageMove.moveX = (keys.has("d") || keys.has("arrowright") ? 1 : 0) - (keys.has("a") || keys.has("arrowleft") ? 1 : 0);
      liveStageMove.moveZ = (keys.has("s") || keys.has("arrowdown") ? 1 : 0) - (keys.has("w") || keys.has("arrowup") ? 1 : 0);
    };
    const onDown = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      const k = e.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(k)) {
        keys.add(k);
        syncMove();
        return;
      }
      if (k === "h") setDockOpen((o) => !o);
      if (["1", "2", "3", "4"].includes(k)) {
        const idx = Number(k) - 1;
        const st = useStudioDirector.getState();
        if (st.stageActors[idx]) st.setActiveActorSlot(st.stageActors[idx].slotId);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (keys.delete(k)) syncMove();
    };
    const onBlur = () => {
      keys.clear();
      syncMove();
    };
    window.addEventListener("keydown", onDown);
    window.addEventListener("keyup", onUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onDown);
      window.removeEventListener("keyup", onUp);
      window.removeEventListener("blur", onBlur);
      liveStageMove.moveX = 0;
      liveStageMove.moveZ = 0;
    };
  }, []);

  // Re-attach existing MediaStream if user switches between 3D Film Lot and 2D Live Puppet while camera is ON!
  useEffect(() => {
    const vid = hiddenVideoRef.current;
    const stream = getActiveMediaStream();
    if (source === "webcam" && vid && stream && vid.srcObject !== stream) {
      vid.srcObject = stream;
      vid.muted = true;
      vid.play().catch(() => undefined);
    }
  }, [source, stageKind]);

  // Recording elapsed timer
  useEffect(() => {
    if (!recording) return;
    const id = window.setInterval(() => {
      setRecSec(Math.max(0, Math.floor((Date.now() - recStartRef.current) / 1000)));
    }, 250);
    return () => window.clearInterval(id);
  }, [recording]);

  // Live Face + Lip + Skeleton mesh drawn over Camera PiP
  useEffect(() => {
    if (source === "demo" || !showCameraPip || !showTrackingMesh) {
      const c = overlayCanvasRef.current;
      c?.getContext("2d")?.clearRect(0, 0, c.width, c.height);
      return;
    }
    let raf = 0;
    const drawOverlay = () => {
      const canvas = overlayCanvasRef.current;
      const vid = hiddenVideoRef.current;
      if (canvas && vid) {
        const w = canvas.clientWidth || 192;
        const h = canvas.clientHeight || 128;
        if (canvas.width !== w || canvas.height !== h) {
          canvas.width = w;
          canvas.height = h;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.clearRect(0, 0, w, h);
          const vw = vid.videoWidth || 640;
          const vh = vid.videoHeight || 480;
          const sc = Math.max(w / vw, h / vh);
          const ox = (w - vw * sc) * 0.5;
          const oy = (h - vh * sc) * 0.5;
          const px = (nx: number) => (liveOverlay.mirror ? w - (ox + nx * vw * sc) : ox + nx * vw * sc);
          const py = (ny: number) => oy + ny * vh * sc;

          const trace = (pts: { x: number; y: number }[], idxs: number[], color: string, lw: number) => {
            ctx.strokeStyle = color;
            ctx.lineWidth = lw;
            ctx.beginPath();
            for (let i = 0; i < idxs.length; i++) {
              const p = pts[idxs[i]];
              if (!p) continue;
              if (i === 0) ctx.moveTo(px(p.x), py(p.y));
              else ctx.lineTo(px(p.x), py(p.y));
            }
            ctx.stroke();
          };

          const pose = liveOverlay.pose;
          if (pose) {
            ctx.strokeStyle = "rgba(56, 189, 248, 0.85)";
            ctx.lineWidth = 2;
            for (const [a, b] of POSE_EDGES) {
              const pa = pose[a];
              const pb = pose[b];
              if (!pa || !pb || (pa.visibility ?? 1) < 0.3 || (pb.visibility ?? 1) < 0.3) continue;
              ctx.beginPath();
              ctx.moveTo(px(pa.x), py(pa.y));
              ctx.lineTo(px(pb.x), py(pb.y));
              ctx.stroke();
            }
          }
          const face = liveOverlay.face;
          if (face) {
            trace(face, FACE_OVAL, "rgba(148, 163, 184, 0.55)", 1.2);
            trace(face, LEFT_EYE, "#38bdf8", 1.5);
            trace(face, RIGHT_EYE, "#38bdf8", 1.5);
            trace(face, LEFT_BROW, "#fbbf24", 1.8);
            trace(face, RIGHT_BROW, "#fbbf24", 1.8);
            trace(face, OUTER_LIPS, liveOverlay.lipOpen > 0.08 ? "#fb7185" : "#fbbf24", 1.8);
            trace(face, INNER_LIPS, "#ffffff", 1.2);
          }
        }
      }
      raf = requestAnimationFrame(drawOverlay);
    };
    raf = requestAnimationFrame(drawOverlay);
    return () => cancelAnimationFrame(raf);
  }, [source, showCameraPip, showTrackingMesh, largePip]);

  const handleCanvasReady = useCallback((canvas: HTMLCanvasElement | null) => {
    activeCanvasRef.current = canvas;
  }, []);

  const handleStartWebcam = () => {
    if (!hiddenVideoRef.current) return;
    startWebcamMocap(hiddenVideoRef.current, true);
  };

  const handleStopCamera = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
      setRecording(false);
    }
    stopLiveInput(true, hiddenVideoRef.current);
  };

  const beginActualRecording = useCallback(() => {
    const canvas = activeCanvasRef.current;
    if (!canvas) {
      setRecNotice("Stage canvas not ready yet.");
      return;
    }
    try {
      const canvasStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
      const activeStream = getActiveMediaStream();
      if (activeStream) {
        const audioTracks = activeStream.getAudioTracks();
        if (audioTracks.length > 0) tracks.push(audioTracks[0]);
      }
      const mixed = new MediaStream(tracks);
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
          ? "video/webm;codecs=vp8,opus"
          : "video/webm";

      const mr = new MediaRecorder(mixed, { mimeType: mime, videoBitsPerSecond: 6_500_000 });
      chunksRef.current = [];
      recStartRef.current = Date.now();
      setRecSec(0);
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const dur = Math.max(1, Math.round((Date.now() - recStartRef.current) / 1000));
        const blob = new Blob(chunksRef.current, { type: mime });
        const url = URL.createObjectURL(blob);
        const label = stageKind === "3d" ? (directorLook === "toon" ? "3D Toon Ink" : "3D Film Lot") : "2D Live Puppet";
        addTake({
          title: `${label} Take #${useStudioDirector.getState().takes.length + 1}`,
          url,
          styleLabel: label,
          ratio: frameRatio,
          durationSec: dur,
        });
        // Also trigger instant download
        const a = document.createElement("a");
        a.href = url;
        a.download = `pixelstage-${stageKind}-${frameRatio.replace(":", "x")}.webm`;
        a.click();
        setRecNotice(`Saved ${dur}s take — open Video Editor to edit & combine!`);
        setTimeout(() => setRecNotice(null), 4500);
      };
      mr.start(150);
      recorderRef.current = mr;
      setRecording(true);
      setRecNotice(null);
    } catch {
      setRecNotice("Browser recording unavailable.");
    }
  }, [addTake, directorLook, frameRatio, stageKind]);

  const handleRecordToggle = () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }
    if (countdown !== null) {
      setCountdown(null);
      return;
    }
    setCountdown(3);
  };

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      setCountdown(null);
      beginActualRecording();
      return;
    }
    const id = window.setTimeout(() => setCountdown((c) => (c !== null ? c - 1 : null)), 850);
    return () => window.clearTimeout(id);
  }, [countdown, beginActualRecording]);

  const holdMove = (dx: number, dz: number) => ({
    onPointerDown: () => {
      liveStageMove.moveX = dx;
      liveStageMove.moveZ = dz;
    },
    onPointerUp: () => {
      liveStageMove.moveX = 0;
      liveStageMove.moveZ = 0;
    },
    onPointerLeave: () => {
      liveStageMove.moveX = 0;
      liveStageMove.moveZ = 0;
    },
  });

  const cameraOnOrStarting = source === "webcam" || cameraStarting;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#080a0f] text-slate-100">
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f && hiddenVideoRef.current) startVideoFileMocap(hiddenVideoRef.current, f);
          e.target.value = "";
        }}
      />
      <input
        ref={bgMediaInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            const isVid = f.type.startsWith("video/");
            setCustomBg(URL.createObjectURL(f), f.name, isVid ? "video" : "image");
          }
          e.target.value = "";
        }}
      />
      <input
        ref={screenMediaInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            const isVid = f.type.startsWith("video/");
            setScreenMedia(URL.createObjectURL(f), f.name, isVid ? "video" : "image");
          }
          e.target.value = "";
        }}
      />

      {/* Top Production Bar (clean wrap on narrower laptops, zero button overlap) */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#0d1017] px-3 py-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-white/10 bg-black/45 p-0.5">
            <button
              type="button"
              onClick={() => setSubView("stage")}
              className={cn(
                "whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition",
                subView === "stage" ? "bg-amber-500 text-slate-950 font-bold" : "text-slate-300 hover:text-white",
              )}
            >
              {stageKind === "3d" ? "Live 3D Stage" : "Live 2D Stage"}
            </button>
            <button
              type="button"
              onClick={() => setSubView("characters")}
              className={cn(
                "flex whitespace-nowrap items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition",
                subView === "characters" ? "bg-amber-500 text-slate-950 font-bold" : "text-slate-300 hover:text-white",
              )}
            >
              <Users className="h-3 w-3" /> Cast
            </button>
            <button
              type="button"
              onClick={() => setSubView("sets")}
              className={cn(
                "flex whitespace-nowrap items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition",
                subView === "sets" ? "bg-amber-500 text-slate-950 font-bold" : "text-slate-300 hover:text-white",
              )}
            >
              <Layers className="h-3 w-3" /> Sets & Props
            </button>
            <button
              type="button"
              onClick={() => setSubView("editor")}
              className={cn(
                "flex whitespace-nowrap items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition",
                subView === "editor" ? "bg-emerald-400 text-slate-950 font-bold" : "text-emerald-300 hover:text-white",
              )}
            >
              <Film className="h-3 w-3" /> Video Editor {takes.length > 0 ? `(${takes.length})` : ""}
            </button>
          </div>
          <span className={cn("hidden truncate text-xs 2xl:inline", error ? "text-amber-300" : "text-slate-400")} title={error || status}>
            {error || status}
          </span>
        </div>

        {subView !== "editor" && (
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {cameraOnOrStarting ? (
            <button
              type="button"
              onClick={handleStopCamera}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-400/50 bg-red-600/25 px-2.5 py-1.5 text-xs font-semibold text-red-100 transition hover:bg-red-600/40"
            >
              <CameraOff className="h-3.5 w-3.5" /> Stop Camera
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartWebcam}
              disabled={loadingModels}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5" /> {loadingModels ? "Loading…" : "Act on Camera"}
            </button>
          )}

          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            disabled={loadingModels}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10"
            title="Film on your phone for HD quality and upload here"
          >
            <Video className="h-3.5 w-3.5" /> Mocap Video
          </button>

          {/* Two Green Screen Modes (Full Green | Green Board | Off) + Direct Upload to Green Screen */}
          <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-emerald-500/35 bg-emerald-500/[0.08] p-0.5">
            {(
              [
                { id: "off" as const, label: "Room Set" },
                { id: "full" as const, label: "Full Green" },
                { id: "board" as const, label: "Green Board" },
              ]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setGreenScreenMode(opt.id)}
                className={cn(
                  "whitespace-nowrap rounded px-2 py-1 text-[11px] font-semibold transition cursor-pointer",
                  greenScreenMode === opt.id
                    ? opt.id === "off"
                      ? "bg-white/15 text-white"
                      : "bg-emerald-500 text-slate-950 font-bold"
                    : "text-emerald-200/80 hover:text-white",
                )}
                title={
                  opt.id === "full"
                    ? "Full-frame green chroma backdrop behind characters"
                    : opt.id === "board"
                      ? "Physical 3D Green Screen Board stand behind cast"
                      : "Normal 3D room set"
                }
              >
                {opt.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => screenMediaInputRef.current?.click()}
              className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded bg-sky-400 px-2 py-1 text-[11px] font-bold text-slate-950 hover:bg-sky-300 cursor-pointer ml-0.5"
              title="Upload image or explainer video directly onto the Green Screen / Board"
            >
              <Upload className="h-3 w-3" /> {screenMediaUrl ? "Replace Screen" : "Upload to Screen"}
            </button>

            {screenMediaUrl && (
              <button
                type="button"
                onClick={() => setScreenMedia(null)}
                className="rounded px-1.5 py-1 text-[10px] font-semibold text-rose-300 hover:bg-black/30 cursor-pointer"
                title={`Reset screen media (${screenMediaName}) back to pure Green`}
              >
                Reset
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => bgMediaInputRef.current?.click()}
            className={cn(
              "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-1.5 text-[11px] font-medium transition cursor-pointer",
              customBgUrl && greenScreenMode !== "full"
                ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                : "border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10",
            )}
            title="Set custom room backdrop photo or video"
          >
            <ImageIcon className="h-3.5 w-3.5" /> Room BG
          </button>

          {customBgUrl && (
            <button
              type="button"
              onClick={() => setCustomBg(null)}
              className="rounded-md border border-white/15 bg-black/40 px-2 py-1 text-[10px] text-rose-300 hover:text-rose-200 cursor-pointer"
              title={`Remove ${customBgName}`}
            >
              Clear
            </button>
          )}

          <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-black/40 p-0.5">
            <button
              type="button"
              onClick={() => setFrameRatio("9:16")}
              className={cn(
                "flex whitespace-nowrap items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition",
                frameRatio === "9:16" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
              )}
            >
              <Smartphone className="h-3 w-3" /> 9:16
            </button>
            <button
              type="button"
              onClick={() => setFrameRatio("16:9")}
              className={cn(
                "flex whitespace-nowrap items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition",
                frameRatio === "16:9" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
              )}
            >
              <Film className="h-3 w-3" /> 16:9
            </button>
          </div>

          <button
            type="button"
            onClick={handleRecordToggle}
            className={cn(
              "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition",
              recording
                ? "bg-red-600 text-white hover:bg-red-500"
                : countdown !== null
                  ? "bg-amber-500 text-slate-950"
                  : "bg-white text-slate-950 hover:bg-slate-200",
            )}
          >
            {recording ? (
              <>
                <Circle className="h-3 w-3 fill-white" /> Stop ({recSec}s)
              </>
            ) : countdown !== null ? (
              <>Cancel ({countdown})</>
            ) : (
              <>
                <Circle className="h-3 w-3 fill-red-600 text-red-600" /> Record Take
              </>
            )}
          </button>
        </div>
        )}
      </div>

      {subView === "editor" ? (
        <VideoEditorWorkspace onBackToStage={() => setSubView("stage")} />
      ) : subView === "characters" ? (
        <CharacterWorkshop onBackToStage={() => setSubView("stage")} />
      ) : subView === "sets" ? (
        <SetDesignerWorkspace defaultPreview={stageKind} onBackToStage={() => setSubView("stage")} />
      ) : (
      /* Main Unobstructed Stage + Non-overlapping Bottom Director Bar */
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#06080c]">
        <div className="relative flex min-h-[240px] flex-1 items-center justify-center overflow-hidden p-2">
        <div
          className={cn(
            "relative overflow-hidden rounded-xl border border-white/10 bg-[#0d1018] shadow-2xl transition-all duration-200",
            frameRatio === "9:16" ? "aspect-[9/16] h-full max-h-full" : "h-full w-full max-w-[1440px]",
          )}
        >
          {stageKind === "3d" ? (
            <Mocap3DStage
              variant="directorLot"
              directorLook={directorLook}
              directorCam={directorCam}
              camResetToken={camResetToken}
              steppedFps={directorLook === "toon" && steppedFps}
              bodyFraming={bodyFraming}
              stageSet={stageSet}
              actionPreset={activeActor?.action ?? "live"}
              stageProps={stageProps}
              stageCast={stageAnimals}
              directorCast={directorCast}
              activeSlotId={activeActorSlotId}
              customBgUrl={customBgUrl}
              customBgKind={customBgKind}
              greenScreen={greenScreen}
              greenScreenMode={greenScreenMode}
              screenMediaUrl={screenMediaUrl}
              screenMediaKind={screenMediaKind}
              onCanvasReady={handleCanvasReady}
            />
          ) : (
            <Style2DPuppet
              hotkeyFx={puppetFx}
              artStyle2D={artStyle2D}
              directorCast={directorCast}
              activeSlotId={activeActorSlotId}
              stageSet={stageSet}
              customBgUrl={customBgUrl}
              customBgKind={customBgKind}
              greenScreen={greenScreen}
              greenScreenMode={greenScreenMode}
              screenMediaUrl={screenMediaUrl}
              screenMediaKind={screenMediaKind}
              stageProps={stageProps}
              stageAnimals={stageAnimals}
              bodyFraming={bodyFraming}
              onCanvasReady={handleCanvasReady}
            />
          )}

          {/* 3-2-1 Recording Countdown Overlay */}
          {countdown !== null && (
            <div className="pointer-events-none absolute inset-0 z-40 flex flex-col items-center justify-center bg-black/45">
              <div className="font-mono text-7xl font-black text-amber-400 drop-shadow-2xl">{countdown}</div>
              <p className="mt-2 text-xs font-semibold uppercase tracking-widest text-white">
                Get ready — recording camera & voice
              </p>
            </div>
          )}

          {recNotice && (
            <div className="pointer-events-none absolute left-1/2 top-4 z-30 -translate-x-1/2 rounded-lg border border-emerald-400/40 bg-[#0d1017]/95 px-4 py-2 text-xs font-semibold text-emerald-200 shadow-xl">
              {recNotice}
            </div>
          )}

          {calloutText.trim() && (
            <div className="pointer-events-none absolute left-1/2 top-10 z-30 flex -translate-x-1/2 flex-col items-center">
              <div className="rounded-full border border-white/25 bg-slate-900/90 px-4 py-1.5 text-xs font-extrabold tracking-wider text-white shadow-2xl backdrop-blur-md">
                {calloutText.toUpperCase()}
              </div>
              <div className="h-12 w-0.5 bg-white/85" />
              <div className="h-2.5 w-2.5 rounded-full border border-slate-900 bg-amber-400 shadow" />
            </div>
          )}
        </div>

        {/* Live Camera PiP with Face/Lip/Body Mesh Overlay */}
        <div
          className={cn(
            "absolute left-4 top-4 z-20 overflow-hidden rounded-lg border border-white/20 bg-[#0b0d14] shadow-2xl transition-all",
            source === "demo"
              ? "pointer-events-none h-0 w-0 opacity-0 border-0"
              : showCameraPip
                ? largePip
                  ? "w-80"
                  : "w-56"
                : "w-auto",
          )}
        >
          <div className={cn("relative w-full bg-black", showCameraPip && source !== "demo" ? (largePip ? "h-56" : "h-36") : "h-0")}>
            <video
              ref={hiddenVideoRef}
              playsInline
              className={cn(
                "block h-full w-full object-cover",
                source === "webcam" && mirrorCamera && "-scale-x-100",
                source === "webcam" && lowLightBoost && "brightness-125 contrast-115 saturate-110",
              )}
            />
            {showCameraPip && source !== "demo" && (
              <canvas ref={overlayCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
            )}
          </div>
          {source !== "demo" && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/10 bg-[#0d1017] px-2 py-1 text-[10px] text-slate-300">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setShowTrackingMesh((v) => !v)}
                  className={cn("flex items-center gap-0.5", showTrackingMesh ? "text-emerald-300" : "text-slate-400")}
                >
                  <ScanFace className="h-3 w-3" /> Mesh
                </button>
                <button
                  type="button"
                  onClick={() => setLowLightBoost(!lowLightBoost)}
                  className={cn("flex items-center gap-0.5", lowLightBoost ? "text-amber-300" : "text-slate-400")}
                >
                  <Sun className="h-3 w-3" /> Boost
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceLipAssist(!voiceLipAssist)}
                  className={cn("flex items-center gap-0.5", voiceLipAssist ? "text-sky-300" : "text-slate-400")}
                >
                  <Mic className="h-3 w-3" /> Lip
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                {showCameraPip && (
                  <button type="button" onClick={() => setLargePip((v) => !v)} className="text-slate-400 hover:text-white">
                    {largePip ? "Small" : "Big"}
                  </button>
                )}
                {source === "webcam" && (
                  <button type="button" onClick={() => setMirrorCamera(!mirrorCamera)} className="text-slate-400 hover:text-white">
                    {mirrorCamera ? "Flip" : "Raw"}
                  </button>
                )}
                <button type="button" onClick={() => setShowCameraPip((v) => !v)} className="text-amber-400">
                  {showCameraPip ? "Hide" : "Show"}
                </button>
              </div>
            </div>
          )}
        </div>
        </div>

        {/* Collapsible Character Action Timeline & Director Control Dock */}
        <div className="flex max-h-[46vh] shrink-0 flex-col items-center gap-1.5 overflow-y-auto border-t border-white/10 bg-[#0b0e16] px-3 py-1.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTimelineOpen((o) => !o)}
              className={cn(
                "flex items-center gap-1 rounded-md px-3 py-0.5 text-[11px] font-semibold cursor-pointer",
                timelineOpen
                  ? "bg-indigo-500/20 text-indigo-200 border border-indigo-400/35"
                  : "text-slate-300 hover:bg-white/5 hover:text-white",
              )}
            >
              {timelineOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
              {timelineOpen ? "Hide Action Timeline" : "Show Action Timeline"}
            </button>
            <button
              type="button"
              onClick={() => setSceneDrawerOpen((o) => !o)}
              className={cn(
                "flex items-center gap-1 rounded-md px-3 py-0.5 text-[11px] font-semibold cursor-pointer",
                sceneDrawerOpen
                  ? "bg-amber-500 text-slate-950"
                  : "border border-amber-400/35 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25",
              )}
            >
              <Layers className="h-3 w-3" />
              Backgrounds & Props {(stageProps.length + stageAnimals.length) > 0 ? `(${stageProps.length + stageAnimals.length})` : ""}
            </button>
            <button
              type="button"
              onClick={() => setCastQuickOpen((o) => !o)}
              className={cn(
                "flex items-center gap-1 rounded-md px-3 py-0.5 text-[11px] font-semibold cursor-pointer",
                castQuickOpen
                  ? "bg-emerald-500 text-slate-950"
                  : "border border-emerald-400/35 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25",
              )}
            >
              <UserPlus className="h-3 w-3" />
              + Add Folk & Cast ({directorCast.length}/4)
            </button>
            <button
              type="button"
              onClick={() => setDockOpen((o) => !o)}
              className="flex items-center gap-1 rounded-md px-3 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-white/5 hover:text-white cursor-pointer"
              title="Hide/Show Controls (H)"
            >
              {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
              {dockOpen ? "Hide Director Controls" : "Show Director Controls"}
            </button>
          </div>

          {castQuickOpen && (
            <div className="flex w-full max-w-[min(1260px,98vw)] flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/30 bg-[#0f141e] px-3 py-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold uppercase tracking-wider text-emerald-300">Quick Add Character:</span>
                {castLibrary.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    disabled={directorCast.length >= 4}
                    onClick={() => addActorToStage(c.id)}
                    className={cn(
                      "flex items-center gap-1 rounded-md border px-2 py-1 font-semibold transition cursor-pointer disabled:opacity-40",
                      c.palette.folkArchetype && c.palette.folkArchetype !== "standard"
                        ? "border-amber-400/50 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30"
                        : "border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10",
                    )}
                    title={c.role}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: c.palette.skin }} />
                    + {c.name}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setSubView("characters")}
                className="shrink-0 rounded-md bg-white/10 px-2.5 py-1 font-semibold text-white hover:bg-white/20 cursor-pointer"
              >
                Open Full Cast Studio →
              </button>
            </div>
          )}

          {sceneDrawerOpen && (
            <div className="flex w-full max-w-[min(1260px,98vw)] flex-col gap-2 rounded-lg border border-amber-400/30 bg-[#0f141e] px-3 py-2 text-[11px]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold uppercase tracking-wider text-amber-300">Backgrounds:</span>
                {STAGE_SET_LIST.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setStageSet(s.id)}
                    className={cn(
                      "rounded-md border px-2 py-1 font-semibold transition cursor-pointer",
                      stageSet === s.id
                        ? "border-amber-400 bg-amber-500 text-slate-950"
                        : "border-white/10 bg-white/[0.04] text-slate-200 hover:bg-white/10",
                    )}
                    title={s.desc}
                  >
                    {s.label}
                  </button>
                ))}
                <span className="ml-2 font-bold uppercase tracking-wider text-sky-300">1-Click Scenes:</span>
                {savedPresets.slice(0, 3).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyScenePreset(p.id)}
                    className="rounded-md border border-sky-400/35 bg-sky-500/15 px-2 py-1 font-semibold text-sky-200 hover:bg-sky-500/30 cursor-pointer"
                  >
                    {p.name}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-bold uppercase tracking-wider text-emerald-300">+ Props:</span>
                {PROP_ITEMS.map((p) => (
                  <button
                    key={p.kind}
                    type="button"
                    onClick={() => addProp(p.kind)}
                    className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-medium text-slate-200 hover:border-amber-400/50 hover:bg-white/10 cursor-pointer"
                  >
                    + {p.label}
                  </button>
                ))}
                <span className="ml-2 font-bold uppercase tracking-wider text-purple-300">+ Animals:</span>
                {ANIMAL_ITEMS.map((a) => (
                  <button
                    key={a.kind}
                    type="button"
                    onClick={() => addAnimal(a.kind)}
                    className="rounded-md border border-white/10 bg-white/[0.04] px-2 py-0.5 font-medium text-slate-200 hover:border-purple-400/50 hover:bg-white/10 cursor-pointer"
                  >
                    + {a.label}
                  </button>
                ))}
              </div>
              {(stageProps.length > 0 || stageAnimals.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5 border-t border-white/10 pt-1.5">
                  <span className="text-[10px] font-semibold uppercase text-slate-400">On Stage:</span>
                  {stageProps.map((item) => (
                    <div key={item.id} className="flex items-center gap-1 rounded border border-white/10 bg-black/40 px-1.5 py-0.5">
                      <span className="capitalize font-medium text-slate-200">{item.kind}</span>
                      {(["left", "center", "right"] as const).map((sl) => (
                        <button
                          key={sl}
                          type="button"
                          onClick={() => updatePropSlot(item.id, sl)}
                          className={cn(
                            "rounded px-1 text-[9px] uppercase cursor-pointer",
                            item.slot === sl ? "bg-amber-500 font-bold text-slate-950" : "text-slate-400 hover:text-white",
                          )}
                        >
                          {sl[0]}
                        </button>
                      ))}
                      <button type="button" onClick={() => removeProp(item.id)} className="text-slate-400 hover:text-red-400 cursor-pointer">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  {stageAnimals.map((item) => (
                    <div key={item.id} className="flex items-center gap-1 rounded border border-white/10 bg-black/40 px-1.5 py-0.5">
                      <span className="capitalize font-medium text-emerald-200">{item.kind}</span>
                      <button type="button" onClick={() => removeAnimal(item.id)} className="text-slate-400 hover:text-red-400 cursor-pointer">
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => {
                      clearProps();
                      clearAnimals();
                    }}
                    className="ml-auto text-[10px] text-rose-300 hover:text-rose-200 cursor-pointer"
                  >
                    Clear All Props
                  </button>
                </div>
              )}
            </div>
          )}

          {timelineOpen && (
            <DirectorTimelineDock
              actors={directorCast.map((a) => ({
                slotId: a.slotId,
                name: a.name,
                color: a.palette.outfitMain,
                currentAction: a.action,
              }))}
            />
          )}

          {dockOpen && (
          <div className="mt-1 flex max-w-[min(1260px,98vw)] flex-wrap items-center justify-center gap-x-2.5 gap-y-1.5 pb-1">
            {/* 1. Active Actor Switcher (Act as Character 1, 2, 3...) */}
            <div className="flex items-center gap-1 rounded-lg bg-black/45 p-1">
              <span className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-400">Act As</span>
              {directorCast.map((actor, idx) => (
                <button
                  key={actor.slotId}
                  type="button"
                  onClick={() => setActiveActorSlot(actor.slotId)}
                  className={cn(
                    "flex items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition",
                    actor.slotId === activeActorSlotId
                      ? "bg-amber-500 text-slate-950"
                      : "text-slate-300 hover:bg-white/10 hover:text-white",
                  )}
                  title={`Shortcut key ${idx + 1} — Control ${actor.name} with your camera & WASD`}
                >
                  <span
                    className="h-2.5 w-2.5 rounded-full border border-black/30"
                    style={{ backgroundColor: actor.palette.outfitMain }}
                  />
                  {actor.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSubView("characters")}
                className="flex items-center gap-0.5 rounded-md px-2 py-1 text-[11px] font-medium text-amber-300 hover:bg-white/10"
                title="Add or create human & non-human characters"
              >
                <Plus className="h-3 w-3" /> Add
              </button>
            </div>

            {/* 2. On-Screen Walk / Move Pad (also works with WASD or Arrow keys!) */}
            <div className="flex items-center gap-1 rounded-lg bg-black/45 p-1" title="Hold arrows or press WASD keys to walk character across stage">
              <button type="button" {...holdMove(-1, 0)} className="rounded p-1 text-slate-300 hover:bg-white/15 hover:text-white">
                <ArrowLeft className="h-3.5 w-3.5" />
              </button>
              <button type="button" {...holdMove(0, -1)} className="rounded p-1 text-slate-300 hover:bg-white/15 hover:text-white">
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
              <button type="button" {...holdMove(0, 1)} className="rounded p-1 text-slate-300 hover:bg-white/15 hover:text-white">
                <ArrowDown className="h-3.5 w-3.5" />
              </button>
              <button type="button" {...holdMove(1, 0)} className="rounded p-1 text-slate-300 hover:bg-white/15 hover:text-white">
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={resetActorPositions}
                className="rounded px-1.5 py-1 text-[10px] text-slate-400 hover:bg-white/10 hover:text-white"
                title="Reset stage positions"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>

            {/* 3. Expressive Action & Movement Bar (24 presets) */}
            <div className="flex max-w-[540px] items-center gap-1 overflow-x-auto rounded-lg bg-black/45 p-1 no-scrollbar">
              {ACTION_LIST.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setActiveActorAction(a.id)}
                  className={cn(
                    "whitespace-nowrap shrink-0 rounded-md px-2 py-1 text-[11px] font-medium transition",
                    (activeActor?.action ?? "live") === a.id
                      ? "bg-amber-500 text-slate-950 font-semibold"
                      : "text-slate-300 hover:bg-white/10 hover:text-white",
                  )}
                >
                  {a.label}
                </button>
              ))}
            </div>

            {/* 4. Half / Full Body */}
            <div className="flex items-center gap-1 rounded-lg bg-black/45 p-1">
              <button
                type="button"
                onClick={() => setBodyFraming("half")}
                className={cn(
                  "rounded-md px-2 py-1 text-[11px] font-medium transition",
                  bodyFraming === "half" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                )}
              >
                Half Body
              </button>
              <button
                type="button"
                onClick={() => setBodyFraming("full")}
                className={cn(
                  "rounded-md px-2 py-1 text-[11px] font-medium transition",
                  bodyFraming === "full" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                )}
              >
                Full Body
              </button>
            </div>

            {/* 5. Style-Specific Look & Camera Cuts */}
            {stageKind === "3d" ? (
              <>
                <div className="flex items-center gap-1 rounded-lg bg-black/45 p-1">
                  <button
                    type="button"
                    onClick={() => setDirectorLook("pbr")}
                    className={cn(
                      "rounded-md px-2 py-1 text-[11px] font-medium transition",
                      directorLook === "pbr" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                    )}
                  >
                    Clean 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirectorLook("toon")}
                    className={cn(
                      "rounded-md px-2 py-1 text-[11px] font-medium transition",
                      directorLook === "toon" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                    )}
                  >
                    Toon Ink
                  </button>
                  {directorLook === "toon" && (
                    <button
                      type="button"
                      onClick={() => setSteppedFps(!steppedFps)}
                      className={cn(
                        "rounded-md px-2 py-1 text-[11px] font-medium transition",
                        steppedFps ? "bg-amber-500/20 text-amber-200" : "text-slate-400 hover:text-white",
                      )}
                    >
                      12fps
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-black/45 p-1">
                  {DIRECTOR_CAMS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setDirectorCam(c.id);
                        setCamResetToken((k) => k + 1);
                      }}
                      className={cn(
                        "whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition",
                        directorCam === c.id ? "bg-amber-500 text-slate-950 font-semibold" : "text-slate-400 hover:text-white",
                      )}
                    >
                      {c.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setCamResetToken((k) => k + 1)}
                    className="rounded-md px-1.5 py-1 text-[10px] font-medium text-sky-300 hover:bg-white/10"
                    title="Drag stage to orbit 360°, right/Shift-drag to pan, scroll to zoom — click to reset angle"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                </div>

                <input
                  value={calloutText}
                  onChange={(e) => setCalloutText(e.target.value)}
                  placeholder="Callout pin (e.g. EMAYYA!)"
                  className="w-36 rounded-lg border border-white/10 bg-black/45 px-2 py-1 text-[11px] text-white outline-none focus:border-amber-400"
                  title="Floating YouTube-Shorts callout pin above speaker"
                />
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="flex items-center gap-1 rounded-lg bg-black/45 p-1">
                  <button
                    type="button"
                    onClick={() => setArtStyle2D("folk2d")}
                    className={cn(
                      "rounded-md px-2 py-1 text-[11px] font-medium transition cursor-pointer",
                      artStyle2D === "folk2d"
                        ? "bg-amber-500 text-slate-950 font-semibold"
                        : "text-slate-400 hover:text-white",
                    )}
                    title="Krish Trish & Baltiboy painted Indian folk-art 2D style"
                  >
                    Folk 2D (KTB)
                  </button>
                  <button
                    type="button"
                    onClick={() => setArtStyle2D("classic2d")}
                    className={cn(
                      "rounded-md px-2 py-1 text-[11px] font-medium transition cursor-pointer",
                      artStyle2D === "classic2d"
                        ? "bg-white/15 text-white font-semibold"
                        : "text-slate-400 hover:text-white",
                    )}
                  >
                    Classic 2D
                  </button>
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-black/45 p-1">
                  {PUPPET_FX_LIST.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setPuppetFx(f.id)}
                      className={cn(
                        "rounded-md px-2 py-1 text-[11px] font-medium transition cursor-pointer",
                        puppetFx === f.id ? "bg-amber-500 text-slate-950 font-semibold" : "text-slate-400 hover:text-white",
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Demo Mood & Face Punch */}
            {source === "demo" && (
              <div className="flex items-center gap-1 rounded-lg bg-black/45 p-1">
                {DEMO_MOODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDemoMood(m.id)}
                    className={cn(
                      "rounded-md px-2 py-1 text-[11px] font-medium transition",
                      demoMood === m.id ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            <label className="flex items-center gap-1.5 text-[11px] text-slate-300">
              <span className="text-slate-400">Face</span>
              <input
                type="range"
                min={0.7}
                max={2.2}
                step={0.05}
                value={exaggeration}
                onChange={(e) => setExaggeration(parseFloat(e.target.value))}
                className="w-16 accent-amber-500"
              />
              <span className="w-7 font-mono text-[10px]">{exaggeration.toFixed(1)}×</span>
            </label>

            <button
              type="button"
              onClick={() => setSubView("sets")}
              className="flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-white/10"
            >
              <Layers className="h-3 w-3 text-amber-400" /> Edit Set & Props
            </button>
          </div>
          )}
        </div>
      </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* TAB 3: Character & Cast Workshop (Create 3D + 2D Characters & Stage Cast)  */
/* -------------------------------------------------------------------------- */

export function CharacterWorkshop({ onBackToStage }: { onBackToStage?: () => void } = {}) {
  const setAppMode = useStore((s) => s.setMode);
  const castLibrary = useStudioDirector((s) => s.castLibrary);
  const stageActors = useStudioDirector((s) => s.stageActors);
  const activeActorSlotId = useStudioDirector((s) => s.activeActorSlotId);
  const addCharacter = useStudioDirector((s) => s.addCharacter);
  const updateCharacter = useStudioDirector((s) => s.updateCharacter);
  const deleteCharacter = useStudioDirector((s) => s.deleteCharacter);
  const addActorToStage = useStudioDirector((s) => s.addActorToStage);
  const removeActorFromStage = useStudioDirector((s) => s.removeActorFromStage);
  const setActiveActorSlot = useStudioDirector((s) => s.setActiveActorSlot);

  const setCustomGlb = useMocapLab((s) => s.setCustomGlb);
  const customGlbName = useMocapLab((s) => s.customGlbName);

  const [selectedId, setSelectedId] = useState<string>(castLibrary[0]?.id ?? "");
  const selectedChar: CustomCharacter =
    castLibrary.find((c) => c.id === selectedId) ?? castLibrary[0];

  const glbRef = useRef<HTMLInputElement | null>(null);
  const objImgRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    startPerformanceLoop();
  }, []);

  const previewSpec = useMemo(
    () => [
      {
        slotId: "preview-slot",
        name: selectedChar.name,
        palette: selectedChar.palette,
        x: 0,
        z: 0,
        facing: 0,
        action: "live" as ActionPreset,
      },
    ],
    [selectedChar],
  );

  const createNewChar = () => {
    const created = addCharacter({
      name: `Character ${castLibrary.length + 1}`,
      role: "New Actor",
      palette: {
        skin: "#e3ab82",
        skinShadow: "#cf8f66",
        hair: "#1d1a26",
        iris: "#2d7dd2",
        lip: "#c26c63",
        outfitMain: "#2563eb",
        outfitAccent: "#38bdf8",
        trimMetal: "#e2e8f0",
      },
    });
    setSelectedId(created.id);
  };

  const patchPalette = (patch: Partial<CustomCharacter["palette"]>) => {
    updateCharacter(selectedChar.id, {
      palette: { ...selectedChar.palette, ...patch },
    });
  };

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-[#090b10] text-slate-100">
      <input
        ref={glbRef}
        type="file"
        accept=".glb,.gltf,.vrm"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) setCustomGlb(URL.createObjectURL(f), f.name);
          e.target.value = "";
        }}
      />

      {/* Left: Cast Library & Who's On Stage */}
      <aside className="flex w-72 shrink-0 flex-col border-r border-white/10 bg-[#0d1017]">
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
          <div>
            <h2 className="text-xs font-semibold text-white">Your Cast Library</h2>
            <p className="text-[11px] text-slate-400">Saved automatically for every video</p>
          </div>
          <button
            type="button"
            onClick={createNewChar}
            className="flex items-center gap-1 rounded-md bg-amber-500 px-2.5 py-1.5 text-[11px] font-semibold text-slate-950 hover:bg-amber-400"
          >
            <UserPlus className="h-3.5 w-3.5" /> New
          </button>
        </div>

        <div className="flex-1 space-y-1.5 overflow-y-auto p-3">
          {castLibrary.map((c) => {
            const onStage = stageActors.some((a) => a.characterId === c.id);
            const active = c.id === selectedChar.id;
            return (
              <div
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={cn(
                  "flex cursor-pointer items-center justify-between rounded-lg border px-3 py-2 transition",
                  active
                    ? "border-amber-400/60 bg-amber-500/15"
                    : "border-white/10 bg-white/[0.02] hover:bg-white/[0.06]",
                )}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/15 text-xs font-bold text-white"
                    style={{ backgroundColor: c.palette.outfitMain }}
                  >
                    {c.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-xs font-semibold text-white">{c.name}</div>
                    <div className="truncate text-[10px] text-slate-400">{c.role}</div>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      addActorToStage(c.id);
                    }}
                    disabled={stageActors.length >= 4}
                    className="rounded border border-white/15 bg-white/[0.06] px-2 py-1 text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/20 disabled:opacity-40"
                    title="Add this character onto the 3D & 2D stage"
                  >
                    {onStage ? "+ Clone" : "+ Stage"}
                  </button>
                  {castLibrary.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCharacter(c.id);
                      }}
                      className="rounded p-1 text-slate-500 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Currently On Stage */}
        <div className="border-t border-white/10 bg-black/25 p-3">
          <div className="mb-2 flex items-center justify-between text-[11px] font-semibold text-slate-300">
            <span className="flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5 text-amber-400" /> On Stage ({stageActors.length}/4)
            </span>
          </div>
          <div className="space-y-1">
            {stageActors.map((slot) => {
              const char = castLibrary.find((c) => c.id === slot.characterId) ?? castLibrary[0];
              const isAct = slot.slotId === activeActorSlotId;
              return (
                <div
                  key={slot.slotId}
                  onClick={() => setActiveActorSlot(slot.slotId)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between rounded-md border px-2.5 py-1.5 text-[11px]",
                    isAct ? "border-amber-400/50 bg-amber-500/15 text-amber-100" : "border-white/10 bg-white/[0.03] text-slate-300",
                  )}
                >
                  <span className="flex items-center gap-1.5 font-medium">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: char.palette.outfitMain }} />
                    {char.name}
                    {isAct && <span className="text-[9px] uppercase text-amber-300">· Active</span>}
                  </span>
                  {stageActors.length > 1 && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeActorFromStage(slot.slotId);
                      }}
                      className="text-slate-500 hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (onBackToStage) onBackToStage();
                setAppMode("live3d");
              }}
              className="flex items-center justify-center gap-1 rounded-lg bg-amber-500 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
            >
              <Clapperboard className="h-3.5 w-3.5" /> Live 3D Stage
            </button>
            <button
              type="button"
              onClick={() => {
                if (onBackToStage) onBackToStage();
                setAppMode("live2d");
              }}
              className="flex items-center justify-center gap-1 rounded-lg border border-white/15 bg-white/10 py-1.5 text-[11px] font-semibold text-white hover:bg-white/15"
            >
              <Pencil className="h-3.5 w-3.5" /> Live 2D Stage
            </button>
          </div>
        </div>
      </aside>

      {/* Center: Dual Live 3D + 2D Preview */}
      <main className="grid min-w-0 flex-1 grid-cols-1 gap-px bg-white/10 lg:grid-cols-2">
        <div className="relative min-h-0 bg-[#0b0d14]">
          <Mocap3DStage
            variant="directorLot"
            directorLook="pbr"
            directorCam="closeup"
            bodyFraming="half"
            stageSet="studio"
            directorCast={previewSpec}
            activeSlotId="preview-slot"
          />
          <div className="pointer-events-none absolute left-4 top-3 rounded-md bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">
            3D Film Lot Preview — {selectedChar.name}
          </div>
        </div>
        <div className="relative min-h-0 bg-[#141722]">
          <Style2DPuppet
            directorCast={previewSpec}
            activeSlotId="preview-slot"
            stageSet="studio"
            bodyFraming="half"
          />
          <div className="pointer-events-none absolute left-4 top-3 rounded-md bg-black/60 px-2.5 py-1 text-[11px] font-semibold text-white">
            2D Live Puppet Preview — {selectedChar.name}
          </div>
        </div>
      </main>

      {/* Right: Character Customizer */}
      <aside className="flex w-80 shrink-0 flex-col overflow-y-auto border-l border-white/10 bg-[#0d1017] p-4 text-xs">
        <div className="mb-3 flex items-center gap-2 border-b border-white/10 pb-3">
          <Palette className="h-4 w-4 text-amber-400" />
          <h2 className="text-xs font-semibold text-white">Customize Character</h2>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">Name</span>
              <input
                value={selectedChar.name}
                onChange={(e) => updateCharacter(selectedChar.id, { name: e.target.value })}
                className="w-full rounded-md border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] text-slate-400">Role</span>
              <input
                value={selectedChar.role}
                onChange={(e) => updateCharacter(selectedChar.id, { role: e.target.value })}
                className="w-full rounded-md border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
              />
            </label>
          </div>

          {/* Character Form: Human OR Non-Human Talking Objects, Clay Mascots & Animals! */}
          <div className="rounded-lg border border-amber-400/25 bg-amber-500/[0.06] p-2.5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-amber-200">2D Character Style (Archetype)</span>
            </div>
            <div className="mb-2.5 grid grid-cols-2 gap-1">
              {FOLK_ARCHETYPES.map((arch) => {
                const active = (selectedChar.palette.folkArchetype ?? "standard") === arch.id;
                return (
                  <button
                    key={arch.id}
                    type="button"
                    onClick={() => patchPalette({ folkArchetype: arch.id })}
                    className={cn(
                      "rounded-md border px-2 py-1 text-[10px] font-semibold transition",
                      active
                        ? "border-amber-400 bg-amber-500 text-slate-950"
                        : "border-white/10 bg-black/35 text-slate-300 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    {arch.label}
                  </button>
                );
              })}
            </div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[11px] font-semibold text-amber-200">Body Type (Human or Non-Human)</span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {ACTOR_FORMS.map((f) => {
                const active = (selectedChar.palette.actorForm ?? "human") === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      patchPalette({
                        actorForm: f.id,
                        outfitMain: f.id === "human" ? selectedChar.palette.outfitMain : f.defaultColor,
                        outfitAccent: f.id === "human" ? selectedChar.palette.outfitAccent : f.defaultAccent,
                      });
                    }}
                    className={cn(
                      "rounded-md border px-1.5 py-1 text-[10px] font-semibold transition",
                      active
                        ? "border-amber-400 bg-amber-500 text-slate-950"
                        : "border-white/10 bg-black/35 text-slate-300 hover:bg-white/10 hover:text-white",
                    )}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {(selectedChar.palette.actorForm ?? "human") === "custom_png" && (
              <div className="mt-2">
                <input
                  ref={objImgRef}
                  type="file"
                  accept="image/png,image/webp,image/jpeg"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === "string") {
                          patchPalette({ actorForm: "custom_png", customObjectUrl: reader.result });
                        }
                      };
                      reader.readAsDataURL(f);
                    }
                    e.currentTarget.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => objImgRef.current?.click()}
                  className="flex w-full items-center justify-center gap-1.5 rounded-md border border-amber-400/50 bg-amber-500/20 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
                >
                  <Upload className="h-3.5 w-3.5" />
                  {selectedChar.palette.customObjectUrl ? "Replace Object PNG" : "Upload Any Object PNG (Fruit, Cup, Car...)"}
                </button>
              </div>
            )}
          </div>

          <div>
            <span className="mb-1.5 block text-[11px] text-slate-400">Skin Tone</span>
            <div className="flex gap-2">
              {SKIN_SWATCHES.map(([skin, shadow]) => (
                <button
                  key={skin}
                  type="button"
                  onClick={() => patchPalette({ skin, skinShadow: shadow })}
                  className={cn(
                    "h-7 w-7 rounded-full border-2 transition",
                    selectedChar.palette.skin === skin ? "scale-110 border-amber-400" : "border-white/15",
                  )}
                  style={{ backgroundColor: skin }}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-[11px] text-slate-400">Hair Color</span>
            <div className="flex flex-wrap gap-2">
              {HAIR_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => patchPalette({ hair: c })}
                  className={cn(
                    "h-6 w-6 rounded-md border-2 transition",
                    selectedChar.palette.hair === c ? "scale-110 border-amber-400" : "border-white/15",
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-[11px] text-slate-400">Outfit Color</span>
            <div className="flex flex-wrap gap-2">
              {OUTFIT_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => patchPalette({ outfitMain: c })}
                  className={cn(
                    "h-6 w-6 rounded-md border-2 transition",
                    selectedChar.palette.outfitMain === c ? "scale-110 border-amber-400" : "border-white/15",
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-[11px] text-slate-400">Accent / Pants Color</span>
            <div className="flex flex-wrap gap-2">
              {ACCENT_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => patchPalette({ outfitAccent: c })}
                  className={cn(
                    "h-6 w-6 rounded-md border-2 transition",
                    selectedChar.palette.outfitAccent === c ? "scale-110 border-amber-400" : "border-white/15",
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-[11px] text-slate-400">Eye Color</span>
            <div className="flex flex-wrap gap-2">
              {EYE_SWATCHES.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => patchPalette({ iris: c })}
                  className={cn(
                    "h-6 w-6 rounded-full border-2 transition",
                    selectedChar.palette.iris === c ? "scale-110 border-amber-400" : "border-white/15",
                  )}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3">
            <span className="block text-[11px] font-semibold text-slate-300">Accessories & Style</span>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
              <span>Glasses</span>
              <input
                type="checkbox"
                checked={!!selectedChar.palette.glasses}
                onChange={(e) => patchPalette({ glasses: e.target.checked })}
                className="accent-amber-500"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
              <span>Village Turban (Pagdi)</span>
              <input
                type="checkbox"
                checked={!!selectedChar.palette.turban}
                onChange={(e) => patchPalette({ turban: e.target.checked })}
                className="accent-amber-500"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
              <span>Mustache</span>
              <input
                type="checkbox"
                checked={!!selectedChar.palette.mustache}
                onChange={(e) => patchPalette({ mustache: e.target.checked })}
                className="accent-amber-500"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
              <span>Mythic Warrior Armor, Cape & Crown</span>
              <input
                type="checkbox"
                checked={!!selectedChar.palette.warriorArmor}
                onChange={(e) => patchPalette({ warriorArmor: e.target.checked })}
                className="accent-amber-500"
              />
            </label>
          </div>

          <div className="space-y-2 border-t border-white/10 pt-3">
            <span className="block text-[11px] font-semibold text-slate-300">Custom 3D Model (.GLB / .VRM)</span>
            <p className="text-[11px] text-slate-400">
              Have a Ready Player Me or Blender ARKit character? Drop its .GLB here to drive all 52 facial blendshapes live.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => glbRef.current?.click()}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] py-2 text-xs font-medium text-white hover:bg-white/10"
              >
                <Upload className="h-3.5 w-3.5" />
                {customGlbName ? customGlbName.slice(0, 16) : "Upload .GLB Avatar"}
              </button>
              {customGlbName && (
                <button
                  type="button"
                  onClick={() => setCustomGlb(null, null)}
                  className="rounded-lg border border-white/10 px-2.5 text-slate-400 hover:text-white"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* TAB 4: Background, Sets, Props & Animals Designer                          */
/* -------------------------------------------------------------------------- */

export function SetDesignerWorkspace({
  defaultPreview = "3d",
  onBackToStage,
}: {
  defaultPreview?: "3d" | "2d";
  onBackToStage?: () => void;
} = {}) {
  const setAppMode = useStore((s) => s.setMode);
  const stageSet = useStudioDirector((s) => s.stageSet);
  const greenScreen = useStudioDirector((s) => s.greenScreen);
  const greenScreenMode = useStudioDirector((s) => s.greenScreenMode);
  const screenMediaUrl = useStudioDirector((s) => s.screenMediaUrl);
  const screenMediaKind = useStudioDirector((s) => s.screenMediaKind);
  const customBgUrl = useStudioDirector((s) => s.customBgUrl);
  const customBgKind = useStudioDirector((s) => s.customBgKind);
  const customBgName = useStudioDirector((s) => s.customBgName);
  const stageProps = useStudioDirector((s) => s.stageProps);
  const stageAnimals = useStudioDirector((s) => s.stageAnimals);
  const savedPresets = useStudioDirector((s) => s.savedPresets);
  const activeActorSlotId = useStudioDirector((s) => s.activeActorSlotId);
  const directorLook = useStudioDirector((s) => s.directorLook);

  const setStageSet = useStudioDirector((s) => s.setStageSet);
  const setGreenScreenMode = useStudioDirector((s) => s.setGreenScreenMode);
  const setCustomBg = useStudioDirector((s) => s.setCustomBg);
  const addProp = useStudioDirector((s) => s.addProp);
  const updatePropSlot = useStudioDirector((s) => s.updatePropSlot);
  const removeProp = useStudioDirector((s) => s.removeProp);
  const clearProps = useStudioDirector((s) => s.clearProps);
  const addAnimal = useStudioDirector((s) => s.addAnimal);
  const updateAnimalSlot = useStudioDirector((s) => s.updateAnimalSlot);
  const removeAnimal = useStudioDirector((s) => s.removeAnimal);
  const clearAnimals = useStudioDirector((s) => s.clearAnimals);
  const saveScenePreset = useStudioDirector((s) => s.saveScenePreset);
  const applyScenePreset = useStudioDirector((s) => s.applyScenePreset);
  const deleteScenePreset = useStudioDirector((s) => s.deleteScenePreset);

  const directorCast = useResolvedDirectorCast();
  const [previewMode, setPreviewMode] = useState<"3d" | "2d">(defaultPreview);
  const [presetName, setPresetName] = useState("");
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    startPerformanceLoop();
  }, []);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden bg-[#090b10] text-slate-100">
      <input
        ref={bgInputRef}
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) {
            const isVid = f.type.startsWith("video/");
            setCustomBg(URL.createObjectURL(f), f.name, isVid ? "video" : "image");
          }
          e.target.value = "";
        }}
      />

      {/* Left Builder Panel */}
      <aside className="flex w-80 shrink-0 flex-col overflow-y-auto border-r border-white/10 bg-[#0d1017] p-4 text-xs">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-white">Sets, Backgrounds & Props</h2>
          <p className="text-[11px] text-slate-400">Changes sync live to both 3D Film Lot & 2D Puppet</p>
        </div>

        {/* 1. Saved Scene Presets */}
        <section className="mb-4 border-b border-white/10 pb-4">
          <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
            <Bookmark className="h-3.5 w-3.5" /> Quick Scene Presets
          </div>
          <div className="space-y-1.5">
            {savedPresets.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => applyScenePreset(p.id)}
                  className="flex-1 truncate text-left text-xs font-medium text-slate-200 hover:text-amber-300"
                >
                  {p.name}
                </button>
                <button
                  type="button"
                  onClick={() => deleteScenePreset(p.id)}
                  className="ml-2 text-slate-500 hover:text-red-400"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="mt-2 flex gap-1.5">
            <input
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Save current set as…"
              className="min-w-0 flex-1 rounded-md border border-white/15 bg-black/40 px-2.5 py-1.5 text-[11px] text-white outline-none focus:border-amber-400"
            />
            <button
              type="button"
              onClick={() => {
                saveScenePreset(presetName);
                setPresetName("");
              }}
              className="flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/20"
            >
              <Save className="h-3 w-3" /> Save
            </button>
          </div>
        </section>

        {/* 2. Environment Sets + Green Screen + Custom Photo/Video Backdrop */}
        <section className="mb-4 border-b border-white/10 pb-4">
          <div className="mb-2 flex items-center justify-between gap-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">Environment Set</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setGreenScreenMode(greenScreenMode === "full" ? "off" : "full")}
                className={cn(
                  "rounded border px-2 py-0.5 text-[10px] font-semibold",
                  greenScreenMode === "full"
                    ? "border-emerald-400 bg-emerald-500 text-slate-950"
                    : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25",
                )}
              >
                Full Green
              </button>
              <button
                type="button"
                onClick={() => setGreenScreenMode(greenScreenMode === "board" ? "off" : "board")}
                className={cn(
                  "rounded border px-2 py-0.5 text-[10px] font-semibold",
                  greenScreenMode === "board"
                    ? "border-emerald-400 bg-emerald-500 text-slate-950"
                    : "border-emerald-400/40 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25",
                )}
              >
                Green Board
              </button>
              <button
                type="button"
                onClick={() => bgInputRef.current?.click()}
                className="flex items-center gap-1 rounded border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                <ImageIcon className="h-3 w-3" /> BG Photo/Video
              </button>
            </div>
          </div>
          {customBgUrl && (
            <div className="mb-2 flex items-center justify-between rounded-md border border-amber-400/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-100">
              <span className="truncate">Custom BG: {customBgName || "Image"}</span>
              <button type="button" onClick={() => setCustomBg(null)} className="ml-2 text-amber-300 hover:text-white">
                Remove
              </button>
            </div>
          )}
          <div className="space-y-1.5">
            {STAGE_SET_LIST.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStageSet(s.id)}
                className={cn(
                  "flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left transition",
                  stageSet === s.id
                    ? "border-amber-400/60 bg-amber-500/15 text-white"
                    : "border-white/10 bg-white/[0.02] text-slate-300 hover:bg-white/[0.06]",
                )}
              >
                <div>
                  <div className="text-xs font-semibold">{s.label}</div>
                  <div className="text-[10px] text-slate-400">{s.desc}</div>
                </div>
                {stageSet === s.id && <Check className="h-4 w-4 text-amber-400" />}
              </button>
            ))}
          </div>
        </section>

        {/* 3. Background Props */}
        <section className="mb-4 border-b border-white/10 pb-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">Add Props</span>
            {stageProps.length > 0 && (
              <button type="button" onClick={clearProps} className="text-[10px] text-slate-400 hover:text-red-300">
                Clear
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {PROP_ITEMS.map((p) => (
              <button
                key={p.kind}
                type="button"
                onClick={() => addProp(p.kind)}
                className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-slate-200 hover:border-amber-400/50 hover:bg-white/10"
              >
                <Plus className="h-3 w-3 text-amber-400" /> {p.label}
              </button>
            ))}
          </div>
          {stageProps.length > 0 && (
            <div className="mt-2 space-y-1">
              {stageProps.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded bg-black/40 px-2 py-1 text-[11px]">
                  <span className="capitalize text-slate-200">{item.kind}</span>
                  <div className="flex items-center gap-1">
                    {(["left", "center", "right"] as const).map((sl) => (
                      <button
                        key={sl}
                        type="button"
                        onClick={() => updatePropSlot(item.id, sl)}
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] uppercase",
                          item.slot === sl ? "bg-amber-500 font-bold text-slate-950" : "text-slate-400 hover:text-white",
                        )}
                      >
                        {sl[0]}
                      </button>
                    ))}
                    <button type="button" onClick={() => removeProp(item.id)} className="ml-1 text-slate-500 hover:text-red-400">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. Animals & Pets */}
        <section>
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">Add Animals & Pets</span>
            {stageAnimals.length > 0 && (
              <button type="button" onClick={clearAnimals} className="text-[10px] text-slate-400 hover:text-red-300">
                Clear
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {ANIMAL_ITEMS.map((a) => (
              <button
                key={a.kind}
                type="button"
                onClick={() => addAnimal(a.kind)}
                className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-slate-200 hover:border-emerald-400/50 hover:bg-white/10"
              >
                <Plus className="h-3 w-3 text-emerald-400" /> {a.label}
              </button>
            ))}
          </div>
          {stageAnimals.length > 0 && (
            <div className="mt-2 space-y-1">
              {stageAnimals.map((item) => (
                <div key={item.id} className="flex items-center justify-between rounded bg-black/40 px-2 py-1 text-[11px]">
                  <span className="capitalize text-slate-200">{item.kind}</span>
                  <div className="flex items-center gap-1">
                    {(["left", "right"] as const).map((sl) => (
                      <button
                        key={sl}
                        type="button"
                        onClick={() => updateAnimalSlot(item.id, sl)}
                        className={cn(
                          "rounded px-1.5 py-0.5 text-[10px] uppercase",
                          item.slot === sl ? "bg-emerald-500 font-bold text-slate-950" : "text-slate-400 hover:text-white",
                        )}
                      >
                        {sl}
                      </button>
                    ))}
                    <button type="button" onClick={() => removeAnimal(item.id)} className="ml-1 text-slate-500 hover:text-red-400">
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </aside>

      {/* Right Live Stage Preview */}
      <main className="relative flex min-w-0 flex-1 flex-col bg-[#07090e]">
        <div className="flex items-center justify-between border-b border-white/10 bg-[#0d1017] px-4 py-2">
          <div className="flex items-center gap-1 rounded-lg bg-black/40 p-0.5">
            <button
              type="button"
              onClick={() => setPreviewMode("3d")}
              className={cn("rounded-md px-3 py-1 text-xs font-semibold", previewMode === "3d" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white")}
            >
              3D Film Lot Preview
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode("2d")}
              className={cn("rounded-md px-3 py-1 text-xs font-semibold", previewMode === "2d" ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white")}
            >
              2D Live Puppet Preview
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (onBackToStage) onBackToStage();
                setAppMode("live3d");
              }}
              className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
            >
              <Clapperboard className="h-3.5 w-3.5" /> Film in Live 3D
            </button>
            <button
              type="button"
              onClick={() => {
                if (onBackToStage) onBackToStage();
                setAppMode("live2d");
              }}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
            >
              <Pencil className="h-3.5 w-3.5" /> Film in Live 2D
            </button>
          </div>
        </div>

        <div className="relative min-h-0 flex-1">
          {previewMode === "3d" ? (
            <Mocap3DStage
              variant="directorLot"
              directorLook={directorLook}
              directorCam="wide"
              bodyFraming="full"
              stageSet={stageSet}
              stageProps={stageProps}
              stageCast={stageAnimals}
              directorCast={directorCast}
              activeSlotId={activeActorSlotId}
              customBgUrl={customBgUrl}
              customBgKind={customBgKind}
              greenScreen={greenScreen}
              greenScreenMode={greenScreenMode}
              screenMediaUrl={screenMediaUrl}
              screenMediaKind={screenMediaKind}
            />
          ) : (
            <Style2DPuppet
              directorCast={directorCast}
              activeSlotId={activeActorSlotId}
              stageSet={stageSet}
              customBgUrl={customBgUrl}
              customBgKind={customBgKind}
              greenScreen={greenScreen}
              greenScreenMode={greenScreenMode}
              screenMediaUrl={screenMediaUrl}
              screenMediaKind={screenMediaKind}
              stageProps={stageProps}
              stageAnimals={stageAnimals}
              bodyFraming="full"
            />
          )}
        </div>
      </main>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* TAB 5: Recorded Takes Gallery & Advanced Keyframe Timeline                 */
/* -------------------------------------------------------------------------- */

export function TakesAndTimelineWorkspace() {
  const setAppMode = useStore((s) => s.setMode);
  const takes = useStudioDirector((s) => s.takes);
  const renameTake = useStudioDirector((s) => s.renameTake);
  const deleteTake = useStudioDirector((s) => s.deleteTake);

  const [selectedTakeId, setSelectedTakeId] = useState<string | null>(takes[0]?.id ?? null);
  const [showLegacyTimeline, setShowLegacyTimeline] = useState(false);

  const activeTake = takes.find((t) => t.id === selectedTakeId) ?? takes[0] ?? null;

  if (showLegacyTimeline) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#0d1017] px-4 py-1.5 text-xs">
          <span className="font-semibold text-slate-200">Advanced 3D Keyframe Timeline Editor</span>
          <button
            type="button"
            onClick={() => setShowLegacyTimeline(false)}
            className="rounded-md bg-amber-500 px-3 py-1 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            Back to Recorded Takes Bin
          </button>
        </div>
        <div className="flex min-h-0 flex-1">
          <LeftPanel />
          <main className="flex min-w-0 flex-1 flex-col">
            <SceneView />
            <Timeline />
          </main>
          <RightPanel />
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#090b10] text-slate-100">
      <div className="flex shrink-0 items-center justify-between border-b border-white/10 bg-[#0d1017] px-5 py-3">
        <div>
          <h1 className="text-sm font-semibold text-white">Recorded Takes & Export</h1>
          <p className="text-xs text-slate-400">
            Review, rename, and download your 3D Film Lot & 2D Live Puppet recordings
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAppMode("film")}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            <Camera className="h-3.5 w-3.5" /> Record 3D Take
          </button>
          <button
            type="button"
            onClick={() => setAppMode("2d")}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15"
          >
            <Pencil className="h-3.5 w-3.5" /> Record 2D Take
          </button>
          <button
            type="button"
            onClick={() => setShowLegacyTimeline(true)}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/10 hover:text-white"
          >
            <Film className="h-3.5 w-3.5" /> Advanced Keyframe Timeline
          </button>
        </div>
      </div>

      {takes.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
          <div className="max-w-lg rounded-2xl border border-white/10 bg-[#0e111a] p-8 shadow-2xl">
            <Video className="mx-auto h-10 w-10 text-amber-400" />
            <h2 className="mt-3 text-base font-bold text-white">No Recorded Takes Yet</h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              Open <strong className="text-white">3D Film Lot</strong> or <strong className="text-white">2D Live Puppet</strong>,
              turn on your camera (or upload an acting video), pick <strong className="text-white">9:16 Shorts</strong> or{" "}
              <strong className="text-white">16:9 Film</strong>, and hit <strong className="text-amber-300">Record Take</strong>.
              Every take automatically lands right here ready to preview and download!
            </p>
            <div className="mt-6 flex justify-center gap-3">
              <button
                type="button"
                onClick={() => setAppMode("film")}
                className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
              >
                <Play className="h-3.5 w-3.5" /> Go to 3D Film Lot
              </button>
              <button
                type="button"
                onClick={() => setAppMode("2d")}
                className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15"
              >
                <Sparkles className="h-3.5 w-3.5" /> Go to 2D Live Puppet
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <aside className="w-80 shrink-0 overflow-y-auto border-r border-white/10 bg-[#0d1017] p-3">
            <div className="space-y-2">
              {takes.map((t) => (
                <div
                  key={t.id}
                  onClick={() => setSelectedTakeId(t.id)}
                  className={cn(
                    "cursor-pointer rounded-lg border p-3 transition",
                    activeTake?.id === t.id
                      ? "border-amber-400/60 bg-amber-500/15"
                      : "border-white/10 bg-white/[0.03] hover:bg-white/[0.06]",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-white">{t.title}</span>
                    <span className="shrink-0 font-mono text-[10px] text-amber-300">{t.durationSec}s</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[10px] text-slate-400">
                    <span>{t.styleLabel} · {t.ratio}</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteTake(t.id);
                      }}
                      className="text-slate-500 hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </aside>

          <main className="flex min-w-0 flex-1 flex-col items-center justify-center p-6">
            {activeTake && (
              <div className="flex h-full w-full max-w-4xl flex-col items-center justify-center gap-4">
                <video
                  key={activeTake.id}
                  src={activeTake.url}
                  controls
                  className="max-h-[72vh] w-auto rounded-xl border border-white/15 bg-black shadow-2xl"
                />
                <div className="flex w-full max-w-xl items-center gap-2">
                  <input
                    value={activeTake.title}
                    onChange={(e) => renameTake(activeTake.id, e.target.value)}
                    className="flex-1 rounded-lg border border-white/15 bg-[#0d1017] px-3 py-2 text-xs text-white outline-none focus:border-amber-400"
                  />
                  <a
                    href={activeTake.url}
                    download={`${activeTake.title.replace(/\s+/g, "-").toLowerCase()}.webm`}
                    className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Download className="h-3.5 w-3.5" /> Download .WebM
                  </a>
                </div>
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  );
}
