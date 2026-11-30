import { useState } from "react";
import { Sparkles, X, Wand2, Film, Volume2, Video } from "lucide-react";
import { useStudio2d } from "./store2d";
import { useAutoDraft, adClock } from "../autodraft/autodraftStore";
import { SCENE_KINDS, DEFAULT_SCENE_PALETTE, appearanceFromIndex } from "./gen2d";
import { generateSpeechAudioTake } from "./speech2d";
import { clock2d } from "./anim2d";
import { uid } from "../lib/util";
import type { Actor2D, Aspect2D, CameraClip2D, Clip2D } from "./types2d";

interface ScriptToSceneModalProps {
  onClose: () => void;
  target?: "2d" | "autodraft";
}

const TEMPLATES = [
  {
    id: "explainer",
    label: "⚡ Tech / Science Explainer",
    sceneKind: 2, // City
    script: `Ava (happy): Ever wondered how solar panels turn sunlight into electricity?
Ben (surprised): Wait — it doesn't use any moving parts at all?!
Ava (excited): Exactly! Sunlight hits silicon cells and knocks electrons straight into motion!
Ben (laugh): That's brilliant! Clean energy right from the sky!`,
  },
  {
    id: "comedy",
    label: "🤣 Cartoon Comedy Skit",
    sceneKind: 3, // Room
    script: `Ava (happy): Ben, did you finish animating our YouTube Short yet?
Ben (nervous): Define... "finish"? I watched 40 cat videos for research!
Ava (angry): The deadline is in five minutes!!
Ben (surprised): Good news — I just clicked Script-to-Scene and finished it!`,
  },
  {
    id: "story",
    label: "🌟 Fact / Adventure Story",
    sceneKind: 5, // Space
    script: `Ava (excited): Welcome aboard! Today we are exploring deep space!
Ben (surprised): Whoa! Look at all those stars floating outside!
Ava (happy): Remember, you can zoom the camera and dub voices right inside AutoDraft 2D!`,
  },
];

interface ParsedLine {
  speaker: string;
  emotion: string;
  text: string;
}

function parseScript(raw: string): ParsedLine[] {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const out: ParsedLine[] = [];
  for (const line of lines) {
    // Match "Speaker (emotion): text" or "Speaker: text"
    const m = line.match(/^([A-Za-z0-9_ -]{1,24})(?:\s*\(([^)]+)\))?\s*:\s*(.+)$/);
    if (m) {
      out.push({
        speaker: m[1].trim(),
        emotion: (m[2] || "neutral").trim().toLowerCase(),
        text: m[3].trim(),
      });
    } else {
      out.push({
        speaker: out.length % 2 === 0 ? "Ava" : "Ben",
        emotion: "happy",
        text: line,
      });
    }
  }
  return out;
}

function mapEmotion(raw: string): { expression: string; gesture: string } {
  if (raw.includes("surpris") || raw.includes("shock")) return { expression: "surprised", gesture: "cheer" };
  if (raw.includes("angr") || raw.includes("mad")) return { expression: "angry", gesture: "point" };
  if (raw.includes("sad") || raw.includes("cry")) return { expression: "sad", gesture: "cry" };
  if (raw.includes("laugh") || raw.includes("fun")) return { expression: "laugh", gesture: "laugh" };
  if (raw.includes("excit")) return { expression: "happy", gesture: "fist-pump" };
  if (raw.includes("nerv") || raw.includes("scare") || raw.includes("fear")) return { expression: "surprised", gesture: "scratch-head" };
  if (raw.includes("think")) return { expression: "neutral", gesture: "think" };
  if (raw.includes("happ")) return { expression: "happy", gesture: "explain" };
  return { expression: "neutral", gesture: "explain" };
}

export function ScriptToSceneModal({ onClose, target = "autodraft" }: ScriptToSceneModalProps) {
  const currentAspect = useAutoDraft((s) => (target === "autodraft" ? s.aspect : useStudio2d.getState().aspect));
  const [scriptText, setScriptText] = useState(TEMPLATES[0].script);
  const [aspect, setAspect] = useState<Aspect2D>(currentAspect);
  const [sceneKind, setSceneKind] = useState<number>(0);
  const [autoCam, setAutoCam] = useState(true);
  const [autoDub, setAutoDub] = useState(false);
  const [building, setBuilding] = useState(false);

  const handleBuild = async () => {
    const parsed = parseScript(scriptText);
    if (parsed.length === 0) return;

    setBuilding(true);
    try {
      const palette = DEFAULT_SCENE_PALETTE[sceneKind] ?? 0;
      const speakerNames = Array.from(new Set(parsed.map((p) => p.speaker)));
      const centerW = aspect === "9:16" ? 720 : aspect === "1:1" ? 1080 : 1280;

      // Build clean cast positioned across stage facing toward center
      const newActors: Actor2D[] = speakerNames.map((name, i) => {
        const count = speakerNames.length;
        const spread = count === 1 ? 0.5 : i === 0 ? 0.34 : i === 1 ? 0.66 : (i + 1) / (count + 1);
        const x = Math.round(centerW * spread);
        const facing: 1 | -1 = x <= centerW * 0.5 ? 1 : -1;
        const lower = name.toLowerCase();
        const isGirl = i % 2 === 0 || lower.includes("ava") || lower.includes("girl") || lower.includes("sarah");
        return {
          id: uid(),
          name,
          app: appearanceFromIndex(isGirl ? 3 + i * 7 : 17 + i * 11, isGirl ? "girl" : "human"),
          species: isGirl ? "girl" : "human",
          x,
          facing,
          scale: aspect === "9:16" ? 0.78 : 0.9,
          depth: 1,
          voicePreset: isGirl ? "female" : "male",
        };
      });

      const actorByName = new Map(newActors.map((a) => [a.name.toLowerCase(), a]));
      const newClips: Clip2D[] = [];
      const newCams: CameraClip2D[] = [];
      const audioPromises: Promise<void>[] = [];
      const generatedAudio: any[] = [];

      let tCursor = 0.2;
      parsed.forEach((line, idx) => {
        const actor = actorByName.get(line.speaker.toLowerCase()) || newActors[0];
        const wordCount = line.text.split(/\s+/).length;
        const dur = Math.max(2.2, Math.round((wordCount / 2.4 + 0.7) * 10) / 10);
        const { expression, gesture } = mapEmotion(line.emotion);

        newClips.push({
          id: uid(),
          actorId: actor.id,
          start: tCursor,
          duration: dur,
          kind: "act",
          stance: "stand",
          gesture: idx === 0 && gesture === "explain" ? "wave" : gesture,
          expression,
          talk: true,
          speed: 1,
          intensity: 1,
          mirror: false,
          phase: 0,
          toX: actor.x,
          say: line.text,
        });

        if (autoCam) {
          newCams.push({
            id: uid(),
            start: tCursor,
            duration: dur,
            shot: idx === 0 ? "medium" : "close",
            targetId: actor.id,
            zoom: idx === 0 ? 1.12 : 1.42,
            smooth: true,
            label: `${actor.name} (${expression})`,
          });
        }

        if (autoDub) {
          const startAt = tCursor;
          audioPromises.push(
            generateSpeechAudioTake(line.text, actor, startAt, expression)
              .then((take) => {
                generatedAudio.push(take);
              })
              .catch(() => {}),
          );
        }

        tCursor = Math.round((tCursor + dur + 0.25) * 10) / 10;
      });

      if (autoDub && audioPromises.length > 0) {
        await Promise.all(audioPromises);
      }

      const patch = {
        aspect,
        scene: { kind: sceneKind, palette },
        actors: newActors,
        clips: newClips,
        cameraClips: newCams,
        sceneClips: [],
        audioClips: generatedAudio,
        selected: newClips[0] ? { kind: "clip" as const, id: newClips[0].id } : null,
        t: 0,
        playing: false,
      };

      if (target === "autodraft") {
        useAutoDraft.setState(patch);
        adClock.t = 0;
      } else {
        useStudio2d.setState(patch);
        clock2d.t = 0;
      }

      onClose();
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="relative flex max-h-[90vh] w-full max-w-2xl flex-col rounded-2xl border border-white/10 bg-[#14171f] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[#191d28] px-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-fuchsia-500 to-amber-500 text-black shadow">
              <Sparkles className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white">Script-to-Animation Studio (Autodraft Style)</h2>
              <p className="text-[10.5px] text-slate-400">Turn any dialogue script into characters, lip-sync, expressions & camera cuts instantly</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4">
          {/* Starter Templates */}
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block mb-1.5">Quick Story Templates</label>
            <div className="grid grid-cols-3 gap-2">
              {TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => {
                    setScriptText(tpl.script);
                    setSceneKind(tpl.sceneKind);
                  }}
                  className="rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-left text-[11px] font-semibold text-slate-200 hover:border-fuchsia-400/50 hover:bg-fuchsia-500/10 transition"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Script Input */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Dialogue Script</label>
              <span className="text-[10px] text-slate-500 font-mono">Format: Name (emotion): Spoken line</span>
            </div>
            <textarea
              rows={7}
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-black/40 p-3 font-mono text-xs leading-relaxed text-slate-100 outline-none focus:border-fuchsia-400"
              placeholder="Ava (happy): Hello world!&#10;Ben (surprised): Wait, really?!"
            />
          </div>

          {/* Settings Row */}
          <div className="grid grid-cols-2 gap-3 rounded-xl border border-white/10 bg-black/25 p-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">Video Format</label>
              <div className="grid grid-cols-3 gap-1">
                {(["16:9", "9:16", "1:1"] as Aspect2D[]).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => setAspect(a)}
                    className={`rounded py-1.5 text-[11px] font-bold transition ${
                      aspect === a ? "bg-fuchsia-500 text-black" : "bg-white/5 text-slate-400 hover:text-white"
                    }`}
                  >
                    {a}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-300 block mb-1">Background Scene</label>
              <select
                value={sceneKind}
                onChange={(e) => setSceneKind(parseInt(e.target.value, 10))}
                className="w-full rounded-lg border border-white/10 bg-[#1a1d26] px-2.5 py-1.5 text-xs text-slate-100 outline-none"
              >
                {SCENE_KINDS.map((k, i) => (
                  <option key={k} value={i}>
                    {k}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-2 gap-3">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3 hover:bg-white/[0.04]">
              <input type="checkbox" checked={autoCam} onChange={(e) => setAutoCam(e.target.checked)} className="accent-amber-400 h-4 w-4" />
              <div>
                <div className="flex items-center gap-1 text-xs font-semibold text-amber-200">
                  <Video className="h-3.5 w-3.5" /> Auto Camera Cuts
                </div>
                <div className="text-[10px] text-slate-400">Smooth zoom-ins onto whoever speaks</div>
              </div>
            </label>
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.02] p-3 hover:bg-white/[0.04]">
              <input type="checkbox" checked={autoDub} onChange={(e) => setAutoDub(e.target.checked)} className="accent-fuchsia-400 h-4 w-4" />
              <div>
                <div className="flex items-center gap-1 text-xs font-semibold text-fuchsia-200">
                  <Volume2 className="h-3.5 w-3.5" /> Add Dubbing Voices
                </div>
                <div className="text-[10px] text-slate-400">Generate audio takes in Dubbing track</div>
              </div>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 border-t border-white/10 bg-[#191d28] px-5 py-3">
          <button onClick={onClose} className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10">
            Cancel
          </button>
          <button
            onClick={() => void handleBuild()}
            disabled={building || !scriptText.trim()}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-fuchsia-500 via-violet-500 to-amber-500 px-5 py-2 text-xs font-extrabold text-white shadow-lg hover:brightness-110 disabled:opacity-50"
          >
            {building ? <Film className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
            <span>{building ? "Building Scenes & Lip-Sync..." : "Generate Full 2D Animation"}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
