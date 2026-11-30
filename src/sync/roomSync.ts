import { useStore } from "../store";
import { usePlayback } from "../playback";

export interface SyncPayload {
  type: "SYNC_FRAME" | "FULL_STATE" | "PING" | "PONG";
  room: string;
  senderId: string;
  time: number;
  playing: boolean;
  camPreset?: string;
  aspect?: string;
  worldId?: string;
  characters?: any[];
  clips?: any[];
  shapes?: any[];
  captions?: any[];
}

export type RoomRole = "none" | "host" | "display";

class RoomSyncManager {
  private localId: string = Math.random().toString(36).substring(2, 8);
  private roomCode: string | null = null;
  private role: RoomRole = "none";
  private channel: BroadcastChannel | null = null;
  private ws: WebSocket | null = null;
  private listeners: Set<(status: { connected: boolean; room: string | null; role: RoomRole; peerCount: number }) => void> = new Set();
  private peerCount: number = 0;
  private lastSentTime: number = -1;

  constructor() {
    // Check URL parameters on startup
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const urlRoom = params.get("room");
      const urlRole = params.get("role") as RoomRole;
      if (urlRoom && urlRole === "display") {
        setTimeout(() => {
          this.joinRoom(urlRoom, "display");
        }, 300);
      }
    }
  }

  public getRoomCode(): string | null {
    return this.roomCode;
  }

  public getRole(): RoomRole {
    return this.role;
  }

  public isConnected(): boolean {
    return !!this.roomCode && (this.channel !== null || (this.ws !== null && this.ws.readyState === WebSocket.OPEN));
  }

  public getPeerCount(): number {
    return this.peerCount;
  }

  public subscribe(cb: (status: { connected: boolean; room: string | null; role: RoomRole; peerCount: number }) => void) {
    this.listeners.add(cb);
    cb({
      connected: this.isConnected(),
      room: this.roomCode,
      role: this.role,
      peerCount: this.peerCount,
    });
    return () => {
      this.listeners.delete(cb);
    };
  }

  private notify() {
    const status = {
      connected: this.isConnected(),
      room: this.roomCode,
      role: this.role,
      peerCount: this.peerCount,
    };
    this.listeners.forEach((cb) => cb(status));
  }

  /** Generates or sets a 4-digit Smart Room Code. */
  public createHostRoom(customCode?: string): string {
    const code = customCode || Math.floor(1000 + Math.random() * 9000).toString();
    this.leaveRoom();
    this.roomCode = code;
    this.role = "host";
    this.initConnections(code);
    this.notify();
    this.broadcastFullState();
    return code;
  }

  /** Joins an existing Smart Room Code as Display Monitor. */
  public joinRoom(code: string, role: RoomRole = "display") {
    const cleanCode = code.trim().toUpperCase();
    this.leaveRoom();
    this.roomCode = cleanCode;
    this.role = role;
    this.initConnections(cleanCode);
    this.notify();

    // Request full state from host
    this.send({
      type: "PING",
      room: cleanCode,
      senderId: this.localId,
      time: 0,
      playing: false,
    });
  }

  public leaveRoom() {
    if (this.channel) {
      try {
        this.channel.close();
      } catch {}
      this.channel = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {}
      this.ws = null;
    }
    this.roomCode = null;
    this.role = "none";
    this.peerCount = 0;
    this.notify();
  }

  private initConnections(code: string) {
    // 1. Local BroadcastChannel for 0ms lag across tabs / pop-outs / dual monitors
    try {
      this.channel = new BroadcastChannel(`pixelstage_room_${code}`);
      this.channel.onmessage = (ev) => {
        this.handleMessage(ev.data);
      };
    } catch (e) {
      console.warn("BroadcastChannel not supported", e);
    }

    // 2. Open public WebSocket for cross-device wireless pairing over Wi-Fi
    try {
      this.setupWebSocketRelay(code);
    } catch (e) {
      console.warn("WebSocket relay init error", e);
    }
  }

  private lastNetSentAt = 0;
  private lastNetPlaying: boolean | null = null;

  private setupWebSocketRelay(code: string) {
    // Using ntfy.sh free public WebSocket endpoint for real-time room streaming
    try {
      const topic = `editroy_room_${code.toLowerCase()}`;
      const socket = new WebSocket(`wss://ntfy.sh/${topic}/ws`);
      this.ws = socket;

      socket.onopen = () => {
        this.notify();
        if (this.role === "host") {
          this.broadcastFullState();
        } else {
          this.send({
            type: "PING",
            room: code,
            senderId: this.localId,
            time: 0,
            playing: false,
          });
        }
      };

      socket.onmessage = (event) => {
        try {
          const raw = JSON.parse(event.data);
          if (raw.event === "message" && raw.message) {
            const payload: SyncPayload = JSON.parse(raw.message);
            this.handleMessage(payload);
          }
        } catch {
          // Non-JSON packet
        }
      };

      socket.onerror = () => {
        // Socket closed, will rely on BroadcastChannel
      };
    } catch {}
  }

  private send(payload: SyncPayload, forceNetwork = false) {
    if (this.channel) {
      try {
        this.channel.postMessage(payload);
      } catch {}
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.roomCode) {
      const now = performance.now();
      const stateFlipped = payload.type === "SYNC_FRAME" && this.lastNetPlaying !== payload.playing;
      const shouldSendNet =
        forceNetwork ||
        payload.type !== "SYNC_FRAME" ||
        stateFlipped ||
        now - this.lastNetSentAt > 900;

      if (!shouldSendNet) return;
      this.lastNetSentAt = now;
      if (payload.type === "SYNC_FRAME") this.lastNetPlaying = payload.playing;

      try {
        const topic = `editroy_room_${this.roomCode.toLowerCase()}`;
        fetch(`https://ntfy.sh/${topic}`, {
          method: "POST",
          body: JSON.stringify(payload),
          headers: { "Content-Type": "text/plain" },
        }).catch(() => {});
      } catch {}
    }
  }

  private handleMessage(payload: SyncPayload) {
    if (!payload || payload.senderId === this.localId || payload.room !== this.roomCode) return;

    if (payload.type === "PING") {
      this.peerCount = Math.max(1, this.peerCount + 1);
      this.notify();
      if (this.role === "host") {
        this.broadcastFullState();
      }
      return;
    }

    if (payload.type === "PONG") {
      this.peerCount = Math.max(1, this.peerCount + 1);
      this.notify();
      return;
    }

    // Display receives state updates from Host
    if (this.role === "display") {
      this.peerCount = 1;
      this.notify();

      // Sync playback time & playing state (allow local 60fps clock to run without fighting small drift)
      const pb = usePlayback.getState();
      if (Math.abs(pb.time - payload.time) > 0.25 || pb.playing !== payload.playing) {
        usePlayback.setState({
          time: payload.time,
          playing: payload.playing,
        });
      }

      // Sync full scene definition if provided
      if (payload.type === "FULL_STATE") {
        const st = useStore.getState();
        if (payload.aspect && payload.aspect !== st.aspect) {
          st.setAspect(payload.aspect as any);
        }
        if (payload.camPreset) {
          st.setCamPreset(payload.camPreset);
        }
        if (payload.characters) {
          useStore.setState({ characters: payload.characters });
        }
        if (payload.clips) {
          useStore.setState({ clips: payload.clips });
        }
        if (payload.shapes) {
          useStore.setState({ shapes: payload.shapes });
        }
        if (payload.captions) {
          useStore.setState({ captions: payload.captions });
        }
        if (payload.worldId && payload.worldId !== st.worldId) {
          st.setWorld(payload.worldId);
        }
      }
    }
  }

  /** Host broadcasts current playback frame (called on playback tick / scrub). */
  public broadcastPlayback(time: number, playing: boolean) {
    if (this.role !== "host" || !this.roomCode) return;
    // Throttle to 30fps if time didn't change much
    if (Math.abs(time - this.lastSentTime) < 0.03 && !playing) return;
    this.lastSentTime = time;

    this.send({
      type: "SYNC_FRAME",
      room: this.roomCode,
      senderId: this.localId,
      time: Math.round(time * 100) / 100,
      playing,
    });
  }

  /** Host broadcasts complete scene state (characters, clips, camera, aspect). */
  public broadcastFullState() {
    if (this.role !== "host" || !this.roomCode) return;
    const st = useStore.getState();
    const pb = usePlayback.getState();

    this.send({
      type: "FULL_STATE",
      room: this.roomCode,
      senderId: this.localId,
      time: pb.time,
      playing: pb.playing,
      camPreset: st.camCmd.preset,
      aspect: st.aspect,
      worldId: st.worldId,
      characters: st.characters,
      clips: st.clips,
      shapes: st.shapes,
      captions: st.captions,
    });
  }
}

export const roomSync = new RoomSyncManager();
