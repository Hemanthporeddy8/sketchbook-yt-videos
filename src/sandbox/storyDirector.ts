import * as THREE from "three";
import { useSandbox, type BeatSoundCue, type StoryBeat } from "./sandboxStore";
import { sim, stepWalker, WALK_SPEED } from "./sim";
import { resetActorPoses, script, stopScene, testPerform } from "./scripts";
import { speakBrowser } from "../twod/speech2d";

/*
 * Story Director: plays multi-beat cinematic sequences inside Sandbox 3D.
 * Drives camera framing, character walking/expressions/gestures, dialogue subtitles,
 * browser TTS speech, and Web Audio procedural sound cues.
 */

let audioCtx: AudioContext | null = null;
function getAudioCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!audioCtx) {
    const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctor) audioCtx = new Ctor();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

export function playStoryCue(cue: BeatSoundCue) {
  if (cue === "none") return;
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;

  if (cue === "chime") {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.001, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.08, now + i * 0.08 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.08 + 0.65);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.7);
    });
    return;
  }

  if (cue === "whoosh") {
    const len = Math.floor(ctx.sampleRate * 0.35);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(280, now);
    filter.frequency.exponentialRampToValueAtTime(1400, now + 0.16);
    filter.frequency.exponentialRampToValueAtTime(420, now + 0.34);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    return;
  }

  if (cue === "footsteps") {
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.28;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(135, t);
      osc.frequency.exponentialRampToValueAtTime(48, t + 0.08);
      gain.gain.setValueAtTime(0.12, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.1);
    }
    return;
  }

  if (cue === "dramatic") {
    [110, 146.83, 164.81].forEach((freq) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now);
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.setValueAtTime(620, now);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.15);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.15);
      osc.connect(lp).connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 1.2);
    });
  }
}

export const storyRuntime = {
  idx: 0,
  elapsed: 0,
  enteredIdx: -1,
};

function enterBeat(idx: number) {
  const st = useSandbox.getState();
  const beat = st.storyBeats[idx];
  if (!beat) return;

  storyRuntime.idx = idx;
  storyRuntime.elapsed = 0;
  storyRuntime.enteredIdx = idx;

  // Determine display speaker name
  const speakerActor =
    beat.speakerId && beat.speakerId !== "narrator"
      ? st.actors.find((a) => a.id === beat.speakerId)
      : undefined;
  const speakerLabel =
    beat.speakerId === "narrator"
      ? "Narrator"
      : speakerActor
        ? speakerActor.name
        : "";

  // Drive character expression, stance/gesture, bubble, and speech
  const targetActorId = speakerActor?.id || (beat.cameraMode === "actor" ? beat.cameraTargetId : "");
  if (targetActorId) {
    if (beat.expression) script.expr.set(targetActorId, beat.expression);
    if (beat.gesture !== "none" || beat.stance !== "stand") {
      testPerform(targetActorId, beat.stance || "stand", beat.gesture || "none", Math.max(2, beat.duration));
    }
    if (beat.line.trim()) {
      script.bubbles.set(targetActorId, { text: beat.line, until: sim.t + Math.max(2, beat.duration) });
    }
  }

  if (beat.line.trim()) {
    speakBrowser(beat.line, { expression: beat.expression || "neutral" });
  }
  playStoryCue(beat.soundCue);

  st.setStoryState(true, idx, {
    title: beat.title || `Beat ${idx + 1}`,
    speaker: speakerLabel,
    text: beat.line,
  });
}

export function startStory(fromIdx = 0) {
  const st = useSandbox.getState();
  if (!st.storyBeats.length) return;
  if (st.play) st.setPlay(false);
  if (st.scriptRunning) stopScene();
  resetActorPoses();
  st.setCamMode("orbit");
  const idx = Math.max(0, Math.min(fromIdx, st.storyBeats.length - 1));
  storyRuntime.enteredIdx = -1;
  enterBeat(idx);
}

export function stopStory() {
  storyRuntime.enteredIdx = -1;
  storyRuntime.elapsed = 0;
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  resetActorPoses();
  useSandbox.getState().setStoryState(false, 0, null);
}

export function jumpToBeat(idx: number) {
  const st = useSandbox.getState();
  if (!st.storyBeats.length) return;
  const clamped = Math.max(0, Math.min(idx, st.storyBeats.length - 1));
  if (!st.storyPlaying) {
    startStory(clamped);
    return;
  }
  storyRuntime.enteredIdx = -1;
  enterBeat(clamped);
}

export function tickStory(dt: number, objs: typeof useSandbox.prototype.objects, blocks: Record<string, string>) {
  const st = useSandbox.getState();
  if (!st.storyPlaying) return;
  const beat = st.storyBeats[storyRuntime.idx];
  if (!beat) {
    stopStory();
    return;
  }

  if (storyRuntime.enteredIdx !== storyRuntime.idx) {
    enterBeat(storyRuntime.idx);
  }

  storyRuntime.elapsed += dt;

  // Move speaker / target actor smoothly if moveToX / moveToZ is authored
  const actorId =
    beat.speakerId && beat.speakerId !== "narrator"
      ? beat.speakerId
      : beat.cameraMode === "actor"
        ? beat.cameraTargetId
        : "";
  if (actorId && beat.moveToX !== undefined && beat.moveToZ !== undefined) {
    const w = sim.walkers.get(actorId);
    if (w) {
      const dx = beat.moveToX - w.x;
      const dz = beat.moveToZ - w.z;
      const dist = Math.hypot(dx, dz);
      const ctx = { objs, blocks, t: sim.t };
      if (dist > 0.25) {
        stepWalker(w, dt, ctx, dx, dz, WALK_SPEED * 0.9, false);
      } else {
        stepWalker(w, dt, ctx, 0, 0, 0, false);
      }
    }
  }

  if (storyRuntime.elapsed >= Math.max(1, beat.duration)) {
    const nextIdx = storyRuntime.idx + 1;
    if (nextIdx >= st.storyBeats.length) {
      stopStory();
    } else {
      enterBeat(nextIdx);
    }
  }
}

/** Computes desired camera position & look-at target for the currently playing Story Beat. */
export function evalStoryCamera(
  outPos: THREE.Vector3,
  outTarget: THREE.Vector3,
  beat: StoryBeat,
  elapsed: number,
) {
  const st = useSandbox.getState();

  if (beat.cameraMode === "actor") {
    const id = beat.cameraTargetId || (beat.speakerId !== "narrator" ? beat.speakerId : st.actors[0]?.id);
    const w = id ? sim.walkers.get(id) : undefined;
    const a = id ? st.actors.find((x) => x.id === id) : undefined;
    const ax = w?.x ?? a?.startX ?? 0;
    const ay = w?.y ?? 0;
    const az = w?.z ?? a?.startZ ?? 0;
    const yaw = w?.yaw ?? a?.startYaw ?? 0;
    const drift = Math.sin(elapsed * 0.45) * 0.35;
    outTarget.set(ax, ay + 1.25, az);
    outPos.set(
      ax + Math.sin(yaw + 0.35 + drift) * 4.2,
      ay + 2.05,
      az + Math.cos(yaw + 0.35 + drift) * 4.2,
    );
    return;
  }

  if (beat.cameraMode === "object") {
    const obj = st.objects.find((o) => o.id === beat.cameraTargetId) ?? st.objects[0];
    const ox = obj?.position[0] ?? 0;
    const oy = (obj?.position[1] ?? 0) + 1.1;
    const oz = obj?.position[2] ?? 0;
    const ang = elapsed * 0.35 + 0.6;
    outTarget.set(ox, oy, oz);
    outPos.set(ox + Math.sin(ang) * 7.5, oy + 3.2, oz + Math.cos(ang) * 7.5);
    return;
  }

  if (beat.cameraMode === "birdseye") {
    const ang = elapsed * 0.18;
    outTarget.set(0, 0.5, 0);
    outPos.set(Math.sin(ang) * 18, 22, Math.cos(ang) * 18);
    return;
  }

  if (beat.cameraMode === "wide") {
    outTarget.set(0, 1.2, 0);
    outPos.set(0, 11, 24);
    return;
  }

  // orbit-sweep (default establishing shot)
  const ang = elapsed * 0.25 - 0.5;
  outTarget.set(0, 1.4, -1);
  outPos.set(Math.sin(ang) * 20, 9.5 + Math.sin(elapsed * 0.4) * 1.2, Math.cos(ang) * 20);
}
