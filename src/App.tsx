import { useEffect, useState } from "react";
import { Header } from "./ui/Header";
import { useStore } from "./store";
import { Studio2D } from "./twod/Studio2D";
import ToonStageApp from "./toonstage/App";
import { DirectorStageWorkspace } from "./mocaplab/StudioWorkspaces";
import { VideoEditorWorkspace } from "./mocaplab/VideoEditorWorkspace";
import { GlobalAnimStudio } from "./globalanim/GlobalAnimStudio";
import { DisplayScreen } from "./ui/DisplayScreen";
import { roomSync } from "./sync/roomSync";

export default function App() {
  const mode = useStore((s) => s.mode);
  const [isDisplayMode, setIsDisplayMode] = useState<boolean>(() => {
    if (typeof window !== "undefined") {
      const p = new URLSearchParams(window.location.search);
      return p.get("role") === "display" || p.get("display") === "monitor";
    }
    return false;
  });

  useEffect(() => {
    const unsub = roomSync.subscribe((st) => {
      setIsDisplayMode(st.role === "display");
    });
    return unsub;
  }, []);

  if (isDisplayMode) {
    return <DisplayScreen onExit={() => setIsDisplayMode(false)} />;
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#07080c] text-slate-200">
      <Header />

      {mode === "global" ? (
        <GlobalAnimStudio />
      ) : mode === "live3d" ? (
        <DirectorStageWorkspace stageKind="3d" />
      ) : mode === "live2d" ? (
        <DirectorStageWorkspace stageKind="2d" />
      ) : mode === "editor" ? (
        <VideoEditorWorkspace />
      ) : mode === "3dflat" ? (
        <ToonStageApp />
      ) : (
        <Studio2D />
      )}
    </div>
  );
}
