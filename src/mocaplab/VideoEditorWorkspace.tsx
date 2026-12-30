import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Clapperboard,
  Copy,
  Download,
  Film,
  Mic,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Smartphone,
  Sparkles,
  Square,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useStudioDirector } from "./studioDirectorStore";
import { useStore } from "../store";
import { cn } from "../utils/cn";

/* -------------------------------------------------------------------------- */
/* Multi-Track Video Editor for PixelStage                                    */
/* Combine takes from Live 3D, Live 2D, and exports from all 5 studios +      */
/* external videos, trim/split/reorder clips, add Shorts captions & music,    */
/* and export a final stitched video (.webm).                                 */
/* -------------------------------------------------------------------------- */

interface MediaItem {
  id: string;
  title: string;
  url: string;
  durationSec: number;
  sourceTag: string;
}

interface TimelineClip {
  id: string;
  mediaId: string;
  title: string;
  url: string;
  sourceDuration: number;
  trimStart: number;
  trimEnd: number;
  speed: number;
  muted: boolean;
  volume: number;
}

interface CaptionItem {
  id: string;
  text: string;
  start: number;
  duration: number;
  position: "top" | "center" | "bottom";
  color: string;
}

interface AudioTrackItem {
  id: string;
  name: string;
  url: string;
  volume: number;
}

type EditorAspect = "9:16" | "16:9" | "1:1";
type ColorGrade = "clean" | "warm" | "vivid" | "noir";

const ASPECT_DIMS: Record<EditorAspect, { w: number; h: number; label: string }> = {
  "9:16": { w: 720, h: 1280, label: "9:16 Shorts" },
  "16:9": { w: 1280, h: 720, label: "16:9 YouTube" },
  "1:1": { w: 900, h: 900, label: "1:1 Square" },
};

const GRADE_FILTER: Record<ColorGrade, string> = {
  clean: "none",
  warm: "contrast(1.06) saturate(1.16) sepia(0.14)",
  vivid: "contrast(1.14) saturate(1.38) brightness(1.04)",
  noir: "grayscale(1) contrast(1.25)",
};

let edSeq = 1;
const eid = (p: string) => `${p}-${Date.now()}-${edSeq++}`;

function clipPlayDuration(c: TimelineClip): number {
  const raw = Math.max(0.25, c.trimEnd - c.trimStart);
  return raw / Math.max(0.25, c.speed);
}

function fmtTime(sec: number): string {
  const s = Math.max(0, sec);
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${rem.toFixed(1).padStart(4, "0")}`;
}

function probeVideoDuration(url: string): Promise<number> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => {
      const d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 5;
      resolve(Math.max(0.5, d));
    };
    v.onerror = () => resolve(5);
    v.src = url;
  });
}

export function VideoEditorWorkspace({ onBackToStage }: { onBackToStage?: () => void } = {}) {
  const setAppMode = useStore((s) => s.setMode);
  const projectName = useStore((s) => s.projectName);
  const recordedTakes = useStudioDirector((s) => s.takes);

  const [importedMedia, setImportedMedia] = useState<MediaItem[]>([]);
  const [clips, setClips] = useState<TimelineClip[]>([]);
  const [captions, setCaptions] = useState<CaptionItem[]>([]);
  const [audioTrack, setAudioTrack] = useState<AudioTrackItem | null>(null);

  const [aspect, setAspect] = useState<EditorAspect>("9:16");
  const [grade, setGrade] = useState<ColorGrade>("clean");
  const [selectedClipId, setSelectedClipId] = useState<string | null>(null);
  const [selectedCaptionId, setSelectedCaptionId] = useState<string | null>(null);

  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [recordingVo, setRecordingVo] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const monitorWrapRef = useRef<HTMLDivElement | null>(null);
  const [monitorBox, setMonitorBox] = useState<{ w: number; h: number } | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const fileVideoInputRef = useRef<HTMLInputElement | null>(null);
  const fileAudioInputRef = useRef<HTMLInputElement | null>(null);
  const voRecorderRef = useRef<MediaRecorder | null>(null);
  const voStreamRef = useRef<MediaStream | null>(null);
  const loadedTakeIdsRef = useRef<Set<string>>(new Set());

  // Combine studio recorded takes + user imported videos into one Media Bin
  const mediaBin: MediaItem[] = useMemo(() => {
    const fromTakes: MediaItem[] = recordedTakes.map((t) => ({
      id: t.id,
      title: t.title,
      url: t.url,
      durationSec: Math.max(0.5, t.durationSec),
      sourceTag: t.styleLabel,
    }));
    return [...fromTakes, ...importedMedia];
  }, [recordedTakes, importedMedia]);

  // Auto-populate timeline with newly recorded takes if timeline is empty
  useEffect(() => {
    if (recordedTakes.length === 0) return;
    const unseen = recordedTakes.filter((t) => !loadedTakeIdsRef.current.has(t.id));
    if (unseen.length === 0) return;
    unseen.forEach((t) => loadedTakeIdsRef.current.add(t.id));

    if (clips.length === 0) {
      const first = unseen[0];
      const newClip: TimelineClip = {
        id: eid("clip"),
        mediaId: first.id,
        title: first.title,
        url: first.url,
        sourceDuration: Math.max(0.5, first.durationSec),
        trimStart: 0,
        trimEnd: Math.max(0.5, first.durationSec),
        speed: 1,
        muted: false,
        volume: 1,
      };
      setClips([newClip]);
      setSelectedClipId(newClip.id);
      if (first.ratio === "16:9") setAspect("16:9");
    }
  }, [recordedTakes, clips.length]);

  // Compute timeline layout (start/end per clip)
  const clipSpans = useMemo(() => {
    let cursor = 0;
    return clips.map((c) => {
      const dur = clipPlayDuration(c);
      const start = cursor;
      cursor += dur;
      return { clip: c, start, end: cursor, dur };
    });
  }, [clips]);

  const totalDuration = useMemo(() => {
    const clipEnd = clipSpans.length ? clipSpans[clipSpans.length - 1].end : 0;
    const capEnd = captions.reduce((acc, cap) => Math.max(acc, cap.start + cap.duration), 0);
    return Math.max(clipEnd, capEnd, 0);
  }, [clipSpans, captions]);

  const selectedClip = clips.find((c) => c.id === selectedClipId) ?? null;
  const selectedCaption = captions.find((c) => c.id === selectedCaptionId) ?? null;

  const addMediaToTimeline = useCallback((item: MediaItem) => {
    const newClip: TimelineClip = {
      id: eid("clip"),
      mediaId: item.id,
      title: item.title,
      url: item.url,
      sourceDuration: item.durationSec,
      trimStart: 0,
      trimEnd: item.durationSec,
      speed: 1,
      muted: false,
      volume: 1,
    };
    setClips((prev) => [...prev, newClip]);
    setSelectedClipId(newClip.id);
    setSelectedCaptionId(null);
  }, []);

  const handleImportVideos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const added: MediaItem[] = [];
    for (const file of Array.from(files)) {
      const url = URL.createObjectURL(file);
      const dur = await probeVideoDuration(url);
      added.push({
        id: eid("media"),
        title: file.name.replace(/\.[^.]+$/, ""),
        url,
        durationSec: dur,
        sourceTag: "Imported Video",
      });
    }
    setImportedMedia((prev) => [...added, ...prev]);
    // Also auto-add first imported clip to timeline if timeline is empty
    if (clips.length === 0 && added[0]) {
      addMediaToTimeline(added[0]);
    }
    setNotice(`Imported ${added.length} video clip${added.length > 1 ? "s" : ""} into Media Bin.`);
    setTimeout(() => setNotice(null), 3500);
  };

  const handleImportAudio = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setAudioTrack({
      id: eid("aud"),
      name: file.name.replace(/\.[^.]+$/, ""),
      url,
      volume: 0.7,
    });
    setNotice(`Added audio track: ${file.name}`);
    setTimeout(() => setNotice(null), 3000);
  };

  const toggleVoiceover = async () => {
    if (recordingVo) {
      voRecorderRef.current?.stop();
      voStreamRef.current?.getTracks().forEach((t) => {
        t.enabled = false;
        t.stop();
      });
      voStreamRef.current = null;
      setRecordingVo(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voStreamRef.current = stream;
      const chunks: Blob[] = [];
      const mr = new MediaRecorder(stream);
      mr.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      mr.onstop = () => {
        const blob = new Blob(chunks, { type: "audio/webm" });
        const url = URL.createObjectURL(blob);
        setAudioTrack({
          id: eid("vo"),
          name: `Voiceover ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`,
          url,
          volume: 1.0,
        });
        setNotice("Recorded voiceover added to Audio Track!");
        setTimeout(() => setNotice(null), 3000);
      };
      voRecorderRef.current = mr;
      mr.start();
      setRecordingVo(true);
    } catch {
      setNotice("Microphone permission needed to record voiceover.");
      setTimeout(() => setNotice(null), 3500);
    }
  };

  // Cleanup voiceover mic on unmount
  useEffect(() => {
    return () => {
      voStreamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const updateClip = (id: string, patch: Partial<TimelineClip>) => {
    setClips((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const moveClip = (id: string, dir: -1 | 1) => {
    setClips((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx < 0) return prev;
      const next = idx + dir;
      if (next < 0 || next >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(next, 0, item);
      return copy;
    });
  };

  const duplicateClip = (id: string) => {
    setClips((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx < 0) return prev;
      const clone: TimelineClip = { ...prev[idx], id: eid("clip"), title: `${prev[idx].title} (copy)` };
      const copy = [...prev];
      copy.splice(idx + 1, 0, clone);
      setSelectedClipId(clone.id);
      return copy;
    });
  };

  const splitAtPlayhead = () => {
    const hit = clipSpans.find((s) => playhead > s.start + 0.25 && playhead < s.end - 0.25);
    if (!hit) {
      setNotice("Move the playhead inside a clip to split it.");
      setTimeout(() => setNotice(null), 2500);
      return;
    }
    const offsetInSource = (playhead - hit.start) * hit.clip.speed;
    const splitPoint = hit.clip.trimStart + offsetInSource;
    const left: TimelineClip = { ...hit.clip, trimEnd: Number(splitPoint.toFixed(2)) };
    const right: TimelineClip = {
      ...hit.clip,
      id: eid("clip"),
      title: `${hit.clip.title} (B)`,
      trimStart: Number(splitPoint.toFixed(2)),
    };
    setClips((prev) => {
      const idx = prev.findIndex((c) => c.id === hit.clip.id);
      if (idx < 0) return prev;
      const copy = [...prev];
      copy.splice(idx, 1, left, right);
      return copy;
    });
    setSelectedClipId(right.id);
  };

  const addCaptionAtPlayhead = () => {
    const cap: CaptionItem = {
      id: eid("cap"),
      text: "WAIT FOR IT...",
      start: Number(playhead.toFixed(1)),
      duration: 2.5,
      position: "bottom",
      color: "#fde047",
    };
    setCaptions((prev) => [...prev, cap]);
    setSelectedCaptionId(cap.id);
    setSelectedClipId(null);
  };

  const updateCaption = (id: string, patch: Partial<CaptionItem>) => {
    setCaptions((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  // Draw current playhead frame onto preview canvas
  const drawFrameAt = useCallback(
    (timeSec: number, videoEl: HTMLVideoElement | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      const dims = ASPECT_DIMS[aspect];
      if (canvas.width !== dims.w || canvas.height !== dims.h) {
        canvas.width = dims.w;
        canvas.height = dims.h;
      }

      ctx.save();
      ctx.fillStyle = "#080a10";
      ctx.fillRect(0, 0, dims.w, dims.h);

      // Draw active video clip frame (cover-fit cleanly)
      if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
        ctx.filter = GRADE_FILTER[grade];
        const vw = videoEl.videoWidth;
        const vh = videoEl.videoHeight;
        const sc = Math.max(dims.w / vw, dims.h / vh);
        const dw = vw * sc;
        const dh = vh * sc;
        ctx.drawImage(videoEl, (dims.w - dw) * 0.5, (dims.h - dh) * 0.5, dw, dh);
        ctx.filter = "none";
      } else if (clips.length === 0) {
        ctx.fillStyle = "#94a3b8";
        ctx.font = "600 28px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("Add takes or import videos to start editing", dims.w / 2, dims.h / 2 - 10);
        ctx.fillStyle = "#64748b";
        ctx.font = "400 18px Inter, system-ui, sans-serif";
        ctx.fillText("Works with Live 3D, Live 2D, and all studios", dims.w / 2, dims.h / 2 + 28);
      }

      // Draw active bold YouTube Shorts captions
      const activeCaps = captions.filter((c) => timeSec >= c.start && timeSec <= c.start + c.duration);
      for (const cap of activeCaps) {
        const fontSize = Math.round(dims.w * 0.068);
        ctx.font = `900 ${fontSize}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const y =
          cap.position === "top"
            ? dims.h * 0.16
            : cap.position === "center"
              ? dims.h * 0.5
              : dims.h * 0.82;

        // Crisp readable pill backdrop + black comic stroke
        const lines = cap.text.split("\n");
        lines.forEach((line, idx) => {
          const ly = y + (idx - (lines.length - 1) / 2) * (fontSize * 1.18);
          ctx.lineWidth = Math.max(6, fontSize * 0.16);
          ctx.strokeStyle = "#090b10";
          ctx.lineJoin = "round";
          ctx.strokeText(line, dims.w / 2, ly);
          ctx.fillStyle = cap.color;
          ctx.fillText(line, dims.w / 2, ly);
        });
      }

      ctx.restore();
    },
    [aspect, grade, clips.length, captions],
  );

  // Measure center monitor box so canvas always scales cleanly (never shrinks to 128x72!)
  useEffect(() => {
    const el = monitorWrapRef.current;
    if (!el) return;
    const ratio = aspect === "9:16" ? 9 / 16 : aspect === "16:9" ? 16 / 9 : 1;
    const compute = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (cw <= 0 || ch <= 0) return;
      let w = cw;
      let h = cw / ratio;
      if (h > ch) {
        h = ch;
        w = ch * ratio;
      }
      setMonitorBox({ w: Math.max(120, Math.floor(w)), h: Math.max(90, Math.floor(h)) });
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect]);

  // Sync hidden video element + playback loop
  const playheadRef = useRef(playhead);
  playheadRef.current = playhead;
  const activeUrlRef = useRef<string>("");

  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const step = (now: number) => {
      const dt = Math.min(0.06, (now - lastTs) / 1000);
      lastTs = now;

      let cur = playheadRef.current;
      if (playing && totalDuration > 0) {
        cur += dt;
        if (cur >= totalDuration) {
          cur = 0;
          setPlaying(false);
          if (videoElRef.current) videoElRef.current.pause();
          if (audioElRef.current) audioElRef.current.pause();
        }
        playheadRef.current = cur;
        setPlayhead(cur);
      }

      // Sync video element to active span at cur
      const span = clipSpans.find((s) => cur >= s.start && cur < s.end) ?? clipSpans[clipSpans.length - 1];
      const v = videoElRef.current;
      if (v && span) {
        if (activeUrlRef.current !== span.clip.url) {
          activeUrlRef.current = span.clip.url;
          v.src = span.clip.url;
          v.load();
        }
        v.muted = span.clip.muted || !playing;
        v.volume = span.clip.volume;
        v.playbackRate = span.clip.speed;
        const desiredVideoTime = span.clip.trimStart + (cur - span.start) * span.clip.speed;
        if (playing) {
          if (v.paused && v.readyState >= 2) {
            v.play().catch(() => {});
          }
          if (Math.abs(v.currentTime - desiredVideoTime) > 0.25 && v.readyState >= 1) {
            v.currentTime = desiredVideoTime;
          }
        } else {
          if (!v.paused) v.pause();
          if (Math.abs(v.currentTime - desiredVideoTime) > 0.08 && v.readyState >= 1) {
            v.currentTime = desiredVideoTime;
          }
        }
      }

      // Sync optional music / voiceover track
      const a = audioElRef.current;
      if (a && audioTrack) {
        a.volume = audioTrack.volume;
        if (playing) {
          if (a.paused && a.readyState >= 2) {
            a.currentTime = cur % Math.max(0.5, a.duration || 60);
            a.play().catch(() => {});
          }
        } else if (!a.paused) {
          a.pause();
        }
      }

      drawFrameAt(cur, v);
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [playing, totalDuration, clipSpans, audioTrack, drawFrameAt]);

  // Real Final Video Export (plays full edited timeline into MediaRecorder and downloads .webm)
  const handleExportFinalVideo = async () => {
    if (exporting || totalDuration <= 0 || !canvasRef.current) return;
    setPlaying(false);
    setExporting(true);
    setExportProgress(0);
    setNotice("Rendering final edited video… keep this tab active.");

    const canvas = canvasRef.current;
    const v = videoElRef.current;
    const a = audioElRef.current;

    try {
      const canvasStream = canvas.captureStream(30);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

      // Mix video clip audio + music/voiceover track via Web Audio API if supported
      let audioCtx: AudioContext | null = null;
      try {
        audioCtx = new AudioContext();
        const dest = audioCtx.createMediaStreamDestination();
        if (v) {
          const vStream = (v as HTMLVideoElement & { captureStream?: () => MediaStream }).captureStream?.();
          if (vStream && vStream.getAudioTracks().length > 0) {
            const src = audioCtx.createMediaStreamSource(vStream);
            src.connect(dest);
          }
        }
        if (a && audioTrack) {
          const aStream = (a as HTMLAudioElement & { captureStream?: () => MediaStream }).captureStream?.();
          if (aStream && aStream.getAudioTracks().length > 0) {
            const src = audioCtx.createMediaStreamSource(aStream);
            src.connect(dest);
          }
        }
        dest.stream.getAudioTracks().forEach((t) => tracks.push(t));
      } catch {
        // Fallback to video-only capture if audio capture is restricted
      }

      const mixed = new MediaStream(tracks);
      const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
        ? "video/webm;codecs=vp9,opus"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
          ? "video/webm;codecs=vp8,opus"
          : "video/webm";

      const mr = new MediaRecorder(mixed, { mimeType: mime, videoBitsPerSecond: 7_500_000 });
      const chunks: Blob[] = [];
      mr.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<void>((resolve) => {
        mr.onstop = () => {
          const blob = new Blob(chunks, { type: mime });
          const url = URL.createObjectURL(blob);
          const link = document.createElement("a");
          link.href = url;
          const safeName = (projectName || "pixelstage-edit").replace(/[^a-z0-9-_]+/gi, "-").toLowerCase();
          link.download = `${safeName}-${aspect.replace(":", "x")}.webm`;
          link.click();
          resolve();
        };
      });

      // Reset to 0 and play through cleanly
      playheadRef.current = 0;
      setPlayhead(0);
      mr.start(150);
      setPlaying(true);

      const startWall = performance.now();
      await new Promise<void>((resolve) => {
        const timer = window.setInterval(() => {
          const elapsed = (performance.now() - startWall) / 1000;
          setExportProgress(Math.min(100, Math.round((elapsed / totalDuration) * 100)));
          if (elapsed >= totalDuration + 0.12) {
            window.clearInterval(timer);
            resolve();
          }
        }, 100);
      });

      setPlaying(false);
      if (v) v.pause();
      if (a) a.pause();
      mr.stop();
      await donePromise;
      if (audioCtx) audioCtx.close().catch(() => {});
      setNotice("Final edited video downloaded!");
    } catch {
      setNotice("Export failed. Try exporting with Chrome/Edge.");
    } finally {
      setExporting(false);
      setExportProgress(0);
      setTimeout(() => setNotice(null), 4000);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#07090e] text-slate-200">
      {/* Hidden media decoders & file inputs */}
      <video
        ref={videoElRef}
        playsInline
        crossOrigin="anonymous"
        onLoadedMetadata={() => {
          const v = videoElRef.current;
          if (v && !playing && v.currentTime === 0) {
            v.currentTime = 0.05;
          }
        }}
        onLoadedData={() => drawFrameAt(playheadRef.current, videoElRef.current)}
        onSeeked={() => drawFrameAt(playheadRef.current, videoElRef.current)}
        className="hidden"
      />
      {audioTrack && <audio ref={audioElRef} src={audioTrack.url} className="hidden" />}
      <input
        ref={fileVideoInputRef}
        type="file"
        accept="video/*"
        multiple
        className="hidden"
        onChange={(e) => {
          handleImportVideos(e.target.files);
          e.currentTarget.value = "";
        }}
      />
      <input
        ref={fileAudioInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          handleImportAudio(e.target.files);
          e.currentTarget.value = "";
        }}
      />

      {/* Top Editor Action Bar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 bg-[#0d1017] px-3 py-1">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-bold text-white">
            <Scissors className="h-4 w-4 text-amber-400" />
            <span>Video Editor</span>
          </div>
          <div className="flex items-center gap-0.5 rounded-lg border border-white/10 bg-black/45 p-0.5">
            {(["9:16", "16:9", "1:1"] as EditorAspect[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setAspect(r)}
                className={cn(
                  "flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition",
                  aspect === r ? "bg-amber-500 text-slate-950" : "text-slate-400 hover:text-white",
                )}
              >
                {r === "9:16" ? <Smartphone className="h-3 w-3" /> : <Film className="h-3 w-3" />}
                {ASPECT_DIMS[r].label}
              </button>
            ))}
          </div>

          <div className="hidden items-center gap-1 rounded-lg border border-white/10 bg-black/45 p-0.5 md:flex">
            <span className="px-1.5 text-[10px] font-semibold text-slate-400">Look</span>
            {(["clean", "warm", "vivid", "noir"] as ColorGrade[]).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGrade(g)}
                className={cn(
                  "rounded px-2 py-1 text-[11px] font-medium capitalize transition",
                  grade === g ? "bg-white/15 text-white" : "text-slate-400 hover:text-white",
                )}
              >
                {g}
              </button>
            ))}
          </div>

          {notice && <span className="text-xs font-medium text-amber-300">{notice}</span>}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileVideoInputRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
          >
            <Upload className="h-3.5 w-3.5 text-amber-400" /> Import Clips
          </button>
          <button
            type="button"
            onClick={handleExportFinalVideo}
            disabled={exporting || totalDuration <= 0}
            className="flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? `Exporting ${exportProgress}%…` : "Export Final Video"}
          </button>
        </div>
      </div>

      {/* Upper 3-Column Studio: Media Bin | Program Monitor | Inspector */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left: Media Bin (Takes from Live 3D/2D + Imported Videos + Audio) */}
        <aside className="flex w-52 lg:w-56 shrink-0 flex-col border-r border-white/10 bg-[#0c0f16]">
          <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
            <span className="text-xs font-semibold text-white">Media Bin ({mediaBin.length})</span>
            <button
              type="button"
              onClick={() => fileVideoInputRef.current?.click()}
              className="flex items-center gap-1 rounded bg-white/10 px-2 py-1 text-[10px] font-semibold text-white hover:bg-white/20"
            >
              <Plus className="h-3 w-3" /> Video
            </button>
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {mediaBin.length === 0 ? (
              <div className="rounded-lg border border-dashed border-white/15 bg-white/[0.02] p-4 text-center">
                <p className="text-xs font-medium text-slate-300">No clips yet</p>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                  Record takes in Live 3D or Live 2D, or import exported videos from any of the 5 studios.
                </p>
                <div className="mt-3 flex flex-col gap-1.5">
                  <button
                    type="button"
                    onClick={() => (onBackToStage ? onBackToStage() : setAppMode("live3d"))}
                    className="flex items-center justify-center gap-1.5 rounded-md bg-amber-500 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                  >
                    <Clapperboard className="h-3.5 w-3.5" /> Record in Live 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppMode("live2d")}
                    className="flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-white/5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
                  >
                    <Pencil className="h-3.5 w-3.5" /> Record in Live 2D
                  </button>
                  <button
                    type="button"
                    onClick={() => fileVideoInputRef.current?.click()}
                    className="flex items-center justify-center gap-1.5 rounded-md border border-white/15 bg-white/5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
                  >
                    <Upload className="h-3.5 w-3.5" /> Import .webm / .mp4
                  </button>
                </div>
              </div>
            ) : (
              mediaBin.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5 transition hover:border-white/20"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-white">{item.title}</div>
                      <div className="text-[10px] text-slate-400">
                        {item.sourceTag} · {item.durationSec.toFixed(1)}s
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => addMediaToTimeline(item)}
                      className="shrink-0 rounded bg-amber-500 px-2 py-1 text-[10px] font-bold text-slate-950 hover:bg-amber-400"
                    >
                      + Add
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Quick Audio / Voiceover Tools */}
          <div className="space-y-1.5 border-t border-white/10 p-2.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Music & Voiceover
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => fileAudioInputRef.current?.click()}
                className="flex whitespace-nowrap items-center justify-center gap-1 rounded-md border border-white/15 bg-white/[0.04] px-1.5 py-1.5 text-[10.5px] font-semibold text-slate-200 hover:bg-white/10"
              >
                <Music className="h-3 w-3 shrink-0 text-cyan-400" /> Music
              </button>
              <button
                type="button"
                onClick={toggleVoiceover}
                className={cn(
                  "flex whitespace-nowrap items-center justify-center gap-1 rounded-md border px-1.5 py-1.5 text-[10.5px] font-semibold transition",
                  recordingVo
                    ? "border-red-400 bg-red-600 text-white"
                    : "border-white/15 bg-white/[0.04] text-slate-200 hover:bg-white/10",
                )}
              >
                {recordingVo ? <Square className="h-3 w-3 shrink-0 fill-white" /> : <Mic className="h-3 w-3 shrink-0 text-rose-400" />}
                {recordingVo ? "Stop VO" : "Record VO"}
              </button>
            </div>
          </div>
        </aside>

        {/* Center: Live Program Monitor */}
        <main className="flex min-w-0 flex-1 flex-col items-center justify-center bg-[#05070b] p-2">
          <div ref={monitorWrapRef} className="flex min-h-0 flex-1 items-center justify-center w-full">
            <canvas
              ref={canvasRef}
              className="rounded-xl border border-white/10 bg-black shadow-2xl block"
              style={
                monitorBox
                  ? { width: `${monitorBox.w}px`, height: `${monitorBox.h}px` }
                  : { width: "100%", maxHeight: "100%", aspectRatio: aspect === "9:16" ? "9 / 16" : aspect === "16:9" ? "16 / 9" : "1 / 1" }
              }
            />
          </div>

          {/* Transport Controls */}
          <div className="mt-1.5 flex max-w-full flex-wrap items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#0e111a] px-2.5 py-1">
            <button
              type="button"
              onClick={() => {
                setPlaying(false);
                setPlayhead(0);
              }}
              className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-white"
              title="Back to start"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (totalDuration <= 0) return;
                if (playhead >= totalDuration - 0.05) setPlayhead(0);
                setPlaying((p) => !p);
              }}
              disabled={totalDuration <= 0 || exporting}
              className="flex whitespace-nowrap items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:opacity-40"
            >
              {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {playing ? "Pause" : "Play"}
            </button>
            <span className="whitespace-nowrap font-mono text-xs text-slate-300">
              {fmtTime(playhead)} <span className="text-slate-500">/ {fmtTime(totalDuration)}</span>
            </span>
            <span className="h-4 w-px bg-white/10" />
            <button
              type="button"
              onClick={splitAtPlayhead}
              className="flex whitespace-nowrap items-center gap-1 rounded-md border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
              title="Split the clip at the current playhead"
            >
              <Scissors className="h-3.5 w-3.5 text-amber-400" /> Split
            </button>
            <button
              type="button"
              onClick={addCaptionAtPlayhead}
              className="flex whitespace-nowrap items-center gap-1 rounded-md border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10"
              title="Add a bold YouTube Shorts caption at playhead"
            >
              <Type className="h-3.5 w-3.5 text-amber-400" /> + Caption
            </button>
          </div>
        </main>

        {/* Right: Clip or Caption Inspector */}
        <aside className="flex w-56 lg:w-64 shrink-0 flex-col overflow-y-auto border-l border-white/10 bg-[#0c0f16] p-2.5 text-xs">
          {selectedClip ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <span className="font-semibold text-white">Clip Properties</span>
                <button
                  type="button"
                  onClick={() => {
                    setClips((prev) => prev.filter((c) => c.id !== selectedClip.id));
                    setSelectedClipId(null);
                  }}
                  className="text-slate-400 hover:text-red-400"
                  title="Remove clip from timeline"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <label className="block">
                <span className="mb-1 block text-[11px] text-slate-400">Clip Title</span>
                <input
                  value={selectedClip.title}
                  onChange={(e) => updateClip(selectedClip.id, { title: e.target.value })}
                  className="w-full rounded-md border border-white/15 bg-black/40 px-2.5 py-1.5 text-xs text-white outline-none focus:border-amber-400"
                />
              </label>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-400">Trim Start</span>
                  <span className="font-mono text-amber-300">{selectedClip.trimStart.toFixed(2)}s</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, selectedClip.trimEnd - 0.3)}
                  step={0.05}
                  value={selectedClip.trimStart}
                  onChange={(e) => updateClip(selectedClip.id, { trimStart: parseFloat(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <div className="mb-1 flex justify-between text-[11px]">
                  <span className="text-slate-400">Trim End</span>
                  <span className="font-mono text-amber-300">{selectedClip.trimEnd.toFixed(2)}s</span>
                </div>
                <input
                  type="range"
                  min={Math.min(selectedClip.sourceDuration, selectedClip.trimStart + 0.3)}
                  max={selectedClip.sourceDuration}
                  step={0.05}
                  value={selectedClip.trimEnd}
                  onChange={(e) => updateClip(selectedClip.id, { trimEnd: parseFloat(e.target.value) })}
                  className="w-full accent-amber-500"
                />
              </div>

              <div>
                <span className="mb-1.5 block text-[11px] text-slate-400">Playback Speed</span>
                <div className="grid grid-cols-5 gap-1">
                  {[0.5, 1, 1.25, 1.5, 2].map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => updateClip(selectedClip.id, { speed: sp })}
                      className={cn(
                        "rounded py-1 text-[10px] font-semibold",
                        selectedClip.speed === sp ? "bg-amber-500 text-slate-950" : "bg-white/5 text-slate-300 hover:bg-white/10",
                      )}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md border border-white/10 bg-black/30 px-2.5 py-2">
                <span className="text-[11px] text-slate-300">Clip Audio</span>
                <button
                  type="button"
                  onClick={() => updateClip(selectedClip.id, { muted: !selectedClip.muted })}
                  className={cn(
                    "flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold",
                    selectedClip.muted ? "bg-red-500/20 text-red-200" : "bg-white/10 text-white",
                  )}
                >
                  {selectedClip.muted ? <VolumeX className="h-3 w-3" /> : <Volume2 className="h-3 w-3" />}
                  {selectedClip.muted ? "Muted" : "On"}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => moveClip(selectedClip.id, -1)}
                  className="flex items-center justify-center gap-1 rounded-md border border-white/10 bg-white/[0.04] py-1.5 text-[11px] text-slate-300 hover:bg-white/10"
                >
                  <ArrowLeft className="h-3 w-3" /> Left
                </button>
                <button
                  type="button"
                  onClick={() => duplicateClip(selectedClip.id)}
                  className="flex items-center justify-center gap-1 rounded-md border border-white/10 bg-white/[0.04] py-1.5 text-[11px] text-slate-300 hover:bg-white/10"
                >
                  <Copy className="h-3 w-3" /> Copy
                </button>
                <button
                  type="button"
                  onClick={() => moveClip(selectedClip.id, 1)}
                  className="flex items-center justify-center gap-1 rounded-md border border-white/10 bg-white/[0.04] py-1.5 text-[11px] text-slate-300 hover:bg-white/10"
                >
                  Right <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>
          ) : selectedCaption ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
                <span className="font-semibold text-white">Caption Properties</span>
                <button
                  type="button"
                  onClick={() => {
                    setCaptions((prev) => prev.filter((c) => c.id !== selectedCaption.id));
                    setSelectedCaptionId(null);
                  }}
                  className="text-slate-400 hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>

              <label className="block">
                <span className="mb-0.5 block text-[10px] text-slate-400">Text (Enter for 2 lines)</span>
                <textarea
                  rows={2}
                  value={selectedCaption.text}
                  onChange={(e) => updateCaption(selectedCaption.id, { text: e.target.value })}
                  className="w-full rounded-md border border-white/15 bg-black/40 px-2 py-1 text-xs text-white outline-none focus:border-amber-400"
                />
              </label>

              <div className="grid grid-cols-2 gap-1.5">
                <label className="block">
                  <span className="mb-0.5 block text-[10px] text-slate-400">Start (s)</span>
                  <input
                    type="number"
                    min={0}
                    step={0.1}
                    value={selectedCaption.start}
                    onChange={(e) => updateCaption(selectedCaption.id, { start: Math.max(0, parseFloat(e.target.value) || 0) })}
                    className="w-full rounded-md border border-white/15 bg-black/40 px-2 py-1 text-xs text-white"
                  />
                </label>
                <label className="block">
                  <span className="mb-0.5 block text-[10px] text-slate-400">Duration (s)</span>
                  <input
                    type="number"
                    min={0.3}
                    step={0.1}
                    value={selectedCaption.duration}
                    onChange={(e) => updateCaption(selectedCaption.id, { duration: Math.max(0.3, parseFloat(e.target.value) || 1) })}
                    className="w-full rounded-md border border-white/15 bg-black/40 px-2 py-1 text-xs text-white"
                  />
                </label>
              </div>

              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Position</span>
                <div className="grid grid-cols-3 gap-1">
                  {(["top", "center", "bottom"] as const).map((pos) => (
                    <button
                      key={pos}
                      type="button"
                      onClick={() => updateCaption(selectedCaption.id, { position: pos })}
                      className={cn(
                        "rounded py-1 text-[10px] font-semibold capitalize",
                        selectedCaption.position === pos ? "bg-amber-500 text-slate-950" : "bg-white/5 text-slate-300",
                      )}
                    >
                      {pos}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1 block text-[10px] text-slate-400">Text Color</span>
                <div className="flex gap-1.5">
                  {["#fde047", "#ffffff", "#38bdf8", "#fb7185", "#4ade80"].map((col) => (
                    <button
                      key={col}
                      type="button"
                      onClick={() => updateCaption(selectedCaption.id, { color: col })}
                      className={cn(
                        "h-5 w-5 rounded-full border-2",
                        selectedCaption.color === col ? "scale-110 border-amber-400" : "border-white/20",
                      )}
                      style={{ backgroundColor: col }}
                    />
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center text-center text-slate-500">
              <Sparkles className="mb-2 h-6 w-6 text-slate-600" />
              <p className="text-xs font-medium text-slate-300">Select a clip or caption</p>
              <p className="mt-1 text-[11px]">Click any block on the timeline below to trim, adjust speed, or edit text.</p>
            </div>
          )}
        </aside>
      </div>

      {/* Bottom Multi-Track Timeline */}
      <div className="h-32 shrink-0 border-t border-white/10 bg-[#0b0e15] px-3 py-1.5 flex flex-col gap-1">
        {/* Scrubbable Time Ruler */}
        <div className="flex items-center gap-3">
          <span className="w-16 shrink-0 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Timeline
          </span>
          <input
            type="range"
            min={0}
            max={Math.max(1, totalDuration)}
            step={0.05}
            value={Math.min(playhead, Math.max(1, totalDuration))}
            onChange={(e) => {
              setPlaying(false);
              setPlayhead(parseFloat(e.target.value));
            }}
            className="flex-1 accent-amber-500"
          />
        </div>

        {/* Track 1: Video Clips */}
        <div className="flex items-center gap-3">
          <span className="w-16 shrink-0 text-[11px] font-semibold text-slate-300">Video</span>
          <div className="relative flex h-8 flex-1 items-center gap-1 overflow-x-auto rounded-lg border border-white/10 bg-black/40 p-0.5">
            {clipSpans.length === 0 ? (
              <span className="px-3 text-[11px] text-slate-500">Click &ldquo;+ Add&rdquo; on any clip in the Media Bin to place it here</span>
            ) : (
              clipSpans.map(({ clip, dur }) => {
                const active = clip.id === selectedClipId;
                const widthPct = totalDuration > 0 ? Math.max(10, (dur / totalDuration) * 100) : 25;
                return (
                  <button
                    key={clip.id}
                    type="button"
                    onClick={() => {
                      setSelectedClipId(clip.id);
                      setSelectedCaptionId(null);
                    }}
                    style={{ width: `${widthPct}%`, minWidth: 96 }}
                    className={cn(
                      "flex h-full shrink-0 flex-col justify-center rounded-md border px-2.5 text-left transition",
                      active
                        ? "border-amber-400 bg-amber-500/25 text-white"
                        : "border-cyan-400/30 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25",
                    )}
                  >
                    <span className="truncate text-[11px] font-semibold">{clip.title}</span>
                    <span className="text-[10px] text-slate-300">
                      {dur.toFixed(1)}s{clip.speed !== 1 ? ` · ${clip.speed}x` : ""}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Track 2: Captions */}
        <div className="flex items-center gap-3">
          <span className="w-16 shrink-0 text-[11px] font-semibold text-slate-300">Captions</span>
          <div className="relative flex h-6 flex-1 items-center gap-1 overflow-x-auto rounded-lg border border-white/10 bg-black/40 px-1.5">
            {captions.length === 0 ? (
              <button
                type="button"
                onClick={addCaptionAtPlayhead}
                className="text-[11px] text-slate-500 hover:text-amber-300"
              >
                + Click &ldquo;+ Caption&rdquo; above to add YouTube Shorts captions
              </button>
            ) : (
              captions.map((cap) => {
                const active = cap.id === selectedCaptionId;
                return (
                  <button
                    key={cap.id}
                    type="button"
                    onClick={() => {
                      setSelectedCaptionId(cap.id);
                      setSelectedClipId(null);
                      setPlayhead(cap.start);
                    }}
                    className={cn(
                      "flex h-7 shrink-0 items-center gap-1.5 rounded border px-2.5 text-[11px] font-medium transition",
                      active
                        ? "border-amber-400 bg-amber-500 text-slate-950 font-bold"
                        : "border-amber-400/35 bg-amber-500/15 text-amber-100 hover:bg-amber-500/25",
                    )}
                  >
                    <span className="max-w-[140px] truncate">{cap.text}</span>
                    <span className="text-[10px] opacity-75">{cap.start.toFixed(1)}s</span>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Track 3: Music / Voiceover Audio */}
        <div className="flex items-center gap-3">
          <span className="w-16 shrink-0 text-[11px] font-semibold text-slate-300">Audio</span>
          <div className="flex h-6 flex-1 items-center justify-between rounded-lg border border-white/10 bg-black/40 px-3">
            {audioTrack ? (
              <>
                <span className="flex items-center gap-2 truncate text-[11px] font-semibold text-emerald-200">
                  <Music className="h-3.5 w-3.5 text-emerald-400" />
                  {audioTrack.name}
                </span>
                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-1.5 text-[10px] text-slate-400">
                    Vol
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={audioTrack.volume}
                      onChange={(e) => setAudioTrack({ ...audioTrack, volume: parseFloat(e.target.value) })}
                      className="w-20 accent-emerald-400"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setAudioTrack(null)}
                    className="text-slate-400 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </>
            ) : (
              <span className="text-[11px] text-slate-500">
                No music or voiceover yet — use &ldquo;Add Music&rdquo; or &ldquo;Record VO&rdquo; on the left
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
