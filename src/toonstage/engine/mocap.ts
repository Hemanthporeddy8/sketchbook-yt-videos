import type { MocapFrame } from '../types/studio';

interface MediaPipeModule {
  FilesetResolver: { forVisionTasks: (url: string) => Promise<unknown> };
  FaceLandmarker: {
    createFromOptions: (fs: unknown, opts: unknown) => Promise<{
      detectForVideo: (v: HTMLVideoElement, t: number) => {
        faceLandmarks: Array<Array<{ x: number; y: number }>>;
        faceBlendshapes: Array<{ categories: Array<{ categoryName: string; score: number }> }>;
      };
    }>;
  };
  PoseLandmarker: {
    createFromOptions: (fs: unknown, opts: unknown) => Promise<{
      detectForVideo: (v: HTMLVideoElement, t: number) => {
        landmarks: Array<Array<{ x: number; y: number; visibility?: number }>>;
      };
    }>;
  };
}

export class MocapController {
  private stream: MediaStream | null = null;
  private video: HTMLVideoElement | null = null;
  private faceLandmarker: Awaited<ReturnType<MediaPipeModule['FaceLandmarker']['createFromOptions']>> | null = null;
  private poseLandmarker: Awaited<ReturnType<MediaPipeModule['PoseLandmarker']['createFromOptions']>> | null = null;
  private seenVideoTime = -1;
  public liveFrame: MocapFrame | null = null;
  public active = false;
  public fullBody = false;

  public async start(
    videoEl: HTMLVideoElement,
    fullBody: boolean,
    onStatus: (text: string) => void,
    onMicStream: (stream: MediaStream) => void,
  ): Promise<boolean> {
    try {
      this.fullBody = fullBody;
      this.video = videoEl;
      if (!this.stream) {
        onStatus('Requesting camera access...');
        this.stream = await navigator.mediaDevices
          .getUserMedia({ video: true, audio: true })
          .catch(() => navigator.mediaDevices.getUserMedia({ video: true }));
        this.video.srcObject = this.stream;
        await this.video.play();
        onMicStream(this.stream);
      }

      onStatus(fullBody ? 'Loading face & body tracking...' : 'Loading face tracking...');
      const V = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
      const M = 'https://storage.googleapis.com/mediapipe-models/';
      const mp = (await import(/* @vite-ignore */ `${V}/vision_bundle.mjs`)) as MediaPipeModule;
      const fs = await mp.FilesetResolver.forVisionTasks(`${V}/wasm`);

      this.faceLandmarker = await mp.FaceLandmarker.createFromOptions(fs, {
        baseOptions: {
          modelAssetPath: `${M}face_landmarker/face_landmarker/float16/1/face_landmarker.task`,
        },
        runningMode: 'VIDEO',
        outputFaceBlendshapes: true,
      });

      if (fullBody) {
        this.poseLandmarker = await mp.PoseLandmarker.createFromOptions(fs, {
          baseOptions: {
            modelAssetPath: `${M}pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task`,
          },
          runningMode: 'VIDEO',
        });
      } else {
        this.poseLandmarker = null;
      }

      this.liveFrame = {};
      this.active = true;
      this.seenVideoTime = -1;
      onStatus(fullBody ? 'Full-body tracking live.' : 'Face tracking live.');
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      onStatus(`Mocap unavailable: ${msg}`);
      return false;
    }
  }

  public sample(): MocapFrame | null {
    if (!this.active || !this.video || !this.faceLandmarker || !this.liveFrame) return null;
    if (this.video.readyState < 2 || this.video.currentTime === this.seenVideoTime) {
      return this.liveFrame;
    }
    this.seenVideoTime = this.video.currentTime;
    const ts = performance.now();

    try {
      const faceRes = this.faceLandmarker.detectForVideo(this.video, ts);
      const L = faceRes.faceLandmarks?.[0];
      const cats = faceRes.faceBlendshapes?.[0]?.categories;
      if (L && cats) {
        const b: Record<string, number> = {};
        for (let i = 0; i < cats.length; i++) {
          b[cats[i].categoryName] = cats[i].score;
        }
        const midX = (L[234].x + L[454].x) / 2;
        const headH = Math.max(0.01, L[152].y - L[10].y);
        const headW = Math.max(0.01, L[454].x - L[234].x);
        this.liveFrame.h = [
          ((L[1].y - (L[10].y + L[152].y) / 2) / headH - 0.1) * 3,
          (-(L[1].x - midX) / headW) * 2.2,
          Math.atan2(L[263].y - L[33].y, L[263].x - L[33].x),
        ];
        this.liveFrame.m = 0.04 + (b.jawOpen || 0) * 0.3;
        this.liveFrame.w = 0.22 * (1 + (b.mouthSmileLeft || 0) * 0.8 - (b.mouthPucker || 0) * 0.5);
        this.liveFrame.br = ((b.browInnerUp || 0) - (b.browDownLeft || 0)) * 0.6;
        this.liveFrame.e0 = 0.13 * (1 - (b.eyeBlinkLeft || 0)) + 0.01;
        this.liveFrame.e1 = 0.13 * (1 - (b.eyeBlinkRight || 0)) + 0.01;
      }

      if (this.poseLandmarker) {
        const P = this.poseLandmarker.detectForVideo(this.video, ts).landmarks?.[0];
        if (P) {
          const vw = this.video.videoWidth || 640;
          const vh = this.video.videoHeight || 480;
          const ang = (a: number, bIdx: number) =>
            (P[bIdx].visibility ?? 0) > 0.5
              ? Math.atan2((P[a].x - P[bIdx].x) * vw, (P[bIdx].y - P[a].y) * vh)
              : 0;
          this.liveFrame.b = [
            ang(11, 13),
            ang(13, 15),
            ang(12, 14),
            ang(14, 16),
            ang(23, 25),
            ang(25, 27),
            ang(24, 26),
            ang(26, 28),
          ];
        }
      }
    } catch {
      // Ignore single transient detection error
    }

    return this.liveFrame;
  }

  public stop(): void {
    this.active = false;
    this.liveFrame = null;
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
  }
}
