import { useState } from "react";
import { Plus, Sparkles, Video } from "lucide-react";
import { useStudio2d } from "./store2d";
import { clock2d } from "./anim2d";
import { ScriptToSceneModal } from "./ScriptToSceneModal";
import { cn } from "../utils/cn";

/**
 * Autodraft.ai-style Storyboard Strip above the 2D Stage:
 * Shows clickable Shot/Scene cards and launches the Script-to-Animation studio.
 */
export function SceneStoryboard() {
  const [scriptOpen, setScriptOpen] = useState(false);
  const cameraClips = useStudio2d((s) => s.cameraClips);
  const actors = useStudio2d((s) => s.actors);
  const selected = useStudio2d((s) => s.selected);
  const t = useStudio2d((s) => s.t);
  const setT = useStudio2d((s) => s.setT);
  const setPlaying = useStudio2d((s) => s.setPlaying);
  const addCameraClip = useStudio2d((s) => s.addCameraClip);
  const select = useStudio2d((s) => s.select);

  const sortedCams = [...cameraClips].sort((a, b) => a.start - b.start);

  const jumpTo = (time: number, clipId?: string) => {
    setPlaying(false);
    clock2d.t = time;
    setT(time);
    if (clipId) select({ kind: "clip", id: clipId });
  };

  return (
    <>
      <div className="flex h-11 shrink-0 items-center gap-2 overflow-x-auto border-b border-black/40 bg-[#14161b] px-3">
        <button
          onClick={() => setScriptOpen(true)}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-fuchsia-500/25 via-violet-500/25 to-amber-500/25 border border-fuchsia-400/50 px-3 py-1.5 text-[11px] font-bold text-fuchsia-100 hover:brightness-125 shadow-sm transition"
          title="Autodraft-style Script-to-Animation generator"
        >
          <Sparkles className="h-3.5 w-3.5 text-fuchsia-300" />
          <span>Script-to-Scene</span>
        </button>

        <div className="h-5 w-[1px] shrink-0 bg-white/10" />

        <div className="flex items-center gap-1.5">
          {sortedCams.length === 0 ? (
            <button
              onClick={() => jumpTo(0)}
              className="flex shrink-0 items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10.5px] font-semibold text-slate-300 hover:bg-white/10"
            >
              <Video className="h-3 w-3 text-amber-400" />
              <span>Shot 1 · Wide Stage (0.0s)</span>
            </button>
          ) : (
            sortedCams.map((cam, idx) => {
              const isNow = t >= cam.start && t < cam.start + cam.duration;
              const targetActor = cam.targetId ? actors.find((a) => a.id === cam.targetId)?.name : undefined;
              return (
                <button
                  key={cam.id}
                  onClick={() => jumpTo(cam.start, cam.id)}
                  className={cn(
                    "flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[10.5px] font-semibold transition",
                    selected?.id === cam.id
                      ? "border-amber-400 bg-amber-500/20 text-amber-100"
                      : isNow
                        ? "border-fuchsia-400/60 bg-fuchsia-500/15 text-fuchsia-100"
                        : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10",
                  )}
                  title={`Click to jump to ${cam.start.toFixed(1)}s`}
                >
                  <span className="rounded bg-black/40 px-1 text-[9px] font-mono text-amber-300">#{idx + 1}</span>
                  <span className="max-w-[120px] truncate">{cam.label || targetActor || cam.shot}</span>
                  <span className="font-mono text-[9px] text-slate-500">{cam.start.toFixed(1)}s</span>
                </button>
              );
            })
          )}

          <button
            onClick={() => {
              const targetId = selected?.kind === "actor" || selected?.kind === "object" ? selected.id : undefined;
              addCameraClip({
                start: Math.round(clock2d.t * 10) / 10,
                duration: 2.5,
                shot: targetId ? "close" : "medium",
                targetId,
                zoom: targetId ? 1.35 : 1.15,
                smooth: true,
              });
            }}
            className="flex shrink-0 items-center gap-1 rounded-md border border-dashed border-white/15 px-2 py-1 text-[10px] font-semibold text-slate-400 hover:border-amber-400/60 hover:text-amber-200 transition"
            title="Add new Storyboard Camera Shot at playhead"
          >
            <Plus className="h-3 w-3" />
            <span>Shot Cut</span>
          </button>
        </div>
      </div>
      {scriptOpen && <ScriptToSceneModal onClose={() => setScriptOpen(false)} />}
    </>
  );
}
