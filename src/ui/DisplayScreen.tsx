import { useEffect, useState } from "react";
import { Maximize2, Minimize2, LogOut, Tv, Radio } from "lucide-react";
import { SceneView } from "../three/SceneView";
import { roomSync } from "../sync/roomSync";
import { useStore } from "../store";

interface DisplayScreenProps {
  onExit: () => void;
}

export function DisplayScreen({ onExit }: DisplayScreenProps) {
  const [roomCode, setRoomCode] = useState<string>(roomSync.getRoomCode() || "");
  const [peerCount, setPeerCount] = useState<number>(roomSync.getPeerCount());
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const aspect = useStore((s) => s.aspect);

  useEffect(() => {
    const unsub = roomSync.subscribe((st) => {
      setRoomCode(st.room || "");
      setPeerCount(st.peerCount);
    });
    return unsub;
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void document.documentElement.requestFullscreen?.();
    }
  };

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-black flex flex-col items-center justify-center">
      {/* 3D Scene in clean theater mode */}
      <div className="w-full h-full flex items-center justify-center">
        <SceneView />
      </div>

      {/* Floating Director Pill (Top-Right) */}
      <div className="fixed top-3 right-3 z-50 flex items-center gap-2 rounded-full border border-white/15 bg-black/80 px-3 py-1.5 backdrop-blur-md shadow-2xl">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-cyan-300">
          <Tv className="h-3.5 w-3.5" />
          <span>Room #{roomCode || "----"}</span>
        </div>

        <span className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium">
          <Radio className="h-3 w-3 animate-pulse" />
          <span>Live Sync</span>
        </span>

        <span className="h-3 w-[1px] bg-white/20" />

        <button
          onClick={toggleFullscreen}
          className="flex items-center gap-1 rounded-full p-1 text-slate-300 hover:text-white hover:bg-white/10 transition"
          title="Toggle Fullscreen"
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>

        <button
          onClick={() => {
            roomSync.leaveRoom();
            onExit();
          }}
          className="flex items-center gap-1 rounded-full bg-red-500/20 px-2 py-0.5 text-[10.5px] font-bold text-red-300 hover:bg-red-500/30 transition"
          title="Exit Display Mode"
        >
          <LogOut className="h-3 w-3" />
          <span>Exit</span>
        </button>
      </div>
    </div>
  );
}
