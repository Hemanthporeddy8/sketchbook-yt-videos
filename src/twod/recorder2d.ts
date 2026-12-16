import { clock2d, dimsOf, projectDuration } from "./anim2d";
import { useStudio2d } from "./store2d";
import type { Aspect2D, AudioClip2D, CameraClip2D, Clip2D } from "./types2d";
import { useStudioDirector } from "../mocaplab/studioDirectorStore";

/*
 * Exports a 2D SVG stage as a WebM video with synchronized audio.
 * Shared by both Normal 2D Studio and AutoDraft 2D Studio.
 */

let stageSvg: SVGSVGElement | null = null;
export const setStageSvg = (s: SVGSVGElement | null) => {
  stageSvg = s;
};

let autoDraftSvg: SVGSVGElement | null = null;
export const setAutoDraftSvg = (s: SVGSVGElement | null) => {
  autoDraftSvg = s;
};

const slug = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "2d-animation";

export interface ExportSvgAdapter {
  svg: SVGSVGElement | null;
  aspect: Aspect2D;
  clips: Clip2D[];
  audioClips: AudioClip2D[];
  cameraClips: CameraClip2D[];
  loop: boolean;
  rec: "idle" | "recording" | "done";
  setLoop: (v: boolean) => void;
  setT: (t: number) => void;
  setRec: (s: "idle" | "recording" | "done", label: string) => void;
  setPlaying: (v: boolean) => void;
  getRec: () => "idle" | "recording" | "done";
  onClockReset?: () => void;
}

export function exportSvgTimeline(name: string, suffix: string, adapter: ExportSvgAdapter): string | null {
  const svg = adapter.svg;
  if (!svg) return "The stage is not ready yet.";
  if (typeof MediaRecorder === "undefined") return "Video export needs Chrome or Edge.";
  if (adapter.rec === "recording") return "Already recording.";

  const [W, H] = dimsOf(adapter.aspect);
  const dur = projectDuration(adapter.clips, adapter.audioClips, adapter.cameraClips);
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "Canvas is not available in this browser.";
  const stream = canvas.captureStream(24);

  const types = [
    "video/webm;codecs=vp9,opus",
    "video/webm;codecs=vp8,opus",
    "video/webm;codecs=vp9",
    "video/webm;codecs=vp8",
    "video/webm",
  ];
  const mime = types.find((t) => MediaRecorder.isTypeSupported(t));

  adapter.setRec("recording", "Preparing export…");

  const clipsWithAudio = adapter.audioClips || [];

  const startRecording = async () => {
    let audioCtx: AudioContext | null = null;
    let audioDest: MediaStreamAudioDestinationNode | null = null;

    if (clipsWithAudio.length > 0) {
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx();
        audioDest = audioCtx.createMediaStreamDestination();
        audioDest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));

        for (const clip of clipsWithAudio) {
          try {
            const resp = await fetch(clip.audioUrl);
            const arrayBuf = await resp.arrayBuffer();
            const audioBuf = await audioCtx.decodeAudioData(arrayBuf);
            const source = audioCtx.createBufferSource();
            source.buffer = audioBuf;
            const gain = audioCtx.createGain();
            gain.gain.value = Math.max(0, Math.min(1, clip.volume ?? 1));
            source.connect(gain);
            gain.connect(audioDest);
            source.start(audioCtx.currentTime + clip.start, 0, clip.duration);
          } catch (e) {
            console.warn("Could not mix audio clip into export:", clip.id, e);
          }
        }
      } catch (err) {
        console.warn("Audio mixing initialization failed:", err);
      }
    }

    const rec = new MediaRecorder(stream, { mimeType: mime || undefined, videoBitsPerSecond: 8_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };

    let busy = false;
    let done = false;
    const prevLoop = adapter.loop;
    const iv = window.setInterval(() => {
      if (busy || done) return;
      busy = true;
      const clone = svg.cloneNode(true) as SVGSVGElement;
      clone.setAttribute("width", String(W));
      clone.setAttribute("height", String(H));
      clone.removeAttribute("class");
      clone.removeAttribute("style");
      clone.querySelectorAll("rect[stroke='#e87d0d'], ellipse[stroke='#e87d0d'], rect[stroke='#a855f7']").forEach((el) => el.remove());
      clone.querySelectorAll("[display='none']").forEach((el) => el.remove());
      const xml = new XMLSerializer().serializeToString(clone);
      const img = new Image();
      img.onload = () => {
        ctx.drawImage(img, 0, 0, W, H);
        busy = false;
      };
      img.onerror = () => {
        busy = false;
      };
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`;
    }, 1000 / 24);

    rec.onstop = () => {
      done = true;
      window.clearInterval(iv);
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${slug(name)}-${suffix}.webm`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      useStudioDirector.getState().addTake({
        title: `${name || (suffix === "autodraft" ? "AutoDraft 2D" : "2D Flat")} (${dur.toFixed(1)}s)`,
        url,
        styleLabel: suffix === "autodraft" ? "AutoDraft · 2D" : "2D · flat",
        ratio: adapter.aspect === "9:16" ? "9:16" : "16:9",
        durationSec: Math.max(1, Math.round(dur)),
      });
      stream.getTracks().forEach((t) => t.stop());
      try {
        audioCtx?.close();
      } catch {}
      adapter.setLoop(prevLoop);
      adapter.setRec("done", "Saved + sent to Video Editor");
      setTimeout(() => {
        if (adapter.getRec() === "done") adapter.setRec("idle", "");
      }, 4500);
    };

    adapter.onClockReset?.();
    adapter.setLoop(false);
    adapter.setT(0);
    adapter.setRec("recording", "Recording…");
    adapter.setPlaying(true);
    rec.start(250);
    window.setTimeout(() => {
      adapter.setPlaying(false);
      if (rec.state !== "inactive") rec.stop();
    }, (dur + 0.3) * 1000);
  };

  void startRecording();
  return null;
}

export function exportStage2D(name: string): string | null {
  const st = useStudio2d.getState();
  return exportSvgTimeline(name, "2d", {
    svg: stageSvg,
    aspect: st.aspect,
    clips: st.clips,
    audioClips: st.audioClips,
    cameraClips: st.cameraClips,
    loop: st.loop,
    rec: st.rec,
    setLoop: st.setLoop,
    setT: st.setT,
    setRec: st.setRec,
    setPlaying: st.setPlaying,
    getRec: () => useStudio2d.getState().rec,
    onClockReset: () => {
      clock2d.t = 0;
    },
  });
}

export { autoDraftSvg };
