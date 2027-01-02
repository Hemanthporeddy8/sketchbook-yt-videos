import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ChevronDown, Copy, Film, Play, Plus, Search, Square, Trash2 } from "lucide-react";
import { ASSET_MAP } from "./assets";
import {
  useSandbox,
  type BeatCameraMode,
  type BeatSoundCue,
  type Cmd,
  type MechType,
  type SActor,
  type SObject,
  type StoryBeat,
  type Target,
} from "./sandboxStore";
import { sim } from "./sim";
import { runScene, script, stopScene, testPerform } from "./scripts";
import { jumpToBeat, startStory, stopStory } from "./storyDirector";
import { EXPRESSION_LIST, GESTURE_MAP, SANDBOX_ACTIONS, SANDBOX_ACTION_COUNT, STANCE_MAP } from "./actions";
import { useStore } from "../store";
import { ColorInput, Field, NumberInput, Section, Select, Slider, Toggle } from "../ui/ui-kit";
import { cn } from "../utils/cn";
import { Outliner } from "./Chrome";
import { NpcSettings } from "./NpcSettings";
import { uid } from "../lib/util";

const MECHS: { value: MechType; label: string; help: string }[] = [
  { value: "none", label: "None (static)", help: "" },
  { value: "spin", label: "Rotate", help: "Spins around its vertical axis (amount = degrees per second)" },
  { value: "oscillate", label: "Sway / swing", help: "Slides back and forth (amount = metres)" },
  { value: "bounce", label: "Bounce / jump", help: "Hops up and down (amount = height in metres)" },
  { value: "forward", label: "Move forward (loop)", help: "Travels forward and loops back (amount = loop length in metres)" },
];

const CAMERA_MODES: { value: BeatCameraMode; label: string }[] = [
  { value: "orbit-sweep", label: "Cinematic Orbit" },
  { value: "wide", label: "Wide Establishing" },
  { value: "actor", label: "Character Close-Up" },
  { value: "object", label: "Focus Prop" },
  { value: "birdseye", label: "Aerial Bird's-Eye" },
];

const SOUND_CUES: { value: BeatSoundCue; label: string }[] = [
  { value: "none", label: "None" },
  { value: "chime", label: "Story Chime" },
  { value: "whoosh", label: "Camera Whoosh" },
  { value: "footsteps", label: "Footsteps" },
  { value: "dramatic", label: "Dramatic Chord" },
];

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function SandboxRight() {
  const [tab, setTab] = useState<"story" | "inspect">("story");
  return (
    <aside className="flex w-[340px] shrink-0 flex-col border-l border-black/40 bg-[#1f2126]">
      <Outliner />
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="grid grid-cols-2 gap-0.5 border-b border-white/5 p-1.5">
          {(
            [
              { id: "story", label: "Story & Director" },
              { id: "inspect", label: "Inspector" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                "rounded-md py-2 text-xs font-semibold transition",
                tab === t.id ? "bg-white/10 text-white" : "text-slate-500 hover:bg-white/5 hover:text-slate-300",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="flex-1 space-y-5 overflow-y-auto p-3">{tab === "story" ? <StoryDirectorTab /> : <InspectTab />}</div>
      </div>
    </aside>
  );
}

function StoryDirectorTab() {
  const storyBeats = useSandbox((s) => s.storyBeats);
  const storyPlaying = useSandbox((s) => s.storyPlaying);
  const storyBeatIdx = useSandbox((s) => s.storyBeatIdx);
  const addStoryBeat = useSandbox((s) => s.addStoryBeat);
  const patchStoryBeat = useSandbox((s) => s.patchStoryBeat);
  const removeStoryBeat = useSandbox((s) => s.removeStoryBeat);
  const moveStoryBeat = useSandbox((s) => s.moveStoryBeat);

  const actors = useSandbox((s) => s.actors);
  const objects = useSandbox((s) => s.objects);
  const selectedActorId = useSandbox((s) => s.selectedActorId);
  const running = useSandbox((s) => s.scriptRunning);
  const repeat = useSandbox((s) => s.scriptRepeat);
  const setRepeat = useSandbox((s) => s.setScriptRepeat);

  const [expandedBeat, setExpandedBeat] = useState<string | null>(storyBeats[0]?.id ?? null);
  const [npcOpen, setNpcOpen] = useState(false);

  const totalSec = useMemo(
    () => storyBeats.reduce((sum, b) => sum + Math.max(1, b.duration || 0), 0),
    [storyBeats],
  );
  const selectedActor = actors.find((x) => x.id === selectedActorId);

  return (
    <>
      <Section
        title="Story Timeline"
        right={<span className="text-[10px] font-medium tabular-nums text-slate-400">{storyBeats.length} beats · {totalSec.toFixed(1)}s</span>}
      >
        <div className="flex gap-1.5">
          {storyPlaying ? (
            <button
              onClick={() => stopStory()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-red-500 py-2 text-xs font-bold text-white hover:bg-red-400"
            >
              <Square className="h-3.5 w-3.5" /> Stop Story
            </button>
          ) : (
            <button
              onClick={() => startStory(0)}
              disabled={storyBeats.length === 0}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-indigo-500 py-2 text-xs font-bold text-white hover:bg-indigo-400 disabled:opacity-40"
            >
              <Film className="h-3.5 w-3.5" /> Tell Story (Play Film)
            </button>
          )}
          <button
            onClick={() => addStoryBeat()}
            className="flex items-center gap-1 rounded-md border border-white/10 bg-white/5 px-2.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
            title="Add Story Beat"
          >
            <Plus className="h-3.5 w-3.5" /> Beat
          </button>
        </div>

        <p className="text-[10px] leading-relaxed text-slate-400">
          Directs camera cuts, character acting, dialogue captions, TTS voiceover & sound cues beat by beat. Use <b className="text-slate-200">Record</b> in the header to save video.
        </p>

        <div className="space-y-1.5">
          {storyBeats.length === 0 && (
            <div className="rounded-md border border-dashed border-white/10 p-3 text-center text-[11px] text-slate-500">
              No beats yet. Click <b className="text-slate-300">+ Beat</b> to start directing a story.
            </div>
          )}
          {storyBeats.map((b, i) => {
            const isOpen = expandedBeat === b.id;
            const isActive = storyPlaying && storyBeatIdx === i;
            return (
              <div
                key={b.id}
                className={cn(
                  "rounded-lg border transition",
                  isActive
                    ? "border-indigo-400 bg-indigo-500/15"
                    : "border-white/10 bg-white/[0.03]",
                )}
              >
                <div className="flex items-center gap-1 px-2 py-1.5">
                  <button
                    onClick={() => jumpToBeat(i)}
                    title="Preview this beat"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-indigo-500/20 text-[10px] font-bold text-indigo-200 hover:bg-indigo-500 hover:text-white"
                  >
                    {i + 1}
                  </button>
                  <button
                    onClick={() => setExpandedBeat(isOpen ? null : b.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="truncate text-[11px] font-semibold text-slate-100">{b.title || `Beat ${i + 1}`}</div>
                    <div className="truncate text-[9px] text-slate-400">
                      {b.cameraMode} · {b.duration}s{b.line ? ` · “${b.line}”` : ""}
                    </div>
                  </button>
                  <button onClick={() => moveStoryBeat(i, -1)} className="rounded p-0.5 text-slate-500 hover:text-white" title="Move up">
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button onClick={() => moveStoryBeat(i, 1)} className="rounded p-0.5 text-slate-500 hover:text-white" title="Move down">
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button onClick={() => removeStoryBeat(b.id)} className="rounded p-0.5 text-slate-500 hover:text-red-300" title="Delete beat">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>

                {isOpen && (
                  <BeatEditor
                    beat={b}
                    actors={actors}
                    objects={objects}
                    onPatch={(p) => patchStoryBeat(b.id, p)}
                  />
                )}
              </div>
            );
          })}
        </div>
      </Section>

      {/* Collapsible Autonomous NPC Scripts section */}
      <div className="rounded-lg border border-white/10 bg-black/20">
        <button
          onClick={() => setNpcOpen((v) => !v)}
          className="flex w-full items-center justify-between px-3 py-2 text-left text-[11px] font-semibold text-slate-300 hover:text-white"
        >
          <span>Autonomous NPC Choreography & Actions</span>
          <ChevronDown className={cn("h-3.5 w-3.5 transition", !npcOpen && "-rotate-90")} />
        </button>
        {npcOpen && (
          <div className="space-y-4 border-t border-white/10 p-2.5">
            <div className="flex gap-1.5">
              {running ? (
                <button onClick={() => stopScene()} className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-red-500/20 py-1.5 text-xs font-bold text-red-200 hover:bg-red-500/30">
                  <Square className="h-3 w-3" /> Stop NPCs
                </button>
              ) : (
                <button onClick={() => runScene()} className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-emerald-500 py-1.5 text-xs font-bold text-black hover:bg-emerald-400">
                  <Play className="h-3 w-3" /> Run NPC Scripts
                </button>
              )}
            </div>
            <Toggle label="Loop NPC command lists" checked={repeat} onChange={setRepeat} />
            {selectedActor ? (
              <>
                <NpcSettings actor={selectedActor} />
                <ActorScript actor={selectedActor} />
              </>
            ) : (
              <p className="text-[11px] leading-relaxed text-slate-500">
                Select any character in the Outliner or viewport to customize their autonomous patrol, dialogue, and action queue.
              </p>
            )}
          </div>
        )}
      </div>
    </>
  );
}

function BeatEditor({
  beat,
  actors,
  objects,
  onPatch,
}: {
  beat: StoryBeat;
  actors: SActor[];
  objects: SObject[];
  onPatch: (p: Partial<StoryBeat>) => void;
}) {
  return (
    <div className="space-y-2 border-t border-white/10 bg-black/25 p-2.5">
      <div className="grid grid-cols-3 gap-1.5">
        <div className="col-span-2">
          <Field label="Beat Title">
            <input
              value={beat.title}
              onChange={(e) => onPatch({ title: e.target.value })}
              className="w-full rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[11px] text-slate-100 outline-none focus:border-indigo-400"
            />
          </Field>
        </div>
        <Field label="Seconds">
          <NumberInput value={beat.duration} min={1} max={30} step={0.5} onChange={(v) => onPatch({ duration: Math.max(1, v) })} />
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Camera Shot">
          <Select value={beat.cameraMode} onChange={(v) => onPatch({ cameraMode: v })} options={CAMERA_MODES} />
        </Field>
        <Field label="Sound Cue">
          <Select value={beat.soundCue} onChange={(v) => onPatch({ soundCue: v })} options={SOUND_CUES} />
        </Field>
      </div>

      {beat.cameraMode === "actor" && (
        <Field label="Camera Focus Character">
          <Select
            value={beat.cameraTargetId || actors[0]?.id || ""}
            onChange={(v) => onPatch({ cameraTargetId: v })}
            options={actors.map((a) => ({ value: a.id, label: a.name }))}
          />
        </Field>
      )}

      {beat.cameraMode === "object" && (
        <Field label="Camera Focus Prop">
          <Select
            value={beat.cameraTargetId || objects[0]?.id || ""}
            onChange={(v) => onPatch({ cameraTargetId: v })}
            options={objects.slice(0, 200).map((o, i) => ({
              value: o.id,
              label: `${ASSET_MAP[o.assetId]?.name ?? "Prop"} #${i + 1}`,
            }))}
          />
        </Field>
      )}

      <Field label="Speaker">
        <Select
          value={beat.speakerId}
          onChange={(v) => onPatch({ speakerId: v })}
          options={[
            { value: "narrator", label: "Narrator (Voiceover)" },
            { value: "", label: "(Silent Shot)" },
            ...actors.map((a) => ({ value: a.id, label: a.name })),
          ]}
        />
      </Field>

      <Field label="Dialogue / Caption">
        <textarea
          rows={2}
          value={beat.line}
          onChange={(e) => onPatch({ line: e.target.value })}
          placeholder="What happens or is spoken in this shot..."
          className="w-full rounded-md border border-white/10 bg-black/40 px-2 py-1 text-[11px] text-slate-100 outline-none focus:border-indigo-400"
        />
      </Field>

      <div className="grid grid-cols-2 gap-1.5">
        <Field label="Expression">
          <Select
            value={beat.expression}
            onChange={(v) => onPatch({ expression: v })}
            options={EXPRESSION_LIST.map((e) => ({ value: e, label: cap(e) }))}
          />
        </Field>
        <Field label="Gesture">
          <Select
            value={beat.gesture}
            onChange={(v) => onPatch({ gesture: v })}
            options={Object.values(GESTURE_MAP).map((g) => ({ value: g.id, label: g.id === "none" ? "(none)" : g.name }))}
          />
        </Field>
      </div>

      <div className="grid grid-cols-3 gap-1.5 items-end">
        <Field label="Walk To X">
          <NumberInput
            value={beat.moveToX ?? 0}
            step={0.5}
            onChange={(v) => onPatch({ moveToX: v })}
          />
        </Field>
        <Field label="Walk To Z">
          <NumberInput
            value={beat.moveToZ ?? 0}
            step={0.5}
            onChange={(v) => onPatch({ moveToZ: v })}
          />
        </Field>
        <button
          onClick={() => onPatch({ moveToX: undefined, moveToZ: undefined })}
          className="rounded-md bg-white/5 py-1.5 text-[10px] text-slate-300 hover:bg-white/10"
          title="Keep actor stationary during this beat"
        >
          Stay Put
        </button>
      </div>
    </div>
  );
}

function InspectTab() {
  const o = useSandbox((s) => s.objects.find((x) => x.id === s.selectedId));
  const projectName = useStore((s) => s.projectName);
  const recState = useSandbox((s) => s.recState);
  return (
    <>
      {o ? <ObjectInspector o={o} /> : <p className="text-[11px] leading-relaxed text-slate-500">Click any prop or building in the 3D scene to move, rotate, resize, recolor, or animate it.</p>}

      <Section title="Recording">
        <p className="text-[11px] leading-relaxed text-slate-400">
          Records the exact 3D viewport: your Story Film, NPC scenes, and Play mode. Pick <b className="text-slate-200">9:16</b> for vertical Shorts or <b className="text-slate-200">16:9</b> for widescreen.
        </p>
        <div className={cn("rounded-md p-2 text-[11px]", recState === "recording" ? "bg-red-500/15 text-red-300" : "bg-white/[0.03] text-slate-500")}>
          {recState === "recording" ? "● Recording — press Stop in the header when finished" : `Next file: ${projectName || "sandbox"}-sandbox.webm`}
        </div>
      </Section>

      <Section title="Controls">
        <div className="space-y-2 text-[11px] leading-relaxed text-slate-400">
          <div>
            <b className="text-emerald-300">Play mode (P)</b> — explore or drive
            <ul className="ml-4 mt-1 list-disc space-y-0.5">
              <li>WASD / Arrows: move · Shift: run · Space: jump</li>
              <li>E: talk to NPC or enter/exit vehicle · G: grab/drop · T: throw · F: dance</li>
              <li>Click viewport to look around (Third & First person)</li>
            </ul>
          </div>
          <div>
            <b className="text-amber-300">Edit mode</b> — build & direct
            <ul className="ml-4 mt-1 list-disc space-y-0.5">
              <li>Q/W/E/R: select, move, rotate, scale · [ ] rotate 15°</li>
              <li>Shift+A: toggle Studio Builder · V: camera view · Z: wireframe</li>
              <li>Del: remove · Ctrl+D: duplicate · Ctrl+Z: undo</li>
            </ul>
          </div>
        </div>
      </Section>
    </>
  );
}

function ActorScript({ actor }: { actor: SActor }) {
  const playerId = useSandbox((s) => s.playerId);
  const actors = useSandbox((s) => s.actors);
  const objects = useSandbox((s) => s.objects);
  const removeCmd = useSandbox((s) => s.removeCmd);
  const moveCmd = useSandbox((s) => s.moveCmd);
  const clearQueue = useSandbox((s) => s.clearQueue);
  const [expr, setExpr] = useState("neutral");
  const isPlayer = actor.id === playerId;

  return (
    <>
      <Section
        title={`${actor.name}${isPlayer ? " · you" : ""}`}
        right={
          <button onClick={() => clearQueue(actor.id)} className="rounded bg-white/5 px-2 py-0.5 text-[10px] text-slate-300 hover:bg-white/10">
            Clear
          </button>
        }
      >
        {isPlayer && (
          <p className="text-[10px] text-amber-300/80">
            You control this character with the keyboard in Play mode.
          </p>
        )}
        <div className="space-y-1">
          {actor.queue.length === 0 && <p className="text-[11px] text-slate-600">No commands yet. Add one below.</p>}
          {actor.queue.map((c, i) => (
            <div key={c.id} className="flex items-center gap-1 rounded-md border border-white/5 bg-white/[0.03] px-2 py-1.5 text-[11px]">
              <span className="w-4 shrink-0 text-slate-500">{i + 1}</span>
              <span className="min-w-0 flex-1 truncate text-slate-200">{describeCmd(c, actors, objects)}</span>
              <button onClick={() => moveCmd(actor.id, i, -1)} className="rounded p-0.5 text-slate-500 hover:text-slate-200" title="Move up">
                <ArrowUp className="h-3 w-3" />
              </button>
              <button onClick={() => moveCmd(actor.id, i, 1)} className="rounded p-0.5 text-slate-500 hover:text-slate-200" title="Move down">
                <ArrowDown className="h-3 w-3" />
              </button>
              <button onClick={() => removeCmd(actor.id, i)} className="rounded p-0.5 text-slate-500 hover:text-red-300" title="Remove">
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      </Section>

      <AddCommand actor={actor} />
      <ActionLibrary actor={actor} />

      <Section title="Facial expression">
        <Select
          value={expr}
          onChange={(v) => {
            setExpr(v);
            script.expr.set(actor.id, v);
          }}
          options={EXPRESSION_LIST.map((e) => ({ value: e, label: cap(e) }))}
        />
      </Section>
    </>
  );
}

type Kind = "point" | "actor" | "player" | "object";

const CMD_TYPES: { value: Cmd["type"]; label: string }[] = [
  { value: "walk", label: "Walk to" },
  { value: "follow", label: "Follow" },
  { value: "face", label: "Face" },
  { value: "perform", label: "Perform action" },
  { value: "say", label: "Say (speech bubble)" },
  { value: "grab", label: "Grab item" },
  { value: "drop", label: "Drop item" },
  { value: "throw", label: "Throw item" },
  { value: "wait", label: "Wait" },
  { value: "expression", label: "Change expression" },
];

function AddCommand({ actor }: { actor: SActor }) {
  const actors = useSandbox((s) => s.actors);
  const objects = useSandbox((s) => s.objects);
  const addCmd = useSandbox((s) => s.addCmd);
  const [type, setType] = useState<Cmd["type"]>("walk");
  const [kind, setKind] = useState<Kind>("point");
  const [px, setPx] = useState(0);
  const [pz, setPz] = useState(0);
  const [tid, setTid] = useState("");
  const [secs, setSecs] = useState(3);
  const [stance, setStance] = useState("stand");
  const [gesture, setGesture] = useState("wave");
  const [text, setText] = useState("Hello!");
  const [expr, setExpr] = useState("happy");
  const [objId, setObjId] = useState("");

  const others = actors.filter((x) => x.id !== actor.id);
  const objOpts = objects.slice(0, 400);
  const needsTarget = type === "walk" || type === "follow" || type === "face";
  const needsSecs = type === "follow" || type === "perform" || type === "say" || type === "wait";
  const tgtId = tid || (kind === "actor" ? others[0]?.id ?? "" : objOpts[0]?.id ?? "");

  const target = (): Target => {
    if (kind === "point") return { kind: "point", x: px, z: pz };
    if (kind === "actor") return { kind: "actor", id: tgtId };
    if (kind === "player") return { kind: "player" };
    return { kind: "object", id: tgtId };
  };

  const useMySpot = () => {
    const st = useSandbox.getState();
    const w = st.playerId ? sim.walkers.get(st.playerId) : undefined;
    if (!w) return;
    setPx(Math.round(w.x * 10) / 10);
    setPz(Math.round(w.z * 10) / 10);
    setKind("point");
  };

  const add = () => {
    const id = uid();
    let c: Cmd | null = null;
    switch (type) {
      case "walk":
        c = { id, type: "walk", target: target() };
        break;
      case "follow":
        c = { id, type: "follow", target: target(), seconds: secs };
        break;
      case "face":
        c = { id, type: "face", target: target() };
        break;
      case "perform":
        c = { id, type: "perform", stance, gesture, seconds: secs };
        break;
      case "say":
        c = { id, type: "say", text, seconds: secs };
        break;
      case "grab":
        c = { id, type: "grab", objectId: objId || null };
        break;
      case "drop":
        c = { id, type: "drop" };
        break;
      case "throw":
        c = { id, type: "throw" };
        break;
      case "wait":
        c = { id, type: "wait", seconds: secs };
        break;
      case "expression":
        c = { id, type: "expression", expression: expr };
        break;
    }
    if (c) addCmd(actor.id, c);
  };

  return (
    <Section title="Add command">
      <div className="space-y-2 rounded-lg border border-amber-400/20 bg-amber-400/[0.04] p-2.5">
        <Field label="Command">
          <Select value={type} onChange={setType} options={CMD_TYPES} />
        </Field>

        {needsTarget && (
          <>
            <Field label="Target">
              <Select<Kind>
                value={kind}
                onChange={setKind}
                options={[
                  { value: "point", label: "A spot on the ground" },
                  { value: "actor", label: "Another character" },
                  { value: "player", label: "You (the player)" },
                  { value: "object", label: "An object" },
                ]}
              />
            </Field>
            {kind === "point" && (
              <div className="grid grid-cols-3 gap-1.5">
                <NumberInput value={px} step={0.5} onChange={setPx} />
                <NumberInput value={pz} step={0.5} onChange={setPz} />
                <button onClick={useMySpot} className="rounded-md bg-white/5 text-[10px] text-slate-200 hover:bg-white/10">
                  Use my spot
                </button>
              </div>
            )}
            {kind === "actor" && (
              <Select value={tgtId} onChange={setTid} options={others.map((x) => ({ value: x.id, label: x.name }))} />
            )}
            {kind === "object" && (
              <Select
                value={tgtId}
                onChange={setTid}
                options={objOpts.map((o, i) => ({ value: o.id, label: `${ASSET_MAP[o.assetId]?.name ?? "Object"} #${i + 1}` }))}
              />
            )}
          </>
        )}

        {needsSecs && (
          <Field label="Seconds">
            <NumberInput value={secs} min={0.2} step={0.5} onChange={(v) => setSecs(Math.max(0.2, v))} />
          </Field>
        )}

        {type === "perform" && (
          <div className="grid grid-cols-2 gap-2">
            <Field label="Stance">
              <Select value={stance} onChange={setStance} options={Object.values(STANCE_MAP).map((s) => ({ value: s.id, label: s.name }))} />
            </Field>
            <Field label="Gesture">
              <Select value={gesture} onChange={setGesture} options={Object.values(GESTURE_MAP).map((g) => ({ value: g.id, label: g.id === "none" ? "(none)" : g.name }))} />
            </Field>
          </div>
        )}

        {type === "say" && (
          <Field label="Speech">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="w-full rounded-md border border-white/10 bg-black/30 px-2 py-1 text-[11px] text-slate-100 outline-none focus:border-amber-400/60"
            />
          </Field>
        )}

        {type === "grab" && (
          <Field label="Item">
            <Select
              value={objId}
              onChange={setObjId}
              options={[{ value: "", label: "Nearest grabbable item" }, ...objOpts.map((o, i) => ({ value: o.id, label: `${ASSET_MAP[o.assetId]?.name ?? "Object"} #${i + 1}` }))]}
            />
          </Field>
        )}

        {type === "expression" && (
          <Field label="Expression">
            <Select value={expr} onChange={setExpr} options={EXPRESSION_LIST.map((e) => ({ value: e, label: cap(e) }))} />
          </Field>
        )}

        <button onClick={add} className="w-full rounded-md bg-amber-500 py-2 text-xs font-bold text-black hover:bg-amber-400">
          + Add to {actor.name}
        </button>
      </div>
    </Section>
  );
}

function ActionLibrary({ actor }: { actor: SActor }) {
  const addCmd = useSandbox((s) => s.addCmd);
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(60);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return SANDBOX_ACTIONS.filter((a) => !t || a.name.toLowerCase().includes(t));
  }, [q]);

  return (
    <Section title={`Action library · ${SANDBOX_ACTION_COUNT} actions`}>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setLimit(60);
          }}
          placeholder="Search: sit, wave, dance, carry, cry…"
          className="w-full rounded-md border border-white/10 bg-black/30 py-2 pl-8 pr-2 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-amber-400/60"
        />
      </div>
      <div className="space-y-1">
        {list.slice(0, limit).map((a) => (
          <div key={a.id} className="flex items-center gap-1 rounded-md border border-white/5 bg-white/[0.03] px-2 py-1">
            <span className="min-w-0 flex-1 truncate text-[11px] text-slate-200">{a.name}</span>
            <button onClick={() => testPerform(actor.id, a.stance, a.gesture, 6)} className="rounded bg-cyan-500/15 px-2 py-0.5 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/25">
              Test
            </button>
            <button
              onClick={() => addCmd(actor.id, { id: uid(), type: "perform", stance: a.stance, gesture: a.gesture, seconds: 3 })}
              className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/25"
            >
              Add
            </button>
          </div>
        ))}
      </div>
      {list.length > limit && (
        <button onClick={() => setLimit((l) => l + 60)} className="w-full rounded-md border border-white/10 py-1.5 text-[11px] text-slate-300 hover:bg-white/5">
          Show more ({list.length - limit} left)
        </button>
      )}
    </Section>
  );
}

function targetLabel(t: Target, actors: SActor[], objects: SObject[]): string {
  if (t.kind === "point") return `spot (${t.x}, ${t.z})`;
  if (t.kind === "player") return "you";
  if (t.kind === "actor") return actors.find((a) => a.id === t.id)?.name ?? "someone";
  const o = objects.find((x) => x.id === t.id);
  return o ? ASSET_MAP[o.assetId]?.name ?? "object" : "object";
}

function describeCmd(c: Cmd, actors: SActor[], objects: SObject[]): string {
  switch (c.type) {
    case "walk":
      return `Walk to ${targetLabel(c.target, actors, objects)}`;
    case "follow":
      return `Follow ${targetLabel(c.target, actors, objects)} for ${c.seconds}s`;
    case "face":
      return `Face ${targetLabel(c.target, actors, objects)}`;
    case "perform":
      return `${STANCE_MAP[c.stance]?.name ?? c.stance}${c.gesture !== "none" ? ` · ${GESTURE_MAP[c.gesture]?.name ?? c.gesture}` : ""} for ${c.seconds}s`;
    case "say":
      return `Say "${c.text}" (${c.seconds}s)`;
    case "grab": {
      if (!c.objectId) return "Grab nearest item";
      const o = objects.find((x) => x.id === c.objectId);
      return `Grab ${o ? ASSET_MAP[o.assetId]?.name ?? "item" : "item"}`;
    }
    case "drop":
      return "Drop item";
    case "throw":
      return "Throw item";
    case "wait":
      return `Wait ${c.seconds}s`;
    case "expression":
      return `Expression: ${c.expression}`;
  }
}

function ObjectInspector({ o }: { o: SObject }) {
  const patchObject = useSandbox((s) => s.patchObject);
  const removeObject = useSandbox((s) => s.removeObject);
  const duplicateObject = useSandbox((s) => s.duplicateObject);
  const a = ASSET_MAP[o.assetId];
  const sc = o.scale ?? [1, 1, 1];

  const setPos = (i: number, v: number) => {
    const p = [...o.position] as [number, number, number];
    p[i] = v;
    patchObject(o.id, { position: p });
  };
  const setScaleAxis = (i: number, v: number) => {
    const next = [...sc] as [number, number, number];
    next[i] = Math.max(0.1, Math.min(10, v));
    patchObject(o.id, { scale: next });
  };
  const setMech = (patch: Partial<SObject["mech"]>) => patchObject(o.id, { mech: { ...o.mech, ...patch } });
  const help = MECHS.find((m) => m.value === o.mech.type)?.help ?? "";

  return (
    <>
      <Section title="Selected Prop">
        <div className="rounded-lg border border-white/5 bg-white/[0.03] p-2.5">
          <div className="text-sm font-semibold text-slate-100">
            {a?.emoji} {a?.name}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-slate-500">
            {a?.cat} · {a?.sub}
            {a?.vehicle ? " · drivable" : ""}
            {a && ["prop-crate", "prop-boxes", "prop-barrel", "prop-ball", "prop-chair", "road-cone", "bin", "mush-0", "mush-1"].includes(a.id) ? " · grabbable" : ""}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(["X", "Y", "Z"] as const).map((lbl, i) => (
            <Field key={lbl} label={`Pos ${lbl}`}>
              <NumberInput value={+o.position[i].toFixed(2)} step={0.25} onChange={(v) => setPos(i, v)} />
            </Field>
          ))}
        </div>
        <Field label="Rotation Y (degrees)">
          <NumberInput value={Math.round((o.rotationY * 180) / Math.PI)} step={15} onChange={(v) => patchObject(o.id, { rotationY: (v * Math.PI) / 180 })} />
        </Field>
        <Slider
          label="Uniform Scale"
          value={sc[0]}
          min={0.2}
          max={4}
          step={0.05}
          onChange={(v) => patchObject(o.id, { scale: [v, v, v] })}
          format={(v) => `${v.toFixed(2)}×`}
        />
        <div className="grid grid-cols-3 gap-1.5">
          {(["X", "Y", "Z"] as const).map((lbl, i) => (
            <Field key={lbl} label={`Scale ${lbl}`}>
              <NumberInput value={+sc[i].toFixed(2)} min={0.1} max={10} step={0.1} onChange={(v) => setScaleAxis(i, v)} />
            </Field>
          ))}
        </div>
        {a?.colorable && (
          <Field label="Color">
            <ColorInput value={o.color ?? "#94a3b8"} onChange={(v) => patchObject(o.id, { color: v })} />
          </Field>
        )}
        <div className="grid grid-cols-2 gap-1.5">
          <button onClick={() => duplicateObject(o.id)} className="flex items-center justify-center gap-1 rounded-md bg-white/5 py-1.5 text-[11px] text-slate-200 hover:bg-white/10">
            <Copy className="h-3 w-3" /> Duplicate
          </button>
          <button onClick={() => removeObject(o.id)} className="flex items-center justify-center gap-1 rounded-md bg-red-500/15 py-1.5 text-[11px] text-red-300 hover:bg-red-500/25">
            <Trash2 className="h-3 w-3" /> Delete
          </button>
        </div>
      </Section>

      <Section title="Mechanic">
        <Field label="Motion">
          <Select value={o.mech.type} onChange={(v) => setMech({ type: v })} options={MECHS.map((m) => ({ value: m.value, label: m.label }))} />
        </Field>
        {o.mech.type !== "none" && (
          <div className="space-y-2 rounded-lg border border-violet-500/20 bg-violet-500/[0.04] p-2.5">
            <p className="text-[10px] text-violet-200/80">{help}</p>
            <Slider label="Speed" value={o.mech.speed} min={0.1} max={4} step={0.05} onChange={(v) => setMech({ speed: v })} format={(v) => `${v.toFixed(2)}×`} />
            <Slider
              label={o.mech.type === "spin" ? "Degrees / s" : o.mech.type === "bounce" ? "Height (m)" : o.mech.type === "forward" ? "Loop length (m)" : "Distance (m)"}
              value={o.mech.amount}
              min={0}
              max={o.mech.type === "spin" ? 720 : 20}
              step={o.mech.type === "spin" ? 5 : 0.1}
              onChange={(v) => setMech({ amount: v })}
              format={(v) => v.toFixed(o.mech.type === "spin" ? 0 : 1)}
            />
            {o.mech.type === "oscillate" && (
              <Field label="Axis">
                <Select
                  value={o.mech.axis}
                  onChange={(v) => setMech({ axis: v })}
                  options={[
                    { value: "x", label: "Side to side (X)" },
                    { value: "z", label: "Front to back (Z)" },
                    { value: "y", label: "Up & down (Y)" },
                  ]}
                />
              </Field>
            )}
          </div>
        )}
      </Section>
    </>
  );
}
