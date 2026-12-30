export class StudioAudio {
  private ac: AudioContext | null = null;
  private dest: MediaStreamAudioDestinationNode | null = null;
  public muted = false;
  public aiVoice = false;

  public speakLine(text: string, speakerId: number): void {
    if (this.muted || !this.aiVoice || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.04;
      utter.pitch = speakerId === 0 ? 1.0 : speakerId % 3 === 0 ? 1.22 : speakerId % 2 === 0 ? 1.15 : 0.92;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // ignore SpeechSynthesis browser restrictions
    }
  }

  public stopVoice(): void {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }

  public ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ac) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return null;
        this.ac = new AudioCtx();
        this.dest = this.ac.createMediaStreamDestination();
      }
      if (this.ac.state === 'suspended') {
        this.ac.resume().catch(() => {});
      }
      return this.ac;
    } catch {
      return null;
    }
  }

  public getStreamTrack(): MediaStreamTrack | null {
    this.ensure();
    return this.dest?.stream.getAudioTracks()[0] ?? null;
  }

  public connectMicStream(stream: MediaStream): void {
    const ac = this.ensure();
    if (!ac || !this.dest) return;
    const track = stream.getAudioTracks()[0];
    if (!track) return;
    try {
      ac.createMediaStreamSource(stream).connect(this.dest);
    } catch {
      // ignore if already connected
    }
  }

  public blip(whoId: number): void {
    if (this.muted || !this.ac || !this.dest) return;
    try {
      const now = this.ac.currentTime;
      const osc = this.ac.createOscillator();
      const gain = this.ac.createGain();
      osc.type = 'triangle';
      const baseFreq = whoId % 2 === 1 ? 185 : 310;
      osc.frequency.setValueAtTime(baseFreq + Math.random() * 115, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.06);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.085);
      osc.connect(gain);
      gain.connect(this.ac.destination);
      gain.connect(this.dest);
      osc.start(now);
      osc.stop(now + 0.095);
    } catch {
      // ignore transient audio graph errors
    }
  }

  public dispose(): void {
    this.stopVoice();
    try {
      this.ac?.close();
    } catch {
      // ignore
    }
    this.ac = null;
    this.dest = null;
  }
}
