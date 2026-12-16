import { create } from "zustand";
import { ensureModels, getFaceLandmarker, getPoseLandmarker, solveFace } from "../mocap/engine";
import type { IKTargetsState, SmartBonesState } from "./studioTypes";

export interface LiveMocap2DState {
  active: boolean;
  micActive: boolean;
  recording: boolean;
  loading: boolean;
  error: string | null;
  micLevel: number;
  smart: SmartBonesState | null;
  ik: Partial<IKTargetsState> | null;
}

export const useMocap2D = create<LiveMocap2DState>()(() => ({
  active: false,
  micActive: false,
  recording: false,
  loading: false,
  error: null,
  micLevel: 0,
  smart: null,
  ik: null,
}));

export const liveMocap2DBuffer: {
  smart: SmartBonesState | null;
  ik: Partial<IKTargetsState> | null;
  micLevel: number;
} = {
  smart: null,
  ik: null,
  micLevel: 0,
};

let stream: MediaStream | null = null;
let videoEl: HTMLVideoElement | null = null;
let audioCtx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
let audioData: Uint8Array<ArrayBuffer> | null = null;
let rafId = 0;
let lastVideoTs = -1;

export function getMocapPreviewVideo() {
  return videoEl;
}

let studio2dSessionToken = 0;

export async function startMocap2D(options: { webcam: boolean; mic: boolean }) {
  stopMocap2D();
  const myToken = ++studio2dSessionToken;
  useMocap2D.setState({ loading: true, error: null });

  try {
    const acquired = await navigator.mediaDevices.getUserMedia({
      video: options.webcam ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" } : false,
      audio: options.mic,
    });

    if (myToken !== studio2dSessionToken) {
      acquired.getTracks().forEach((t) => {
        t.enabled = false;
        t.stop();
      });
      return;
    }

    stream = acquired;

    if (options.mic) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AC();
      const src = audioCtx.createMediaStreamSource(stream);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      audioData = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount));
    }

    if (options.webcam) {
      videoEl = document.createElement("video");
      videoEl.srcObject = stream;
      videoEl.playsInline = true;
      videoEl.muted = true;
      await videoEl.play().catch(() => {});
      await ensureModels();
      if (myToken !== studio2dSessionToken) {
        stopMocap2D();
        return;
      }
    }

    useMocap2D.setState({
      active: true,
      micActive: options.mic,
      loading: false,
      error: null,
    });

    const loop = () => {
      if (!useMocap2D.getState().active) return;

      let micAmp = 0;
      if (analyser && audioData) {
        analyser.getByteTimeDomainData(audioData);
        let sum = 0;
        for (let i = 0; i < audioData.length; i++) {
          const d = (audioData[i] - 128) / 128;
          sum += d * d;
        }
        micAmp = Math.min(1, Math.sqrt(sum / audioData.length) * 4.2);
      }
      liveMocap2DBuffer.micLevel = micAmp;

      if (videoEl && videoEl.readyState >= 2) {
        const ts = performance.now();
        if (ts > lastVideoTs) {
          lastVideoTs = ts;
          const aspect = (videoEl.videoWidth || 640) / (videoEl.videoHeight || 480);
          const flm = getFaceLandmarker();
          const plm = getPoseLandmarker();

          if (flm) {
            const fres = flm.detectForVideo(videoEl, ts);
            const fl = fres.faceLandmarks?.[0];
            if (fl && fl.length >= 460) {
              const bs = fres.faceBlendshapes?.[0]?.categories;
              const solved = solveFace(fl, bs, aspect);
              const earMid = (fl[234].x + fl[454].x) / 2;
              const earW = Math.max(0.05, Math.abs(fl[454].x - fl[234].x));
              const headTurn = Math.max(-1, Math.min(1, ((earMid - fl[1].x) / earW) * 2.2));
              const headTilt = Math.max(-24, Math.min(24, (solved.roll * 180) / Math.PI));
              const browMood = Math.max(-1, Math.min(1, solved.state.browUp * 1.4 - solved.state.angry * 1.3));
              const smile = Math.max(-1, Math.min(1, solved.state.smile * 1.3 - solved.state.frown * 1.2));
              const mouthOpen = Math.max(solved.state.jaw, micAmp);

              liveMocap2DBuffer.smart = {
                headTurn,
                headTilt,
                bodyTurn: headTurn * 0.45,
                eyeLookX: -solved.state.lookX,
                eyeLookY: -solved.state.lookY,
                browMood,
                smile,
                mouthOpen,
                blinkL: solved.state.blinkL > 0.45 ? 1 : 0,
                blinkR: solved.state.blinkR > 0.45 ? 1 : 0,
              };
            }
          }

          if (plm) {
            const pres = plm.detectForVideo(videoEl, ts);
            const pl = pres.landmarks?.[0];
            if (pl && pl.length > 16) {
              const ls = pl[11];
              const rs = pl[12];
              const lw = pl[15];
              const rw = pl[16];
              if (ls && rs && lw && rw) {
                // Mirror webcam wrists into local puppet IK coordinates (-180..+180)
                const handL: [number, number] = [
                  Math.max(-160, Math.min(160, -(lw.x - rs.x) * 320 - 40)),
                  Math.max(-190, Math.min(90, (lw.y - rs.y) * 260 - 70)),
                ];
                const handR: [number, number] = [
                  Math.max(-160, Math.min(160, -(rw.x - ls.x) * 320 + 40)),
                  Math.max(-190, Math.min(90, (rw.y - ls.y) * 260 - 70)),
                ];
                liveMocap2DBuffer.ik = { handL, handR };
              }
            }
          }
        }
      } else if (options.mic) {
        // Mic-only lip-sync mode
        liveMocap2DBuffer.smart = {
          headTurn: 0,
          headTilt: 0,
          bodyTurn: 0,
          eyeLookX: 0,
          eyeLookY: 0,
          browMood: micAmp * 0.35,
          smile: 0.25,
          mouthOpen: micAmp,
          blinkL: 0,
          blinkR: 0,
        };
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
  } catch (err) {
    stopMocap2D();
    useMocap2D.setState({
      loading: false,
      active: false,
      error: err instanceof Error ? err.message : "Could not access webcam or microphone.",
    });
  }
}

export function stopMocap2D() {
  studio2dSessionToken++;
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  if (stream) {
    stream.getTracks().forEach((t) => {
      t.enabled = false;
      t.stop();
    });
    stream = null;
  }
  if (videoEl) {
    try {
      videoEl.pause();
    } catch {
      // ignore
    }
    videoEl.srcObject = null;
    try {
      videoEl.load();
    } catch {
      // ignore
    }
    videoEl = null;
  }
  if (audioCtx) {
    void audioCtx.close().catch(() => {});
    audioCtx = null;
  }
  analyser = null;
  audioData = null;
  liveMocap2DBuffer.smart = null;
  liveMocap2DBuffer.ik = null;
  liveMocap2DBuffer.micLevel = 0;
  useMocap2D.setState({
    active: false,
    micActive: false,
    recording: false,
    loading: false,
    micLevel: 0,
    smart: null,
    ik: null,
  });
}
