import { useEffect, useState } from "react";
import {
  Box,
  Camera,
  Circle,
  Clapperboard,
  Download,
  Film,
  Image as ImageIcon,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Scissors,
  Sparkles,
  Tv,
  Undo2,
  Video,
} from "lucide-react";
import { useStore } from "../store";
import { usePlayback } from "../playback";
import { recordVideo, saveThumbnail } from "../lib/exporter";
import { useSandbox } from "../sandbox/sandboxStore";
import { toggleSandboxRec } from "../sandbox/recorder";
import { useStudio2d } from "../twod/store2d";
import { exportStage2D } from "../twod/recorder2d";
import { useAutoDraft, exportAutoDraftVideo } from "../autodraft/autodraftStore";
import { useStudioPro2D, exportStudio2DVideo } from "../studio2d/studioStore";
import { useStudioDirector } from "../mocaplab/studioDirectorStore";
import { cn } from "../utils/cn";
import type { Aspect } from "../lib/types";
import { SecondScreenModal } from "../sync/SecondScreenModal";
import { roomSync } from "../sync/roomSync";

const ASPECTS: { id: Aspect; label: string; hint: string }[] = [
  { id: "16:9", label: "16:9", hint: "YouTube landscape" },
  { id: "9:16", label: "9:16", hint: "Shorts / Reels / TikTok" },
  { id: "1:1", label: "1:1", hint: "Square post" },
];

const PRESETS = [
  { id: "wide", label: "Wide" },
  { id: "close", label: "Close-up" },
  { id: "low", label: "Low angle" },
  { id: "side", label: "Side" },
  { id: "top", label: "Top-down" },
  { id: "follow", label: "Follow" },
];

const SB_CAMS = [
  { id: "chase", label: "Third person (gaming)" },
  { id: "free", label: "Fly (free camera)" },
  { id: "wide", label: "Wide" },
  { id: "close", label: "Close-up" },
  { id: "side", label: "Side" },
  { id: "top", label: "Top-down" },
];

export function Header() {
  const mode = useStore((s) => s.mode);
  const setMode = useStore((s) => s.setMode);
  const aspect = useStore((s) => s.aspect);
  const setAspect = useStore((s) => s.setAspect);
  const projectName = useStore((s) => s.projectName);
  const setProjectName = useStore((s) => s.setProjectName);
  const setCamPreset = useStore((s) => s.setCamPreset);
  const gizmo = useStore((s) => s.gizmo);
  const setGizmo = useStore((s) => s.setGizmo);
  const undo = useStore((s) => s.undo);
  const hasHistory = useStore((s) => s.history.length > 0);
  const resetProject = useStore((s) => s.resetProject);
  const recState = usePlayback((s) => s.rec);
  const recLabel = usePlayback((s) => s.recLabel);

  const sbPlay = useSandbox((s) => s.play);
  const setSbPlay = useSandbox((s) => s.setPlay);
  const sbGizmo = useSandbox((s) => s.gizmo);
  const setSbGizmo = useSandbox((s) => s.setGizmo);
  const sbRec = useSandbox((s) => s.recState);
  const sbRecLabel = useSandbox((s) => s.recLabel);
  const sbUndo = useSandbox((s) => s.undo);
  const sbHasHistory = useSandbox((s) => s.history.length > 0);
  const sbReset = useSandbox((s) => s.resetSandbox);
  const setSbCam = useSandbox((s) => s.setSbCam);

  const aspect2d = useStudio2d((s) => s.aspect);
  const setAspect2d = useStudio2d((s) => s.setAspect);
  const playing2d = useStudio2d((s) => s.playing);
  const setPlaying2d = useStudio2d((s) => s.setPlaying);
  const rec2d = useStudio2d((s) => s.rec);
  const rec2dLabel = useStudio2d((s) => s.recLabel);
  const reset2d = useStudio2d((s) => s.reset);

  const aspectAd = useAutoDraft((s) => s.aspect);
  const setAspectAd = useAutoDraft((s) => s.setAspect);
  const playingAd = useAutoDraft((s) => s.playing);
  const setPlayingAd = useAutoDraft((s) => s.setPlaying);
  const recAd = useAutoDraft((s) => s.rec);
  const recAdLabel = useAutoDraft((s) => s.recLabel);
  const resetAd = useAutoDraft((s) => s.reset);

  const aspectSt2 = useStudioPro2D((s) => s.aspect);
  const setAspectSt2 = useStudioPro2D((s) => s.setAspect);
  const playingSt2 = useStudioPro2D((s) => s.playing);
  const setPlayingSt2 = useStudioPro2D((s) => s.setPlaying);
  const recSt2 = useStudioPro2D((s) => s.rec);
  const recSt2Label = useStudioPro2D((s) => s.recLabel);
  const resetSt2 = useStudioPro2D((s) => s.reset);

  const takesCount = useStudioDirector((s) => s.takes.length);

  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [secondScreenOpen, setSecondScreenOpen] = useState(false);
  const [roomInfo, setRoomInfo] = useState<{ room: string | null; peerCount: number }>({
    room: roomSync.getRoomCode(),
    peerCount: roomSync.getPeerCount(),
  });

  useEffect(() => {
    return roomSync.subscribe((st) => setRoomInfo({ room: st.room, peerCount: st.peerCount }));
  }, []);

  useEffect(() => {
    setConfirmReset(false);
  }, [mode]);

  useEffect(() => {
    if (!confirmReset) return;
    const t = window.setTimeout(() => setConfirmReset(false), 3500);
    return () => window.clearTimeout(t);
  }, [confirmReset]);

  const handleTwoStepReset = (fn: () => void) => {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    setConfirmReset(false);
    fn();
  };

  const isFilm = mode === "film";
  const isSb = mode === "sandbox";
  const is2d = mode === "2d";
  const isAutoDraft = mode === "autodraft";
  const isStudio2d = mode === "studio2d";
  const isLiveMode = mode === "live3d" || mode === "live2d" || mode === "editor" || mode === "mocaplab";

  const modeBtn = (
    id: typeof mode,
    label: string,
    Icon: typeof Clapperboard,
    activeCls: string,
    badge?: number,
  ) => (
    <button
      onClick={() => setMode(id)}
      className={cn(
        "flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition",
        mode === id ? activeCls : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-100",
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      <span>{label}</span>
      {badge !== undefined && badge > 0 && (
        <span
          className={cn(
            "ml-0.5 rounded px-1 text-[10px] font-bold leading-4",
            mode === id ? "bg-black/25 text-current" : "bg-amber-500/20 text-amber-300",
          )}
        >
          {badge}
        </span>
      )}
    </button>
  );

  const currentAspect = isStudio2d ? aspectSt2 : isAutoDraft ? aspectAd : is2d ? aspect2d : aspect;
  const pickAspect = (a: Aspect) =>
    isStudio2d ? setAspectSt2(a) : isAutoDraft ? setAspectAd(a) : is2d ? setAspect2d(a) : setAspect(a);

  return (
    <header className="flex h-14 shrink-0 items-center gap-2 overflow-x-auto border-b border-white/5 bg-[#0b0d13] px-3">
      {/* Brand */}
      <div className="flex shrink-0 items-center gap-2 pr-1">
        <img
          src="/icons/icon-192.png"
          alt="PixelStage"
          className="h-8 w-8 rounded-lg object-contain shadow-lg shadow-cyan-900/30"
        />
        <div className="leading-tight">
          <div className="text-sm font-extrabold tracking-tight text-white">PixelStage</div>
          <div className="text-[9px] uppercase tracking-[0.2em] text-slate-500">Studio</div>
        </div>
      </div>

      {/* Original 5 Animation Studios (Restored Intact) */}
      <div className="flex shrink-0 rounded-lg border border-white/10 bg-black/30 p-0.5">
        {modeBtn("film", "Film · 3D", Clapperboard, "bg-cyan-500 text-black")}
        {modeBtn("sandbox", "Sandbox · 3D", Box, "bg-[#e87d0d] text-black")}
        {modeBtn("2d", "2D · flat", Pencil, "bg-fuchsia-500 text-black")}
        {modeBtn("autodraft", "AutoDraft · 2D", Sparkles, "bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white")}
        {modeBtn("studio2d", "Studio · 2D", Film, "bg-gradient-to-r from-amber-400 to-orange-500 text-black font-bold")}
      </div>

      {/* Separate Live Mocap (2 Styles) + Video Editor + 4-Style Lab */}
      <div className="flex shrink-0 items-center gap-0.5 rounded-lg border border-amber-400/30 bg-amber-500/[0.06] p-0.5">
        {modeBtn("live3d", "Live 3D", Video, "bg-amber-500 text-slate-950 font-bold")}
        {modeBtn("live2d", "Live 2D", Camera, "bg-amber-500 text-slate-950 font-bold")}
        {modeBtn("editor", "Video Editor", Scissors, "bg-emerald-400 text-slate-950 font-bold", takesCount)}
        {modeBtn("mocaplab", "4-Style Lab", Sparkles, "bg-white/20 text-white")}
      </div>

      {isFilm && (
        <input
          value={projectName}
          onChange={(e) => setProjectName(e.target.value)}
          className="w-32 shrink-0 rounded-md border border-transparent bg-white/[0.03] px-2 py-1 text-xs text-slate-200 outline-none hover:border-white/10 focus:border-cyan-500/60"
          title="Project name (used for exported files)"
        />
      )}

      {!isLiveMode && (
        <div className="flex shrink-0 rounded-lg border border-white/10 bg-black/30 p-0.5">
          {ASPECTS.map((a) => (
            <button
              key={a.id}
              title={a.hint}
              onClick={() => pickAspect(a.id)}
              className={cn(
                "rounded-md px-2 py-1.5 text-[11px] font-semibold transition",
                currentAspect === a.id ? "bg-white/15 text-white" : "text-slate-500 hover:text-slate-200",
              )}
            >
              {a.label}
            </button>
          ))}
        </div>
      )}

      {!isLiveMode && (
        <button
          onClick={() => setSecondScreenOpen(true)}
          title="Connect two devices with Smart Room Code (Controller + Full Screen TV/iPad)"
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold shadow-sm transition",
            roomInfo.room
              ? "border-emerald-400/60 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
              : "border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25",
          )}
        >
          <Tv className={cn("h-3.5 w-3.5", roomInfo.room ? "text-emerald-400" : "text-cyan-400")} />
          <span>{roomInfo.room ? `Room #${roomInfo.room}` : "Room"}</span>
        </button>
      )}

      {isFilm && (
        <div className="flex shrink-0 items-center gap-1.5">
          <select
            onChange={(e) => {
              if (e.target.value) setCamPreset(e.target.value);
              e.target.value = "";
            }}
            defaultValue=""
            className="rounded-lg border border-white/10 bg-[#11131a] px-2 py-1.5 text-[11px] text-slate-200 outline-none"
            title="Camera shot presets"
          >
            <option value="">Camera shot…</option>
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#11131a] p-0.5">
            <button
              onClick={() => setGizmo("translate")}
              className={cn(
                "flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition",
                gizmo === "translate" ? "bg-cyan-500 text-black shadow" : "text-slate-400 hover:text-white",
              )}
              title="Move / Grab (G)"
            >
              Move
            </button>
            <button
              onClick={() => setGizmo("rotate")}
              className={cn(
                "flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition",
                gizmo === "rotate" ? "bg-cyan-500 text-black shadow" : "text-slate-400 hover:text-white",
              )}
              title="Rotate (R)"
            >
              Rotate
            </button>
            <button
              onClick={() => setGizmo("scale")}
              className={cn(
                "flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition",
                gizmo === "scale" ? "bg-cyan-500 text-black shadow" : "text-slate-400 hover:text-white",
              )}
              title="Scale (S)"
            >
              Scale
            </button>
          </div>
        </div>
      )}

      {isSb && (
        <div className="flex items-center gap-1.5">
          <select
            onChange={(e) => {
              if (e.target.value) setSbCam(e.target.value);
              e.target.value = "";
            }}
            defaultValue=""
            className="rounded-lg border border-white/10 bg-[#11131a] px-2 py-1.5 text-[11px] text-slate-200 outline-none"
            title="Camera angles"
          >
            <option value="">Camera angle…</option>
            {SB_CAMS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-[#11131a] p-0.5">
            <button
              onClick={() => setSbGizmo("translate")}
              className={cn(
                "flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition",
                sbGizmo === "translate" ? "bg-[#e87d0d] text-black shadow" : "text-slate-400 hover:text-white",
              )}
              title="Sandbox Move (G)"
            >
              Move
            </button>
            <button
              onClick={() => setSbGizmo("rotate")}
              className={cn(
                "flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition",
                sbGizmo === "rotate" ? "bg-[#e87d0d] text-black shadow" : "text-slate-400 hover:text-white",
              )}
              title="Sandbox Rotate (R)"
            >
              Rotate
            </button>
            <button
              onClick={() => setSbGizmo("scale")}
              className={cn(
                "flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition",
                sbGizmo === "scale" ? "bg-[#e87d0d] text-black shadow" : "text-slate-400 hover:text-white",
              )}
              title="Sandbox Scale (S)"
            >
              Scale
            </button>
          </div>
          <button
            onClick={() => setSbPlay(!sbPlay)}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
              sbPlay ? "bg-emerald-400 text-black hover:bg-emerald-300" : "bg-white/10 text-white hover:bg-white/15",
            )}
            title="Play / Edit (P)"
          >
            {sbPlay ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {sbPlay ? "Stop play" : "Play"}
          </button>
        </div>
      )}

      {is2d && (
        <button
          onClick={() => setPlaying2d(!playing2d)}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
            playing2d ? "bg-emerald-400 text-black hover:bg-emerald-300" : "bg-white/10 text-white hover:bg-white/15",
          )}
          title="Play / pause (Space)"
        >
          {playing2d ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {playing2d ? "Pause" : "Play"}
        </button>
      )}

      {isAutoDraft && (
        <button
          onClick={() => setPlayingAd(!playingAd)}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
            playingAd
              ? "bg-emerald-400 text-black hover:bg-emerald-300"
              : "border border-violet-400/50 bg-gradient-to-r from-violet-500/30 to-fuchsia-500/30 text-white hover:brightness-110",
          )}
          title="Play / pause AutoDraft (Space)"
        >
          {playingAd ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {playingAd ? "Pause" : "Play"}
        </button>
      )}

      {isStudio2d && (
        <button
          onClick={() => setPlayingSt2(!playingSt2)}
          className={cn(
            "flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition",
            playingSt2
              ? "bg-emerald-400 text-black hover:bg-emerald-300"
              : "border border-amber-400/50 bg-gradient-to-r from-amber-400/25 to-orange-500/25 text-amber-100 hover:brightness-110",
          )}
          title="Play / pause Studio 2D (Space)"
        >
          {playingSt2 ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {playingSt2 ? "Pause" : "Play"}
        </button>
      )}

      {/* Right Utility & Export Controls */}
      <div className="ml-auto flex shrink-0 items-center gap-2">
        {isFilm && recState === "recording" && (
          <span className="flex items-center gap-1.5 rounded-md bg-red-500/15 px-2 py-1 text-[11px] font-semibold text-red-300">
            <Circle className="h-2.5 w-2.5 fill-red-500 text-red-500" /> {recLabel}
          </span>
        )}
        {isFilm && recState === "done" && <span className="text-[11px] font-semibold text-emerald-300">{recLabel}</span>}
        {isSb && sbRec !== "idle" && (
          <span className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold", sbRec === "recording" ? "bg-red-500/15 text-red-300" : "text-emerald-300")}>
            {sbRec === "recording" && <Circle className="h-2.5 w-2.5 fill-red-500 text-red-500" />} {sbRecLabel}
          </span>
        )}
        {is2d && rec2d !== "idle" && (
          <span className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold", rec2d === "recording" ? "bg-red-500/15 text-red-300" : "text-emerald-300")}>
            {rec2d === "recording" && <Circle className="h-2.5 w-2.5 fill-red-500 text-red-500" />} {rec2dLabel}
          </span>
        )}
        {isAutoDraft && recAd !== "idle" && (
          <span className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold", recAd === "recording" ? "bg-red-500/15 text-red-300" : "text-emerald-300")}>
            {recAd === "recording" && <Circle className="h-2.5 w-2.5 fill-red-500 text-red-500" />} {recAdLabel}
          </span>
        )}
        {isStudio2d && recSt2 !== "idle" && (
          <span className={cn("flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold", recSt2 === "recording" ? "bg-red-500/15 text-red-300" : "text-emerald-300")}>
            {recSt2 === "recording" && <Circle className="h-2.5 w-2.5 fill-red-500 text-red-500" />} {recSt2Label}
          </span>
        )}
        {error && <span className="max-w-xs truncate text-[11px] text-red-300">{error}</span>}

        {isFilm && (
          <>
            <button onClick={undo} disabled={!hasHistory} title="Undo (Ctrl+Z)" className="shrink-0 rounded-md p-2 text-slate-400 hover:bg-white/10 hover:text-slate-100 disabled:opacity-30">
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              onClick={() => {
                const err = saveThumbnail(projectName);
                if (err) setError(err);
              }}
              title="Save thumbnail (PNG)"
              className="flex shrink-0 items-center gap-1.5 rounded-md bg-white/5 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            >
              <ImageIcon className="h-3.5 w-3.5" /> Thumbnail
            </button>
            <button
              onClick={() => handleTwoStepReset(resetProject)}
              title="Reset film project"
              className={cn(
                "flex items-center gap-1 rounded-md px-2 py-2 text-[11px] font-bold transition",
                confirmReset
                  ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50"
                  : "text-slate-500 hover:bg-white/10 hover:text-slate-200",
              )}
            >
              <RotateCcw className="h-4 w-4" />
              {confirmReset && <span>Confirm?</span>}
            </button>
            <button
              onClick={() => {
                setError(null);
                const err = recordVideo(projectName);
                if (err) setError(err);
              }}
              disabled={recState === "recording"}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-red-500 to-rose-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-red-900/30 transition hover:brightness-110 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Export video
            </button>
          </>
        )}

        {isSb && (
          <>
            <button onClick={sbUndo} disabled={!sbHasHistory} title="Undo (Ctrl+Z)" className="rounded-md p-2 text-slate-400 hover:bg-white/10 hover:text-slate-100 disabled:opacity-30">
              <Undo2 className="h-4 w-4" />
            </button>
            <button
              onClick={() => handleTwoStepReset(sbReset)}
              title="Reset sandbox"
              className={cn(
                "flex items-center gap-1 rounded-md px-2 py-2 text-[11px] font-bold transition",
                confirmReset
                  ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50"
                  : "text-slate-500 hover:bg-white/10 hover:text-slate-200",
              )}
            >
              <RotateCcw className="h-4 w-4" />
              {confirmReset && <span>Confirm?</span>}
            </button>
            <button
              onClick={() => {
                setError(null);
                const err = toggleSandboxRec(projectName);
                if (err) setError(err);
              }}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold text-white shadow-lg transition hover:brightness-110",
                sbRec === "recording" ? "bg-red-700" : "bg-gradient-to-r from-red-500 to-rose-600 shadow-red-900/30",
              )}
            >
              <Circle className="h-3 w-3 fill-white text-white" /> {sbRec === "recording" ? "Stop recording" : "Record gameplay"}
            </button>
          </>
        )}

        {is2d && (
          <>
            <button
              onClick={() => handleTwoStepReset(reset2d)}
              title="Reset 2D project"
              className={cn(
                "flex items-center gap-1 rounded-md px-2 py-2 text-[11px] font-bold transition",
                confirmReset
                  ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50"
                  : "text-slate-500 hover:bg-white/10 hover:text-slate-200",
              )}
            >
              <RotateCcw className="h-4 w-4" />
              {confirmReset && <span>Confirm?</span>}
            </button>
            <button
              onClick={() => {
                setError(null);
                const err = exportStage2D(projectName);
                if (err) setError(err);
              }}
              disabled={rec2d === "recording"}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-fuchsia-500 to-violet-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-fuchsia-900/30 transition hover:brightness-110 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Export 2D video
            </button>
          </>
        )}

        {isAutoDraft && (
          <>
            <button
              onClick={() => handleTwoStepReset(resetAd)}
              title="Reset AutoDraft project"
              className={cn(
                "flex items-center gap-1 rounded-md px-2 py-2 text-[11px] font-bold transition",
                confirmReset
                  ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50"
                  : "text-slate-500 hover:bg-white/10 hover:text-slate-200",
              )}
            >
              <RotateCcw className="h-4 w-4" />
              {confirmReset && <span>Confirm?</span>}
            </button>
            <button
              onClick={() => {
                setError(null);
                const err = exportAutoDraftVideo(projectName);
                if (err) setError(err);
              }}
              disabled={recAd === "recording"}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-500 to-fuchsia-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-violet-900/30 transition hover:brightness-110 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Export AutoDraft video
            </button>
          </>
        )}

        {isStudio2d && (
          <>
            <button
              onClick={() => handleTwoStepReset(resetSt2)}
              title="Reset Studio 2D project"
              className={cn(
                "flex items-center gap-1 rounded-md px-2 py-2 text-[11px] font-bold transition",
                confirmReset
                  ? "bg-amber-500/20 text-amber-300 ring-1 ring-amber-400/50"
                  : "text-slate-500 hover:bg-white/10 hover:text-slate-200",
              )}
            >
              <RotateCcw className="h-4 w-4" />
              {confirmReset && <span>Confirm?</span>}
            </button>
            <button
              onClick={() => {
                setError(null);
                const err = exportStudio2DVideo(projectName);
                if (err) setError(err);
              }}
              disabled={recSt2 === "recording"}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-2 text-xs font-bold text-black shadow-lg shadow-amber-900/30 transition hover:brightness-110 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Export Studio 2D
            </button>
          </>
        )}
      </div>
      {secondScreenOpen && <SecondScreenModal onClose={() => setSecondScreenOpen(false)} />}
    </header>
  );
}
