import React, { useRef } from "react";
import { Camera, Copy, Pause, Play, Plus, Repeat, RotateCcw, Trash2 } from "lucide-react";
import {
  liveDirectorTimeline,
  useStudioDirector,
  type DirectorActionClip,
  type DirectorCameraClip,
} from "./studioDirectorStore";
import type { DirectorCameraId } from "./Mocap3DStage";
import type { ActionPreset } from "./stageExtras";
import { cn } from "../utils/cn";

export const DIRECTOR_ACTION_OPTIONS: { id: ActionPreset; label: string }[] = [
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

const CAMERA_OPTIONS: { id: DirectorCameraId; label: string }[] = [
  { id: "face", label: "Face Close" },
  { id: "closeup", label: "Chest Close" },
  { id: "ots", label: "Over-Shoulder" },
  { id: "wide", label: "Wide Cast" },
  { id: "hero", label: "Low Hero" },
  { id: "drone", label: "High Drone" },
  { id: "side", label: "Side Cut" },
  { id: "orbit360", label: "360° Orbit" },
];

export interface DirectorTimelineActor {
  slotId: string;
  name: string;
  color: string;
  currentAction: ActionPreset;
}

export const DirectorTimelineDock: React.FC<{ actors: DirectorTimelineActor[] }> = ({
  actors,
}) => {
  const actionClips = useStudioDirector((s) => s.actionClips);
  const cameraClips = useStudioDirector((s) => s.cameraClips);
  const timelineDuration = useStudioDirector((s) => s.timelineDuration);
  const timelinePlaying = useStudioDirector((s) => s.timelinePlaying);
  const timelineTime = useStudioDirector((s) => s.timelineTime);
  const timelineLoop = useStudioDirector((s) => s.timelineLoop);
  const selectedClipId = useStudioDirector((s) => s.selectedClipId);
  const selectedCamClipId = useStudioDirector((s) => s.selectedCamClipId);
  const activeActorSlotId = useStudioDirector((s) => s.activeActorSlotId);

  const addActionClip = useStudioDirector((s) => s.addActionClip);
  const updateActionClip = useStudioDirector((s) => s.updateActionClip);
  const deleteActionClip = useStudioDirector((s) => s.deleteActionClip);
  const clearActionClips = useStudioDirector((s) => s.clearActionClips);
  const selectActionClip = useStudioDirector((s) => s.selectActionClip);

  const updateCameraClip = useStudioDirector((s) => s.updateCameraClip);
  const deleteCameraClip = useStudioDirector((s) => s.deleteCameraClip);
  const selectCameraClip = useStudioDirector((s) => s.selectCameraClip);

  const setTimelinePlaying = useStudioDirector((s) => s.setTimelinePlaying);
  const setTimelineTime = useStudioDirector((s) => s.setTimelineTime);
  const setTimelineDuration = useStudioDirector((s) => s.setTimelineDuration);
  const setTimelineLoop = useStudioDirector((s) => s.setTimelineLoop);
  const setActiveActorSlot = useStudioDirector((s) => s.setActiveActorSlot);

  const lanesRef = useRef<HTMLDivElement | null>(null);
  const dragInfoRef = useRef<{
    track: "action" | "camera";
    kind: "move" | "resize";
    clipId: string;
    startClientX: number;
    origStart: number;
    origDur: number;
  } | null>(null);

  const selectedClip: DirectorActionClip | null =
    actionClips.find((c) => c.id === selectedClipId) ?? null;
  const selectedCamClip: DirectorCameraClip | null =
    cameraClips.find((c) => c.id === selectedCamClipId) ?? null;

  const activeActor = actors.find((a) => a.slotId === activeActorSlotId) ?? actors[0];

  const scrubAtPointer = (clientX: number) => {
    const el = lanesRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    setTimelinePlaying(false);
    setTimelineTime(Math.round(frac * timelineDuration * 10) / 10);
  };

  const onActionClipPointerDown = (
    e: React.PointerEvent,
    clip: DirectorActionClip,
    kind: "move" | "resize",
  ) => {
    e.stopPropagation();
    selectActionClip(clip.id);
    setActiveActorSlot(clip.slotId);
    setTimelinePlaying(false);
    setTimelineTime(clip.startSec);
    startDrag("action", kind, clip.id, e.clientX, clip.startSec, clip.durationSec);
  };

  const onCamClipPointerDown = (
    e: React.PointerEvent,
    clip: DirectorCameraClip,
    kind: "move" | "resize",
  ) => {
    e.stopPropagation();
    selectCameraClip(clip.id);
    setTimelinePlaying(false);
    setTimelineTime(clip.startSec);
    startDrag("camera", kind, clip.id, e.clientX, clip.startSec, clip.durationSec);
  };

  const startDrag = (
    track: "action" | "camera",
    kind: "move" | "resize",
    clipId: string,
    startClientX: number,
    origStart: number,
    origDur: number,
  ) => {
    dragInfoRef.current = { track, kind, clipId, startClientX, origStart, origDur };
    const onMove = (ev: PointerEvent) => {
      const d = dragInfoRef.current;
      const el = lanesRef.current;
      if (!d || !el) return;
      const rect = el.getBoundingClientRect();
      const dtSec = ((ev.clientX - d.startClientX) / Math.max(1, rect.width)) * timelineDuration;
      if (d.kind === "move") {
        const nextStart = Math.max(
          0,
          Math.min(timelineDuration - 0.5, Math.round((d.origStart + dtSec) * 10) / 10),
        );
        if (d.track === "action") updateActionClip(d.clipId, { startSec: nextStart });
        else updateCameraClip(d.clipId, { startSec: nextStart });
        setTimelineTime(nextStart);
      } else {
        const nextDur = Math.max(0.5, Math.round((d.origDur + dtSec) * 10) / 10);
        if (d.track === "action") updateActionClip(d.clipId, { durationSec: nextDur });
        else updateCameraClip(d.clipId, { durationSec: nextDur });
      }
    };
    const onUp = () => {
      dragInfoRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const playheadPct = `${Math.min(100, (timelineTime / Math.max(1, timelineDuration)) * 100)}%`;

  return (
    <div className="w-full max-w-[min(1260px,98vw)] rounded-xl border border-white/10 bg-[#0d111a] p-2 text-[11px] text-slate-200 shadow-inner">
      {/* Top Timeline Transport & Selected Clip / Camera Inspector */}
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              liveDirectorTimeline.loop = timelineLoop;
              liveDirectorTimeline.duration = timelineDuration;
              setTimelinePlaying(!timelinePlaying);
            }}
            className="flex h-7 items-center gap-1 rounded-md bg-amber-500 px-2.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 cursor-pointer"
            title="Play all character actions & camera angles along the timeline"
          >
            {timelinePlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{timelinePlaying ? "Pause" : "Play Timeline"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setTimelinePlaying(false);
              setTimelineTime(0);
            }}
            className="flex h-7 w-7 items-center justify-center rounded-md border border-white/10 bg-black/40 text-slate-300 hover:bg-white/10 cursor-pointer"
            title="Rewind to 0:00"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setTimelineLoop(!timelineLoop)}
            className={cn(
              "flex h-7 items-center gap-1 rounded-md border px-2 text-[10px] font-semibold cursor-pointer",
              timelineLoop
                ? "border-sky-400/50 bg-sky-500/15 text-sky-200"
                : "border-white/10 bg-black/30 text-slate-400",
            )}
            title="Toggle Loop Playback"
          >
            <Repeat className="h-3 w-3" /> Loop
          </button>

          <span className="font-mono text-[11px] font-bold text-amber-300 px-1.5">
            {timelineTime.toFixed(1)}s / {timelineDuration}s
          </span>

          <select
            value={timelineDuration}
            onChange={(e) => setTimelineDuration(Number(e.target.value))}
            className="h-7 rounded-md border border-white/10 bg-black/40 px-1.5 text-[10px] text-slate-300 cursor-pointer"
            title="Timeline total duration"
          >
            <option value={12}>12s</option>
            <option value={16}>16s</option>
            <option value={24}>24s</option>
            <option value={30}>30s</option>
            <option value={60}>60s</option>
          </select>

          {activeActor && (
            <button
              type="button"
              onClick={() =>
                addActionClip(
                  activeActor.slotId,
                  activeActor.currentAction === "live" ? "explain" : activeActor.currentAction,
                  timelineTime,
                  3.0,
                )
              }
              className="flex h-7 items-center gap-1 rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
              title={`Add Action Clip to ${activeActor.name} at ${timelineTime.toFixed(1)}s`}
            >
              <Plus className="h-3.5 w-3.5" /> + Add Action ({activeActor.name} @ {timelineTime.toFixed(1)}s)
            </button>
          )}
        </div>

        {/* Selected Clip OR Selected Camera Keyframe Editor */}
        {selectedClip ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2 py-0.5">
            <span className="text-[10px] font-bold text-amber-300 uppercase">Clip:</span>
            <select
              value={selectedClip.action}
              onChange={(e) =>
                updateActionClip(selectedClip.id, { action: e.target.value as ActionPreset })
              }
              className="rounded bg-[#141925] border border-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
            >
              {DIRECTOR_ACTION_OPTIONS.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.label}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1 text-[10px] text-slate-300">
              Start
              <input
                type="number"
                step={0.5}
                min={0}
                max={timelineDuration}
                value={selectedClip.startSec}
                onChange={(e) =>
                  updateActionClip(selectedClip.id, {
                    startSec: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-12 rounded bg-black/50 border border-white/15 px-1 py-0.5 text-[10px] font-mono text-white"
              />
            </label>
            <label className="flex items-center gap-1 text-[10px] text-slate-300">
              Dur
              <input
                type="number"
                step={0.5}
                min={0.5}
                max={60}
                value={selectedClip.durationSec}
                onChange={(e) =>
                  updateActionClip(selectedClip.id, {
                    durationSec: Math.max(0.5, Number(e.target.value) || 1),
                  })
                }
                className="w-12 rounded bg-black/50 border border-white/15 px-1 py-0.5 text-[10px] font-mono text-white"
              />
            </label>
            <button
              type="button"
              onClick={() =>
                addActionClip(
                  selectedClip.slotId,
                  selectedClip.action,
                  selectedClip.startSec + selectedClip.durationSec,
                  selectedClip.durationSec,
                )
              }
              className="rounded p-1 text-sky-300 hover:bg-white/10 cursor-pointer"
              title="Duplicate clip after end"
            >
              <Copy className="h-3 w-3" />
            </button>
            <button
              type="button"
              onClick={() => deleteActionClip(selectedClip.id)}
              className="rounded p-1 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
              title="Delete clip"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ) : selectedCamClip ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/10 px-2 py-0.5">
            <span className="text-[10px] font-bold text-sky-300 uppercase">Cam:</span>
            <select
              value={selectedCamClip.camId}
              onChange={(e) => {
                const v = e.target.value as DirectorCameraId | "custom";
                const lbl = CAMERA_OPTIONS.find((x) => x.id === v)?.label ?? selectedCamClip.label;
                updateCameraClip(selectedCamClip.id, { camId: v, label: lbl });
              }}
              className="rounded bg-[#141925] border border-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-white cursor-pointer"
            >
              {CAMERA_OPTIONS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
              {selectedCamClip.camId === "custom" && (
                <option value="custom">{selectedCamClip.label}</option>
              )}
            </select>
            <label className="flex items-center gap-1 text-[10px] text-slate-300">
              Start
              <input
                type="number"
                step={0.5}
                min={0}
                max={timelineDuration}
                value={selectedCamClip.startSec}
                onChange={(e) =>
                  updateCameraClip(selectedCamClip.id, {
                    startSec: Math.max(0, Number(e.target.value) || 0),
                  })
                }
                className="w-12 rounded bg-black/50 border border-white/15 px-1 py-0.5 text-[10px] font-mono text-white"
              />
            </label>
            <label className="flex items-center gap-1 text-[10px] text-slate-300">
              Dur
              <input
                type="number"
                step={0.5}
                min={0.5}
                max={60}
                value={selectedCamClip.durationSec}
                onChange={(e) =>
                  updateCameraClip(selectedCamClip.id, {
                    durationSec: Math.max(0.5, Number(e.target.value) || 1),
                  })
                }
                className="w-12 rounded bg-black/50 border border-white/15 px-1 py-0.5 text-[10px] font-mono text-white"
              />
            </label>
            <button
              type="button"
              onClick={() => deleteCameraClip(selectedCamClip.id)}
              className="rounded p-1 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
              title="Delete camera clip"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-[10px] text-slate-400">
            <span>Orbit/zoom stage to auto-save camera angle at playhead</span>
            {actionClips.length > 0 && (
              <button
                type="button"
                onClick={clearActionClips}
                className="text-rose-400/80 hover:text-rose-300 cursor-pointer"
              >
                Clear Actions
              </button>
            )}
          </div>
        )}
      </div>

      {/* Camera Track + Per-Character Track Lanes */}
      <div className="flex">
        {/* Track Labels Column */}
        <div className="w-24 shrink-0 space-y-1 pr-2">
          <div className="h-4 text-[9px] font-mono uppercase tracking-wider text-slate-500">
            Tracks
          </div>
          <div className="flex h-6 items-center gap-1.5 rounded border border-sky-400/30 bg-sky-500/10 px-1.5 text-[10px] font-bold text-sky-200">
            <Camera className="h-3 w-3 text-sky-400 shrink-0" />
            <span className="truncate">Camera</span>
          </div>
          {actors.map((actor) => (
            <button
              key={actor.slotId}
              type="button"
              onClick={() => setActiveActorSlot(actor.slotId)}
              className={cn(
                "flex h-7 w-full items-center gap-1.5 rounded px-1.5 text-left text-[10px] font-semibold truncate cursor-pointer border",
                actor.slotId === activeActorSlotId
                  ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                  : "border-white/5 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]",
              )}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: actor.color }}
              />
              <span className="truncate">{actor.name}</span>
            </button>
          ))}
        </div>

        {/* Interactive Timeline Canvas */}
        <div
          ref={lanesRef}
          onPointerDown={(e) => scrubAtPointer(e.clientX)}
          className="relative flex-1 cursor-pointer select-none space-y-1 overflow-hidden"
        >
          {/* Time Ruler Ticks */}
          <div className="relative h-4 border-b border-white/10">
            {Array.from({ length: Math.floor(timelineDuration / 2) + 1 }).map((_, idx) => {
              const sec = idx * 2;
              const leftPct = `${(sec / Math.max(1, timelineDuration)) * 100}%`;
              return (
                <span
                  key={sec}
                  className="absolute top-0 -translate-x-1/2 text-[9px] font-mono text-slate-500"
                  style={{ left: leftPct }}
                >
                  {sec}s
                </span>
              );
            })}
          </div>

          {/* Camera Keyframe Track */}
          <div className="relative h-6 rounded bg-black/50 border border-sky-400/20">
            {cameraClips.map((c) => {
              const left = (c.startSec / Math.max(1, timelineDuration)) * 100;
              const width = Math.max(
                4,
                (c.durationSec / Math.max(1, timelineDuration)) * 100,
              );
              const isSel = c.id === selectedCamClipId;
              return (
                <div
                  key={c.id}
                  onPointerDown={(e) => onCamClipPointerDown(e, c, "move")}
                  className={cn(
                    "group absolute top-0.5 bottom-0.5 flex items-center justify-between rounded px-1.5 text-[10px] font-bold overflow-hidden cursor-grab active:cursor-grabbing",
                    isSel
                      ? "bg-sky-300 text-slate-950 ring-2 ring-white"
                      : c.camId === "custom"
                        ? "bg-cyan-600/85 text-white hover:bg-cyan-500"
                        : "bg-sky-600/80 text-white hover:bg-sky-500",
                  )}
                  style={{ left: `${left}%`, width: `${width}%` }}
                  title={`${c.label} (${c.startSec}s – ${(c.startSec + c.durationSec).toFixed(1)}s)`}
                >
                  <span className="truncate pointer-events-none">{c.label}</span>
                  <div
                    onPointerDown={(e) => onCamClipPointerDown(e, c, "resize")}
                    className="h-full w-2 shrink-0 cursor-ew-resize bg-black/25 opacity-60 group-hover:opacity-100 rounded-r"
                    title="Drag to resize camera hold"
                  />
                </div>
              );
            })}
          </div>

          {/* Actor Clip Rows */}
          {actors.map((actor) => {
            const laneClips = actionClips.filter((c) => c.slotId === actor.slotId);
            return (
              <div
                key={actor.slotId}
                className="relative h-7 rounded bg-black/45 border border-white/5"
              >
                {laneClips.map((clip) => {
                  const left = (clip.startSec / Math.max(1, timelineDuration)) * 100;
                  const width = Math.max(
                    3.5,
                    (clip.durationSec / Math.max(1, timelineDuration)) * 100,
                  );
                  const isSel = clip.id === selectedClipId;
                  return (
                    <div
                      key={clip.id}
                      onPointerDown={(e) => onActionClipPointerDown(e, clip, "move")}
                      className={cn(
                        "group absolute top-0.5 bottom-0.5 flex items-center justify-between rounded px-1.5 text-[10px] font-bold capitalize overflow-hidden cursor-grab active:cursor-grabbing",
                        isSel
                          ? "bg-amber-400 text-slate-950 ring-2 ring-white"
                          : "bg-indigo-500/80 text-white hover:bg-indigo-400",
                      )}
                      style={{ left: `${left}%`, width: `${width}%` }}
                      title={`${clip.action} (${clip.startSec}s – ${(clip.startSec + clip.durationSec).toFixed(1)}s)`}
                    >
                      <span className="truncate pointer-events-none">{clip.action}</span>
                      <div
                        onPointerDown={(e) => onActionClipPointerDown(e, clip, "resize")}
                        className="h-full w-2 shrink-0 cursor-ew-resize bg-black/25 opacity-60 group-hover:opacity-100 rounded-r"
                        title="Drag to resize duration"
                      />
                    </div>
                  );
                })}
              </div>
            );
          })}

          {/* Vertical Playhead */}
          <div
            className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-amber-400 shadow-[0_0_8px_#f59e0b]"
            style={{ left: playheadPct }}
          >
            <div className="absolute -left-1.5 top-0 h-2.5 w-3.5 rounded-b bg-amber-400" />
          </div>
        </div>
      </div>
    </div>
  );
};
