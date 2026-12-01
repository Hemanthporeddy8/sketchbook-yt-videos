/** Lightweight Web Audio synthesizer for AutoDraft Music & Cartoon Sound Effects. */

let ctx: AudioContext | null = null;
let bgTimer: number | null = null;
let activeMusicId: string | null = null;

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (AudioCtx) ctx = new AudioCtx();
  }
  if (ctx && ctx.state === "suspended") {
    void ctx.resume().catch(() => {});
  }
  return ctx;
}

export const SFX_ITEMS = [
  { id: "pop", label: "Pop", emoji: "🫧", desc: "UI bubble pop" },
  { id: "ding", label: "Ding", emoji: "🔔", desc: "Idea chime" },
  { id: "whoosh", label: "Whoosh", emoji: "💨", desc: "Fast swipe cut" },
  { id: "boing", label: "Boing", emoji: "🪀", desc: "Cartoon bounce" },
  { id: "ta-da", label: "Ta-Da!", emoji: "🎉", desc: "Success fanfare" },
  { id: "oops", label: "Oops", emoji: "📉", desc: "Sad slide down" },
] as const;

export const MUSIC_TRACKS = [
  { id: "none", label: "No Music", bpm: 0, vibe: "Muted background" },
  { id: "upbeat", label: "Upbeat Explainer", bpm: 118, vibe: "Cheerful marimba pulse" },
  { id: "lofi", label: "Chill Lo-Fi Story", bpm: 84, vibe: "Soft warm chords" },
  { id: "suspense", label: "Mystery Tension", bpm: 96, vibe: "Deep thriller bass" },
  { id: "comedy", label: "Cartoon Quirky", bpm: 132, vibe: "Playful bouncy staccato" },
] as const;

export function playCartoonSfx(id: string) {
  const audio = ac();
  if (!audio) return;
  const now = audio.currentTime;

  if (id === "pop") {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(340, now);
    o.frequency.exponentialRampToValueAtTime(920, now + 0.08);
    g.gain.setValueAtTime(0.25, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    o.connect(g).connect(audio.destination);
    o.start(now);
    o.stop(now + 0.12);
  } else if (id === "ding") {
    [1046.5, 1318.5].forEach((freq, i) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = "triangle";
      o.frequency.setValueAtTime(freq, now + i * 0.05);
      g.gain.setValueAtTime(0.18, now + i * 0.05);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45 + i * 0.05);
      o.connect(g).connect(audio.destination);
      o.start(now + i * 0.05);
      o.stop(now + 0.5 + i * 0.05);
    });
  } else if (id === "whoosh") {
    const bufferSize = Math.floor(audio.sampleRate * 0.28);
    const buffer = audio.createBuffer(1, bufferSize, audio.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    const src = audio.createBufferSource();
    src.buffer = buffer;
    const filter = audio.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(400, now);
    filter.frequency.exponentialRampToValueAtTime(2400, now + 0.22);
    const g = audio.createGain();
    g.gain.setValueAtTime(0.32, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    src.connect(filter).connect(g).connect(audio.destination);
    src.start(now);
  } else if (id === "boing") {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(190, now);
    o.frequency.exponentialRampToValueAtTime(620, now + 0.16);
    o.frequency.exponentialRampToValueAtTime(340, now + 0.34);
    g.gain.setValueAtTime(0.24, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    o.connect(g).connect(audio.destination);
    o.start(now);
    o.stop(now + 0.4);
  } else if (id === "ta-da") {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.type = "triangle";
      const t0 = now + i * 0.08;
      o.frequency.setValueAtTime(freq, t0);
      g.gain.setValueAtTime(0.16, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.42);
      o.connect(g).connect(audio.destination);
      o.start(t0);
      o.stop(t0 + 0.45);
    });
  } else {
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(420, now);
    o.frequency.exponentialRampToValueAtTime(150, now + 0.35);
    g.gain.setValueAtTime(0.12, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    o.connect(g).connect(audio.destination);
    o.start(now);
    o.stop(now + 0.4);
  }
}

export function stopBackgroundMusic() {
  if (bgTimer !== null) {
    window.clearInterval(bgTimer);
    bgTimer = null;
  }
  activeMusicId = null;
}

export function toggleBackgroundMusic(trackId: string): string | null {
  if (trackId === "none" || activeMusicId === trackId) {
    stopBackgroundMusic();
    return null;
  }
  stopBackgroundMusic();
  const audio = ac();
  if (!audio) return null;
  activeMusicId = trackId;

  const scales: Record<string, number[]> = {
    upbeat: [523.25, 659.25, 783.99, 659.25, 880, 783.99, 659.25, 587.33],
    lofi: [261.63, 329.63, 392.0, 493.88, 392.0, 329.63, 293.66, 349.23],
    suspense: [110, 116.54, 110, 130.81, 110, 103.83, 110, 146.83],
    comedy: [392, 440, 493.88, 523.25, 587.33, 523.25, 493.88, 392],
  };
  const notes = scales[trackId] ?? scales.upbeat;
  const intervalMs = trackId === "lofi" ? 420 : trackId === "suspense" ? 360 : 240;
  let step = 0;

  const tick = () => {
    const a = ac();
    if (!a || activeMusicId !== trackId) return;
    const freq = notes[step % notes.length];
    step++;
    const now = a.currentTime;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = trackId === "suspense" ? "sawtooth" : trackId === "lofi" ? "sine" : "triangle";
    o.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(trackId === "suspense" ? 0.045 : 0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (intervalMs / 1000) * 0.9);
    o.connect(g).connect(a.destination);
    o.start(now);
    o.stop(now + intervalMs / 1000);
  };

  tick();
  bgTimer = window.setInterval(tick, intervalMs);
  return trackId;
}
