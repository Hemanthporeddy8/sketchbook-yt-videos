import { useEffect } from "react";
import { Stage3DFlat } from "./Stage3DFlat";
import { Timeline2D } from "../twod/Timeline2D";
import { Studio2DLeft, Inspector2D } from "../twod/Panels2D";
import { useStudio2d } from "../twod/store2d";
import { clock2d, projectDuration } from "../twod/anim2d";

/**
 * 3D · flat Studio: shares the exact intuitive Library, Actions, Speech/Voice,
 * Callout Pins, Multi-Track Timeline & Camera Cuts workflow of 2D · flat,
 * rendered in real interactive 3D WebGL with realistic stylized characters and sets.
 */
export function Studio3DFlat() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      const st = useStudio2d.getState();
      if (e.key === " ") {
        e.preventDefault();
        if (st.playing) st.setPlaying(false);
        else {
          if (clock2d.t >= projectDuration(st.clips, st.audioClips, st.cameraClips)) clock2d.t = 0;
          st.setPlaying(true);
        }
      }
      if (e.key === "Home") {
        clock2d.t = 0;
        st.setPlaying(false);
        st.setT(0);
      }
      if ((e.key === "Delete" || e.key === "Backspace") && st.selected) {
        e.preventDefault();
        st.removeSelected();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex min-h-0 flex-1">
      <Studio2DLeft />
      <main className="flex min-w-0 flex-1 flex-col">
        <Stage3DFlat />
        <Timeline2D />
      </main>
      <Inspector2D />
    </div>
  );
}
