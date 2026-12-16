import { useEffect, useState } from "react";
import { Header } from "./ui/Header";
import { LeftPanel } from "./ui/LeftPanel";
import { RightPanel } from "./ui/RightPanel";
import { Timeline } from "./ui/Timeline";
import { SceneView } from "./three/SceneView";
import { useStore, sceneEnd } from "./store";
import { usePlayback } from "./playback";
import { SandboxView } from "./sandbox/SandboxView";
import { SandboxLeft } from "./sandbox/SandboxLeft";
import { SandboxRight } from "./sandbox/SandboxRight";
import { MenuBar, StatusBar, ToolStrip } from "./sandbox/Chrome";
import { Studio2D } from "./twod/Studio2D";
import { AutoDraftStudio } from "./autodraft/AutoDraftStudio";
import { Studio2DWorkspace } from "./studio2d/Studio2DWorkspace";
import { MocapShowcase } from "./mocaplab/MocapShowcase";
import { DirectorStageWorkspace } from "./mocaplab/StudioWorkspaces";
import { VideoEditorWorkspace } from "./mocaplab/VideoEditorWorkspace";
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

  useFilmShortcuts(mode === "film" && !isDisplayMode);

  if (isDisplayMode) {
    return <DisplayScreen onExit={() => setIsDisplayMode(false)} />;
  }

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#07080c] text-slate-200">
      <Header />

      {mode === "live3d" ? (
        <DirectorStageWorkspace stageKind="3d" />
      ) : mode === "live2d" ? (
        <DirectorStageWorkspace stageKind="2d" />
      ) : mode === "editor" ? (
        <VideoEditorWorkspace />
      ) : mode === "mocaplab" ? (
        <MocapShowcase />
      ) : mode === "2d" ? (
        <Studio2D />
      ) : mode === "autodraft" ? (
        <AutoDraftStudio />
      ) : mode === "studio2d" ? (
        <Studio2DWorkspace />
      ) : mode === "film" ? (
        <div className="flex min-h-0 flex-1">
          <LeftPanel />
          <main className="flex min-w-0 flex-1 flex-col">
            <SceneView />
            <Timeline />
          </main>
          <RightPanel />
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <MenuBar />
          <div className="flex min-h-0 flex-1">
            <ToolStrip />
            <SandboxLeft />
            <SandboxView />
            <SandboxRight />
          </div>
          <StatusBar />
        </div>
      )}
    </div>
  );
}

/** Film-only shortcuts. Live 3D/2D, Sandbox, and 2D studios have their own controls. */
function useFilmShortcuts(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      const st = useStore.getState();
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      if (mod && key === "z") {
        e.preventDefault();
        st.undo();
        return;
      }
      if (e.key === " ") {
        e.preventDefault();
        const p = usePlayback.getState();
        if (p.rec === "recording") return;
        if (p.playing) usePlayback.setState({ playing: false });
        else {
          if (p.time >= sceneEnd(st.clips, st.captions)) usePlayback.setState({ time: 0 });
          usePlayback.setState({ playing: true });
        }
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && st.selectedClipId) {
        e.preventDefault();
        st.removeClip(st.selectedClipId);
        return;
      }
      if (key === "g" && !mod) st.setGizmo("translate");
      if (key === "r" && !mod) st.setGizmo("rotate");
      if (key === "s" && !mod) st.setGizmo("scale");
      if (key === "b" && !mod) st.setMode("sandbox");
      if (e.key === "Escape") {
        st.selectChar(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]);
}
