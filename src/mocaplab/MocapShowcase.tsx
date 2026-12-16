import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  CameraOff,
  Check,
  ChevronDown,
  ChevronUp,
  Circle,
  Download,
  Film,
  Footprints,
  Grid2x2,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Mic,
  Plus,
  ScanFace,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  User,
  Users,
  Video,
  X,
} from "lucide-react";
import {
  getActiveMediaStream,
  liveOverlay,
  startPerformanceLoop,
  startVideoFileMocap,
  startWebcamMocap,
  stopLiveInput,
  stopPerformanceLoop,
  useMocapLab,
  type DemoMood,
} from "./livePerformance";
import { Mocap3DStage, type ActionPreset, type BodyFraming, type DirectorCameraId, type StageSetId } from "./Mocap3DStage";
import type { CastKind, PropKind, StageCastItem, StagePropItem } from "./stageExtras";
import { Style2DPuppet } from "./Style2DPuppet";
import { useStore } from "../store";
import { cn } from "../utils/cn";

/* -------------------------------------------------------------------------- */
/* Four-Style Live Video Mocap Test Studio                                    */
/* Act in front of your camera (or drop an acting video) with zero rigging,   */
/* add live 3D background props, animals & co-stars, and trigger walk/actions */
/* -------------------------------------------------------------------------- */

export type StyleOptionId = "opt1" | "opt2" | "opt3" | "opt4";

interface StyleMeta {
  id: StyleOptionId;
  num: string;
  title: string;
  reference: string;
  summary: string;
}

const STYLE_OPTIONS: StyleMeta[] = [
  {
    id: "opt1",
    num: "01",
    title: "3D Face Comedy",
    reference: "FilmyMoji · Memoji",
    summary: "52-muscle sculpted 3D face + studio PBR lighting + custom GLB avatar ready",
  },
  {
    id: "opt2",
    num: "02",
    title: "2.5D Toon Cinema",
    reference: "Spider-Verse · Kurukshetra",
    summary: "Cel-shaded 3D with ink outlines, sunset rim lighting, embers & 12fps stepping",
  },
  {
    id: "opt3",
    num: "03",
    title: "2D Live Puppet",
    reference: "Character Animator · MJO",
    summary: "Crisp hand-inked vector puppet, phoneme mouth, spring hair & 2-bone IK arms",
  },
  {
    id: "opt4",
    num: "04",
    title: "Director's Film Lot",
    reference: "Zack D. Films · Multi-Cam",
    summary: "Two-character soundstage, reactive partner, live camera cuts & look switcher",
  },
];

const DEMO_MOODS: { id: DemoMood; label: string }[] = [
  { id: "comedy", label: "Comedy Skit" },
  { id: "mythic", label: "Mythic Speech" },
  { id: "shock", label: "Shorts Reaction" },
  { id: "storytime", label: "Storytime Talk" },
];

const ACTION_PRESETS: { id: ActionPreset; label: string; needsFull?: boolean }[] = [
  { id: "live", label: "Live Body" },
  { id: "walk", label: "Walk", needsFull: true },
  { id: "run", label: "Run", needsFull: true },
  { id: "wave", label: "Wave" },
  { id: "dance", label: "Dance", needsFull: true },
  { id: "jump", label: "Jump", needsFull: true },
  { id: "hero", label: "Hero Pose", needsFull: true },
  { id: "sit", label: "Sit", needsFull: true },
];

const DIRECTOR_CAMS: { id: DirectorCameraId; label: string }[] = [
  { id: "closeup", label: "Close-Up" },
  { id: "ots", label: "Over-Shoulder" },
  { id: "wide", label: "Two-Shot Wide" },
  { id: "hero", label: "Low Hero" },
];

const STAGE_SETS: { id: StageSetId; label: string }[] = [
  { id: "studio", label: "Studio" },
  { id: "podcast", label: "Podcast" },
  { id: "temple", label: "Temple" },
  { id: "street", label: "Street" },
  { id: "park", label: "Park" },
];

const PROP_CATALOG: { kind: PropKind; label: string }[] = [
  { kind: "tree", label: "Tree" },
  { kind: "sofa", label: "Sofa" },
  { kind: "desk", label: "Desk & Laptop" },
  { kind: "lamp", label: "Street Lamp" },
  { kind: "crate", label: "Wood Crate" },
  { kind: "brazier", label: "Fire Brazier" },
  { kind: "phone", label: "Giant Phone" },
  { kind: "rock", label: "Boulder" },
];

const CAST_CATALOG: { kind: CastKind; label: string }[] = [
  { kind: "friend", label: "Co-Star Friend" },
  { kind: "warrior", label: "Mythic Warrior" },
  { kind: "dog", label: "Dog" },
  { kind: "cat", label: "Cat" },
  { kind: "horse", label: "Horse" },
  { kind: "bird", label: "Flying Bird" },
];

const PUPPET_FX: { id: "none" | "shock" | "rage" | "smirk" | "blush"; label: string }[] = [
  { id: "none", label: "Live Only" },
  { id: "smirk", label: "Smirk" },
  { id: "shock", label: "Shock" },
  { id: "rage", label: "Rage" },
  { id: "blush", label: "Blush" },
];

/* Standard MediaPipe FaceMesh contour indices for live visual detection overlay */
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

let uidCounter = 1;

export function MocapShowcase() {
  const setStudioMode = useStore((s) => s.setMode);
  const setLeftTab = useStore((s) => s.setLeftTab);

  const source = useMocapLab((s) => s.source);
  const cameraStarting = useMocapLab((s) => s.cameraStarting);
  const demoMood = useMocapLab((s) => s.demoMood);
  const exaggeration = useMocapLab((s) => s.exaggeration);
  const lowLightBoost = useMocapLab((s) => s.lowLightBoost);
  const voiceLipAssist = useMocapLab((s) => s.voiceLipAssist);
  const loadingModels = useMocapLab((s) => s.loadingModels);
  const error = useMocapLab((s) => s.error);
  const status = useMocapLab((s) => s.status);
  const videoName = useMocapLab((s) => s.videoName);
  const mirrorCamera = useMocapLab((s) => s.mirrorCamera);
  const customGlbName = useMocapLab((s) => s.customGlbName);
  const setDemoMood = useMocapLab((s) => s.setDemoMood);
  const setExaggeration = useMocapLab((s) => s.setExaggeration);
  const setLowLightBoost = useMocapLab((s) => s.setLowLightBoost);
  const setVoiceLipAssist = useMocapLab((s) => s.setVoiceLipAssist);
  const setMirrorCamera = useMocapLab((s) => s.setMirrorCamera);
  const setCustomGlb = useMocapLab((s) => s.setCustomGlb);

  const [view, setView] = useState<"all" | StyleOptionId>("all");
  const [frameRatio, setFrameRatio] = useState<"16:9" | "9:16">("16:9");
  const [bodyFraming, setBodyFraming] = useState<BodyFraming>("half");
  const [stageSet, setStageSet] = useState<StageSetId>("studio");
  const [actionPreset, setActionPreset] = useState<ActionPreset>("live");
  const [stageProps, setStageProps] = useState<StagePropItem[]>([]);
  const [stageCast, setStageCast] = useState<StageCastItem[]>([]);
  const [customBgUrl, setCustomBgUrl] = useState<string | null>(null);
  const [builderOpen, setBuilderOpen] = useState(false);

  const [dockOpen, setDockOpen] = useState(true);
  const [showCameraPip, setShowCameraPip] = useState(true);
  const [largePip, setLargePip] = useState(false);
  const [showTrackingMesh, setShowTrackingMesh] = useState(true);
  const [pickedStyle, setPickedStyle] = useState<StyleOptionId | null>(null);

  // Per-style artistic controls
  const [steppedFps, setSteppedFps] = useState(true);
  const [directorLook, setDirectorLook] = useState<"pbr" | "toon">("pbr");
  const [directorCam, setDirectorCam] = useState<DirectorCameraId>("closeup");
  const [puppetFx, setPuppetFx] = useState<"none" | "shock" | "rage" | "smirk" | "blush">("none");

  // Live canvas recording
  const [recording, setRecording] = useState(false);
  const [recMessage, setRecMessage] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const activeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const hiddenVideoRef = useRef<HTMLVideoElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const glbInputRef = useRef<HTMLInputElement | null>(null);
  const bgInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    startPerformanceLoop();
    return () => {
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      stopLiveInput(false, hiddenVideoRef.current);
      stopPerformanceLoop();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (customBgUrl) URL.revokeObjectURL(customBgUrl);
    };
  }, [customBgUrl]);

  // Live Face + Lip + Body Skeleton mesh drawn directly on top of the camera video!
  useEffect(() => {
    if (source === "demo" || !showCameraPip || !showTrackingMesh) {
      const c = overlayCanvasRef.current;
      if (c) {
        const ctx = c.getContext("2d");
        ctx?.clearRect(0, 0, c.width, c.height);
      }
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
          const scale = Math.max(w / vw, h / vh);
          const ox = (w - vw * scale) * 0.5;
          const oy = (h - vh * scale) * 0.5;
          const px = (nx: number) => (liveOverlay.mirror ? w - (ox + nx * vw * scale) : ox + nx * vw * scale);
          const py = (ny: number) => oy + ny * vh * scale;

          const trace = (pts: { x: number; y: number }[], idxs: number[], color: string, lw: number) => {
            ctx.strokeStyle = color;
            ctx.lineWidth = lw;
            ctx.beginPath();
            for (let i = 0; i < idxs.length; i++) {
              const p = pts[idxs[i]];
              if (!p) continue;
              const x = px(p.x);
              const y = py(p.y);
              if (i === 0) ctx.moveTo(x, y);
              else ctx.lineTo(x, y);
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
            ctx.fillStyle = "#38bdf8";
            for (const idx of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26]) {
              const p = pose[idx];
              if (!p || (p.visibility ?? 1) < 0.3) continue;
              ctx.beginPath();
              ctx.arc(px(p.x), py(p.y), 3, 0, Math.PI * 2);
              ctx.fill();
            }
          }

          const face = liveOverlay.face;
          if (face) {
            trace(face, FACE_OVAL, "rgba(148, 163, 184, 0.55)", 1.2);
            trace(face, LEFT_EYE, "#38bdf8", 1.5);
            trace(face, RIGHT_EYE, "#38bdf8", 1.5);
            trace(face, LEFT_BROW, "#fbbf24", 1.8);
            trace(face, RIGHT_BROW, "#fbbf24", 1.8);
            const lipColor = liveOverlay.lipOpen > 0.08 ? "#fb7185" : "#fbbf24";
            trace(face, OUTER_LIPS, lipColor, 1.8);
            trace(face, INNER_LIPS, "#ffffff", 1.2);

            const nose = face[1];
            if (nose) {
              ctx.fillStyle = "#34d399";
              ctx.beginPath();
              ctx.arc(px(nose.x), py(nose.y), 2.5, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }
      }
      raf = requestAnimationFrame(drawOverlay);
    };
    raf = requestAnimationFrame(drawOverlay);
    return () => cancelAnimationFrame(raf);
  }, [source, showCameraPip, showTrackingMesh, largePip]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      if (e.key.toLowerCase() === "h") {
        setDockOpen((o) => !o);
      } else if (view === "opt4") {
        if (e.key === "1") setDirectorCam("closeup");
        if (e.key === "2") setDirectorCam("ots");
        if (e.key === "3") setDirectorCam("wide");
        if (e.key === "4") setDirectorCam("hero");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view]);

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

  const handleUploadVideo = (file: File | undefined) => {
    if (!file || !hiddenVideoRef.current) return;
    startVideoFileMocap(hiddenVideoRef.current, file);
  };

  const handleUploadGlb = (file: File | undefined) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setCustomGlb(url, file.name);
  };

  const handleUploadBg = (file: File | undefined) => {
    if (!file) return;
    setCustomBgUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
  };

  const selectAction = (preset: ActionPreset) => {
    setActionPreset(preset);
    const meta = ACTION_PRESETS.find((a) => a.id === preset);
    if (meta?.needsFull) setBodyFraming("full");
  };

  const addProp = (kind: PropKind) => {
    const slotOrder: Array<"left" | "right" | "center"> = ["left", "right", "center"];
    const slot = slotOrder[stageProps.length % slotOrder.length];
    setStageProps((prev) => [...prev, { id: `prop-${uidCounter++}`, kind, slot }]);
    setBodyFraming("full");
  };

  const addCast = (kind: CastKind) => {
    const slot: "left" | "right" = stageCast.length % 2 === 0 ? "right" : "left";
    setStageCast((prev) => [...prev, { id: `cast-${uidCounter++}`, kind, slot }]);
    setBodyFraming("full");
  };

  const toggleRecording = () => {
    if (recording && recorderRef.current) {
      recorderRef.current.stop();
      setRecording(false);
      return;
    }

    const canvas = activeCanvasRef.current;
    if (!canvas) {
      setRecMessage("Focus one style first to record a clean video take.");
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

      const mr = new MediaRecorder(mixed, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
      chunksRef.current = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mime });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        const styleTag = view === "all" ? "showcase" : view;
        a.href = url;
        a.download = `mocap-${styleTag}-${frameRatio.replace(":", "x")}.webm`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 5000);
        setRecMessage("Saved take (.webm)");
        setTimeout(() => setRecMessage(null), 4000);
      };
      mr.start(150);
      recorderRef.current = mr;
      setRecording(true);
      setRecMessage("Recording live performance…");
    } catch {
      setRecMessage("Recording is not supported in this browser.");
    }
  };

  const openFullSetBuilder = () => {
    setLeftTab("build");
    setStudioMode("film");
  };

  const activeMeta = view === "all" ? null : STYLE_OPTIONS.find((o) => o.id === view) ?? null;
  const cameraOnOrStarting = source === "webcam" || cameraStarting;

  return (
    <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[#090b10] text-slate-100">
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          handleUploadVideo(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={glbInputRef}
        type="file"
        accept=".glb,.gltf,.vrm"
        className="hidden"
        onChange={(e) => {
          handleUploadGlb(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <input
        ref={bgInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleUploadBg(e.target.files?.[0]);
          e.target.value = "";
        }}
      />

      {/* Minimal Top Studio Strip */}
      <div className="flex shrink-0 items-center justify-between gap-4 border-b border-white/10 bg-[#0d1017] px-5 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <h1 className="whitespace-nowrap text-sm font-semibold tracking-tight text-white">
            Live Mocap Style Lab
          </h1>
          <span className="text-white/20" aria-hidden="true">/</span>
          <p
            className={cn(
              "truncate text-xs",
              error ? "font-medium text-amber-300" : "text-slate-400",
            )}
            title={error || status}
          >
            {error ? error : status}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {cameraOnOrStarting ? (
            <button
              type="button"
              onClick={handleStopCamera}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-400/50 bg-red-600/25 px-3 py-1.5 text-xs font-semibold text-red-100 transition hover:bg-red-600/40"
            >
              <CameraOff className="h-3.5 w-3.5" /> Stop Camera
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStartWebcam}
              disabled={loadingModels}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg bg-amber-500 px-3.5 py-1.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              <Camera className="h-3.5 w-3.5" />
              {loadingModels ? "Loading Trackers…" : "Act on Camera"}
            </button>
          )}

          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            disabled={loadingModels}
            className="flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
            title="Tip: record on your phone camera for HD quality and upload here!"
          >
            <Video className="h-3.5 w-3.5 text-slate-300" />
            {source === "video" && videoName ? "Change Video" : "Upload Acting Video"}
          </button>

          {source === "video" && (
            <button
              type="button"
              onClick={handleStopCamera}
              className="shrink-0 whitespace-nowrap rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-slate-400 transition hover:bg-white/10 hover:text-white"
            >
              Stop Video
            </button>
          )}

          <div className="mx-1 h-4 w-px bg-white/10" />

          <button
            type="button"
            onClick={() => setBuilderOpen((v) => !v)}
            className={cn(
              "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2.5 py-1.5 text-xs font-medium transition",
              builderOpen
                ? "border-amber-400/50 bg-amber-500/20 text-amber-100"
                : "border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10 hover:text-white",
            )}
          >
            <Users className="h-3.5 w-3.5" />
            Props, Animals & Actions
            {stageProps.length + stageCast.length > 0 && (
              <span className="rounded bg-amber-500 px-1.5 py-0.2 font-mono text-[10px] font-bold text-slate-950">
                {stageProps.length + stageCast.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setView("all")}
            className={cn(
              "flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium transition",
              view === "all"
                ? "bg-white/15 text-white"
                : "text-slate-400 hover:bg-white/[0.06] hover:text-white",
            )}
          >
            <Grid2x2 className="h-3.5 w-3.5" /> All 4 Live
          </button>
        </div>
      </div>

      {/* MAIN UNOBSTRUCTED STAGE AREA */}
      <div className="relative min-h-0 flex-1 overflow-hidden">
        {view === "all" ? (
          <div className="grid h-full w-full grid-cols-1 gap-px bg-white/10 md:grid-cols-2 md:grid-rows-2">
            {STYLE_OPTIONS.map((opt) => {
              const isPicked = pickedStyle === opt.id;
              return (
                <div
                  key={opt.id}
                  className="group relative flex min-h-0 flex-col overflow-hidden bg-[#0c0e15]"
                >
                  <div className="relative min-h-0 flex-1">
                    {opt.id === "opt1" && (
                      <Mocap3DStage
                        variant="comedy3d"
                        bodyFraming={bodyFraming}
                        stageSet={stageSet}
                        actionPreset={actionPreset}
                        stageProps={stageProps}
                        stageCast={stageCast}
                        customBgUrl={customBgUrl}
                      />
                    )}
                    {opt.id === "opt2" && (
                      <Mocap3DStage
                        variant="toon25d"
                        steppedFps={steppedFps}
                        bodyFraming={bodyFraming}
                        stageSet={stageSet}
                        actionPreset={actionPreset}
                        stageProps={stageProps}
                        stageCast={stageCast}
                        customBgUrl={customBgUrl}
                      />
                    )}
                    {opt.id === "opt3" && <Style2DPuppet hotkeyFx={puppetFx} />}
                    {opt.id === "opt4" && (
                      <Mocap3DStage
                        variant="directorLot"
                        directorLook={directorLook}
                        directorCam={directorCam}
                        steppedFps={directorLook === "toon" && steppedFps}
                        bodyFraming={bodyFraming}
                        stageSet={stageSet}
                        actionPreset={actionPreset}
                        stageProps={stageProps}
                        stageCast={stageCast}
                        customBgUrl={customBgUrl}
                      />
                    )}

                    <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/75 via-black/30 to-transparent px-3.5 pb-4 pt-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs text-slate-300">
                            <span className="font-mono text-amber-400">{opt.num}.</span>
                            <span className="font-semibold text-white">{opt.title}</span>
                            <span className="text-white/30" aria-hidden="true">·</span>
                            <span className="truncate text-slate-300">{opt.reference}</span>
                          </div>
                        </div>

                        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5">
                          <button
                            onClick={() => setPickedStyle(isPicked ? null : opt.id)}
                            className={cn(
                              "flex items-center gap-1 whitespace-nowrap rounded-md px-2.5 py-1 text-[11px] font-semibold transition",
                              isPicked
                                ? "bg-amber-500 text-slate-950"
                                : "border border-white/15 bg-[#0d1017]/90 text-slate-200 hover:border-amber-400/60 hover:text-white",
                            )}
                          >
                            {isPicked && <Check className="h-3 w-3" />}
                            {isPicked ? "Selected" : "Pick Style"}
                          </button>
                          <button
                            onClick={() => setView(opt.id)}
                            className="flex items-center gap-1 whitespace-nowrap rounded-md border border-white/15 bg-[#0d1017]/90 px-2.5 py-1 text-[11px] font-medium text-slate-200 transition hover:bg-white/15 hover:text-white"
                            title={`Test ${opt.title} full-screen`}
                          >
                            <Maximize2 className="h-3 w-3" /> Test Full
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-[#07090e] p-4 pb-24">
            <div
              className={cn(
                "relative overflow-hidden rounded-xl border border-white/10 bg-[#0d1018] shadow-2xl transition-all duration-200",
                frameRatio === "9:16"
                  ? "aspect-[9/16] h-full max-h-full"
                  : "h-full w-full max-w-[1440px]",
              )}
            >
              {view === "opt1" && (
                <Mocap3DStage
                  variant="comedy3d"
                  bodyFraming={bodyFraming}
                  stageSet={stageSet}
                  actionPreset={actionPreset}
                  stageProps={stageProps}
                  stageCast={stageCast}
                  customBgUrl={customBgUrl}
                  onCanvasReady={handleCanvasReady}
                />
              )}
              {view === "opt2" && (
                <Mocap3DStage
                  variant="toon25d"
                  steppedFps={steppedFps}
                  bodyFraming={bodyFraming}
                  stageSet={stageSet}
                  actionPreset={actionPreset}
                  stageProps={stageProps}
                  stageCast={stageCast}
                  customBgUrl={customBgUrl}
                  onCanvasReady={handleCanvasReady}
                />
              )}
              {view === "opt3" && (
                <Style2DPuppet hotkeyFx={puppetFx} onCanvasReady={handleCanvasReady} />
              )}
              {view === "opt4" && (
                <Mocap3DStage
                  variant="directorLot"
                  directorLook={directorLook}
                  directorCam={directorCam}
                  steppedFps={directorLook === "toon" && steppedFps}
                  bodyFraming={bodyFraming}
                  stageSet={stageSet}
                  actionPreset={actionPreset}
                  stageProps={stageProps}
                  stageCast={stageCast}
                  customBgUrl={customBgUrl}
                  onCanvasReady={handleCanvasReady}
                />
              )}

              {activeMeta && (
                <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/70 via-black/25 to-transparent px-5 pb-8 pt-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-sm">
                        <span className="font-mono text-amber-400">{activeMeta.num}.</span>
                        <span className="font-semibold text-white">{activeMeta.title}</span>
                        <span className="text-white/30" aria-hidden="true">·</span>
                        <span className="text-xs text-slate-300">{activeMeta.reference}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-slate-400">{activeMeta.summary}</p>
                    </div>
                    <button
                      onClick={() => setPickedStyle(pickedStyle === activeMeta.id ? null : activeMeta.id)}
                      className={cn(
                        "pointer-events-auto flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-semibold transition",
                        pickedStyle === activeMeta.id
                          ? "bg-amber-500 text-slate-950"
                          : "border border-white/20 bg-[#0d1017]/90 text-white hover:border-amber-400",
                      )}
                    >
                      {pickedStyle === activeMeta.id && <Check className="h-3.5 w-3.5" />}
                      {pickedStyle === activeMeta.id ? "Chosen as My Style" : "Choose This Style"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* COLLAPSIBLE STAGE BUILDER DRAWER: Walk/Actions + Props + Characters & Animals + Custom Photo BG */}
        {builderOpen && (
          <aside className="absolute bottom-24 right-4 top-3 z-40 flex w-80 flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0d1018] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div>
                <h2 className="text-xs font-semibold text-white">Stage, Props, Animals & Actions</h2>
                <p className="text-[11px] text-slate-400">Your live face & lips stay active on every action</p>
              </div>
              <button
                type="button"
                onClick={() => setBuilderOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
              {/* 1. Walk & Character Actions */}
              <section>
                <div className="mb-2 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                  <Footprints className="h-3.5 w-3.5" /> Walk & Actions
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {ACTION_PRESETS.map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => selectAction(a.id)}
                      className={cn(
                        "rounded-md border px-2.5 py-1.5 text-left text-[11px] font-medium transition",
                        actionPreset === a.id
                          ? "border-amber-400 bg-amber-500/20 text-amber-100"
                          : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10 hover:text-white",
                      )}
                    >
                      {a.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* 2. Background Sets & Photo Upload */}
              <section className="border-t border-white/10 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Background Set
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => bgInputRef.current?.click()}
                      className="flex items-center gap-1 rounded border border-white/15 bg-white/[0.05] px-2 py-0.5 text-[10px] font-medium text-slate-200 hover:bg-white/10"
                    >
                      <ImageIcon className="h-3 w-3" /> Photo BG
                    </button>
                    {customBgUrl && (
                      <button
                        type="button"
                        onClick={() => setCustomBgUrl(null)}
                        className="text-[10px] text-amber-300 hover:text-amber-200"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {STAGE_SETS.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setStageSet(s.id)}
                      className={cn(
                        "rounded-md border px-2.5 py-1 text-[11px] font-medium transition",
                        stageSet === s.id
                          ? "border-white/40 bg-white/15 text-white"
                          : "border-white/10 bg-white/[0.03] text-slate-400 hover:text-white",
                      )}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* 3. Add Background Props */}
              <section className="border-t border-white/10 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Add Background Props
                  </span>
                  {stageProps.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStageProps([])}
                      className="text-[10px] text-slate-400 hover:text-red-300"
                    >
                      Clear All
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {PROP_CATALOG.map((p) => (
                    <button
                      key={p.kind}
                      type="button"
                      onClick={() => addProp(p.kind)}
                      className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-slate-200 transition hover:border-amber-400/50 hover:bg-white/10"
                    >
                      <Plus className="h-3 w-3 text-amber-400" /> {p.label}
                    </button>
                  ))}
                </div>

                {stageProps.length > 0 && (
                  <div className="mt-2.5 space-y-1">
                    {stageProps.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-md border border-white/10 bg-black/30 px-2 py-1 text-[11px]"
                      >
                        <span className="capitalize text-slate-200">{item.kind}</span>
                        <div className="flex items-center gap-1">
                          {(["left", "center", "right"] as const).map((sl) => (
                            <button
                              key={sl}
                              type="button"
                              onClick={() =>
                                setStageProps((prev) =>
                                  prev.map((x) => (x.id === item.id ? { ...x, slot: sl } : x)),
                                )
                              }
                              className={cn(
                                "rounded px-1.5 py-0.5 text-[10px] uppercase",
                                item.slot === sl ? "bg-amber-500 font-semibold text-slate-950" : "text-slate-400 hover:text-white",
                              )}
                            >
                              {sl[0]}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setStageProps((prev) => prev.filter((x) => x.id !== item.id))}
                            className="ml-1 text-slate-500 hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 4. Add Other Characters & Animals */}
              <section className="border-t border-white/10 pt-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                    Add Characters & Animals
                  </span>
                  {stageCast.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setStageCast([])}
                      className="text-[10px] text-slate-400 hover:text-red-300"
                    >
                      Clear All
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {CAST_CATALOG.map((c) => (
                    <button
                      key={c.kind}
                      type="button"
                      onClick={() => addCast(c.kind)}
                      className="flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1.5 text-[11px] text-slate-200 transition hover:border-amber-400/50 hover:bg-white/10"
                    >
                      <Plus className="h-3 w-3 text-emerald-400" /> {c.label}
                    </button>
                  ))}
                </div>

                {stageCast.length > 0 && (
                  <div className="mt-2.5 space-y-1">
                    {stageCast.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-md border border-white/10 bg-black/30 px-2 py-1 text-[11px]"
                      >
                        <span className="capitalize text-slate-200">{item.kind}</span>
                        <div className="flex items-center gap-1">
                          {(["left", "right"] as const).map((sl) => (
                            <button
                              key={sl}
                              type="button"
                              onClick={() =>
                                setStageCast((prev) =>
                                  prev.map((x) => (x.id === item.id ? { ...x, slot: sl } : x)),
                                )
                              }
                              className={cn(
                                "rounded px-1.5 py-0.5 text-[10px] uppercase",
                                item.slot === sl ? "bg-emerald-500 font-semibold text-slate-950" : "text-slate-400 hover:text-white",
                              )}
                            >
                              {sl}
                            </button>
                          ))}
                          <button
                            type="button"
                            onClick={() => setStageCast((prev) => prev.filter((x) => x.id !== item.id))}
                            className="ml-1 text-slate-500 hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="mt-3 flex flex-col gap-1.5 border-t border-white/10 pt-3">
                  <button
                    type="button"
                    onClick={() => glbInputRef.current?.click()}
                    className="flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-white/10"
                  >
                    <Upload className="h-3 w-3" />
                    {customGlbName ? `Swap .GLB (${customGlbName.slice(0, 12)})` : "Import Custom .GLB Character"}
                  </button>
                  <button
                    type="button"
                    onClick={openFullSetBuilder}
                    className="flex items-center justify-center gap-1.5 rounded-md border border-white/10 px-2.5 py-1.5 text-[11px] text-slate-400 hover:bg-white/5 hover:text-white"
                  >
                    <Layers className="h-3 w-3" /> Open Full 3D Timeline Studio
                  </button>
                </div>
              </section>
            </div>
          </aside>
        )}

        {/* Live Camera / Uploaded Video PiP WITH Real-Time Face, Lip & Body Skeleton Mesh Overlay */}
        <div
          className={cn(
            "absolute left-4 top-12 z-20 overflow-hidden rounded-lg border border-white/20 bg-[#0b0d14] shadow-2xl transition-all",
            source === "demo"
              ? "pointer-events-none h-0 w-0 opacity-0 border-0"
              : showCameraPip
                ? largePip
                  ? "w-80"
                  : "w-60"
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
              <canvas
                ref={overlayCanvasRef}
                className="pointer-events-none absolute inset-0 h-full w-full"
              />
            )}
          </div>
          {source !== "demo" && (
            <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-white/10 bg-[#0d1017] px-2.5 py-1.5 text-[10px] text-slate-300">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowTrackingMesh((v) => !v)}
                  className={cn("flex items-center gap-0.5 font-medium", showTrackingMesh ? "text-emerald-300" : "text-slate-400 hover:text-white")}
                  title="Toggle face, lip & body tracking overlay"
                >
                  <ScanFace className="h-3 w-3" /> {showTrackingMesh ? "Mesh" : "No Mesh"}
                </button>
                <button
                  type="button"
                  onClick={() => setLowLightBoost(!lowLightBoost)}
                  className={cn("flex items-center gap-0.5 font-medium", lowLightBoost ? "text-amber-300" : "text-slate-400 hover:text-white")}
                  title="Brighten low-quality / dim webcam preview"
                >
                  <Sun className="h-3 w-3" /> Boost
                </button>
                <button
                  type="button"
                  onClick={() => setVoiceLipAssist(!voiceLipAssist)}
                  className={cn("flex items-center gap-0.5 font-medium", voiceLipAssist ? "text-sky-300" : "text-slate-400 hover:text-white")}
                  title="Use microphone voice volume to sharpen lips on low-res webcams"
                >
                  <Mic className="h-3 w-3" /> Voice Lip
                </button>
              </div>
              <div className="flex items-center gap-2">
                {showCameraPip && (
                  <button
                    type="button"
                    onClick={() => setLargePip((v) => !v)}
                    className="text-slate-400 hover:text-white"
                  >
                    {largePip ? "Small" : "Bigger"}
                  </button>
                )}
                {source === "webcam" && (
                  <button
                    type="button"
                    onClick={() => setMirrorCamera(!mirrorCamera)}
                    className="text-slate-400 hover:text-white"
                  >
                    {mirrorCamera ? "Flip" : "Raw"}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowCameraPip((v) => !v)}
                  className="text-amber-400 hover:text-amber-300"
                >
                  {showCameraPip ? "Hide" : "Show"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* COLLAPSIBLE BOTTOM CONTROL DOCK */}
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 bottom-4 z-30 flex flex-col items-center px-4 transition-transform duration-200",
            dockOpen ? "translate-y-0" : "translate-y-[calc(100%-26px)]",
          )}
        >
          <button
            type="button"
            onClick={() => setDockOpen((o) => !o)}
            className="pointer-events-auto mb-1.5 flex items-center gap-1 rounded-md border border-white/15 bg-[#0e111a] px-3 py-1 text-[11px] font-medium text-slate-300 shadow hover:text-white"
            title="Toggle studio controls (H)"
          >
            {dockOpen ? <ChevronDown className="h-3 w-3" /> : <ChevronUp className="h-3 w-3" />}
            {dockOpen ? "Hide Controls" : "Show Controls"}
          </button>

          <div className="pointer-events-auto flex max-w-[min(1220px,96vw)] flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-xl border border-white/12 bg-[#0e111a]/95 px-4 py-2.5 shadow-2xl">
            {/* Style Switcher Tabs */}
            <div className="flex items-center gap-1 rounded-lg bg-black/40 p-1">
              <button
                type="button"
                onClick={() => setView("all")}
                className={cn(
                  "whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition",
                  view === "all" ? "bg-amber-500 text-slate-950 font-semibold" : "text-slate-400 hover:text-white",
                )}
              >
                All 4
              </button>
              {STYLE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setView(opt.id)}
                  className={cn(
                    "whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition",
                    view === opt.id ? "bg-amber-500 text-slate-950 font-semibold" : "text-slate-400 hover:text-white",
                  )}
                >
                  {opt.num}. {opt.title}
                </button>
              ))}
            </div>

            {/* Quick Walk & Action Triggers (face remains 100% live!) */}
            {view !== "opt3" && (
              <div className="flex items-center gap-1 rounded-lg bg-black/40 p-1">
                {ACTION_PRESETS.slice(0, 5).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => selectAction(a.id)}
                    className={cn(
                      "whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition",
                      actionPreset === a.id ? "bg-amber-500/25 text-amber-200" : "text-slate-400 hover:text-white",
                    )}
                  >
                    {a.label}
                  </button>
                ))}
              </div>
            )}

            {/* Half-Body & Hands vs Full-Body Framing Toggle */}
            <div className="flex items-center gap-1 rounded-lg bg-black/40 p-1">
              <button
                type="button"
                onClick={() => setBodyFraming("half")}
                className={cn(
                  "flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition",
                  bodyFraming === "half" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                )}
                title="Best for webcam desk comedy & YouTube Shorts (face + hands)"
              >
                <User className="h-3 w-3" /> Half Body
              </button>
              <button
                type="button"
                onClick={() => setBodyFraming("full")}
                className={cn(
                  "flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition",
                  bodyFraming === "full" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                )}
                title="See legs walking, props, and animals head-to-toe"
              >
                Full Body
              </button>
            </div>

            {/* Demo Acting Moods */}
            {source === "demo" && (
              <div className="flex items-center gap-1 rounded-lg bg-black/40 p-1">
                {DEMO_MOODS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDemoMood(m.id)}
                    className={cn(
                      "whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition",
                      demoMood === m.id ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                    )}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            )}

            {/* Facial Exaggeration Slider */}
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <span className="whitespace-nowrap text-[11px] text-slate-400">Face Punch</span>
              <input
                type="range"
                min={0.7}
                max={2.2}
                step={0.05}
                value={exaggeration}
                onChange={(e) => setExaggeration(parseFloat(e.target.value))}
                className="w-20 accent-amber-500"
              />
              <span className="w-8 font-mono text-[11px] tabular-nums text-slate-300">
                {exaggeration.toFixed(1)}×
              </span>
            </label>

            {/* Style-Specific Controls */}
            {(view === "all" || view === "opt2" || (view === "opt4" && directorLook === "toon")) && (
              <button
                type="button"
                onClick={() => setSteppedFps((v) => !v)}
                className={cn(
                  "flex items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1 text-[11px] font-medium transition",
                  steppedFps
                    ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                    : "border-white/10 text-slate-400 hover:text-white",
                )}
              >
                <Sparkles className="h-3 w-3" /> {steppedFps ? "12fps On-Twos" : "60fps Smooth"}
              </button>
            )}

            {view === "opt3" && (
              <div className="flex items-center gap-1 rounded-lg bg-black/40 p-1">
                {PUPPET_FX.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setPuppetFx(f.id)}
                    className={cn(
                      "whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition",
                      puppetFx === f.id ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                    )}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}

            {view === "opt4" && (
              <>
                <div className="flex items-center gap-1 rounded-lg bg-black/40 p-1">
                  <button
                    type="button"
                    onClick={() => setDirectorLook("pbr")}
                    className={cn(
                      "whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition",
                      directorLook === "pbr" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                    )}
                  >
                    Clean 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setDirectorLook("toon")}
                    className={cn(
                      "whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition",
                      directorLook === "toon" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                    )}
                  >
                    Toon Ink
                  </button>
                </div>

                <div className="flex items-center gap-1 rounded-lg bg-black/40 p-1">
                  {DIRECTOR_CAMS.map((c, idx) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setDirectorCam(c.id)}
                      className={cn(
                        "whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition",
                        directorCam === c.id ? "bg-amber-500 text-slate-950 font-semibold" : "text-slate-400 hover:text-white",
                      )}
                      title={`Shortcut ${idx + 1}`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </>
            )}

            {view !== "all" && (
              <div className="flex items-center gap-2">
                <div className="flex items-center gap-0.5 rounded-lg bg-black/40 p-1">
                  <button
                    type="button"
                    onClick={() => setFrameRatio("9:16")}
                    className={cn(
                      "flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition",
                      frameRatio === "9:16" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                    )}
                  >
                    <Smartphone className="h-3 w-3" /> 9:16 Shorts
                  </button>
                  <button
                    type="button"
                    onClick={() => setFrameRatio("16:9")}
                    className={cn(
                      "flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition",
                      frameRatio === "16:9" ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                    )}
                  >
                    <Film className="h-3 w-3" /> 16:9 Film
                  </button>
                </div>

                <button
                  type="button"
                  onClick={toggleRecording}
                  className={cn(
                    "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition",
                    recording
                      ? "bg-red-600 text-white hover:bg-red-500"
                      : "bg-white text-slate-950 hover:bg-slate-200",
                  )}
                >
                  {recording ? (
                    <>
                      <Circle className="h-3 w-3 fill-white" /> Stop & Save
                    </>
                  ) : (
                    <>
                      <Download className="h-3.5 w-3.5" /> Record Take
                    </>
                  )}
                </button>
              </div>
            )}

            {recMessage && (
              <span className="whitespace-nowrap text-[11px] font-medium text-amber-300">
                {recMessage}
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
