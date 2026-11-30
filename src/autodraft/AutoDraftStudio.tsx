import { useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import {
  Footprints,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  Sparkles,
  Trash2,
  Users,
  Video,
  Volume2,
} from "lucide-react";
import { adClock, useAutoDraft } from "./autodraftStore";
import {
  ANIMAL_EXPRESSION_OPTIONS,
  ANIMAL_STANCE_OPTIONS,
  DEFAULT_SCENE_PALETTE,
  EXPRESSION_OPTIONS,
  GESTURE_OPTIONS,
  GROUND_FAMILIES,
  HAIR_COLORS,
  HAIR_STYLES,
  HATS,
  OBJECT_FAMILIES,
  OBJECT_PALETTES,
  OBJECT_VARIANTS,
  OUTFIT_OPTIONS,
  SCENE_KINDS,
  SCENE_PALETTES,
  SKIN_TONES,
  SPECIES_LIST,
  STANCE_OPTIONS,
  appearanceFromIndex,
  isAnimal,
} from "../twod/gen2d";
import { BackgroundArt, ObjectArt } from "../twod/art2d";
import { CharacterPreviewSVG, Figure2D, applyFigure, figRegistry } from "../twod/rig2d";
import {
  dimsOf,
  evalActor,
  evalCamera,
  evalObj,
  groundOf,
  projectDuration,
  sceneAt,
  sortedClips,
} from "../twod/anim2d";
import { setAutoDraftSvg } from "../twod/recorder2d";
import { fitAspect } from "../three/SceneView";
import { voiceEngine } from "../twod/voiceEngine";
import { generateSpeechAudioTake, speakBrowser, stopSpeaking } from "../twod/speech2d";
import { ScriptToSceneModal } from "../twod/ScriptToSceneModal";
import { ColorInput, Field, NumberInput, Section, Select, Slider, Swatches, Toggle } from "../ui/ui-kit";
import { fmtTime } from "../lib/util";
import { cn } from "../utils/cn";
import type { Actor2D, Clip2D, Obj2D, Species } from "../twod/types2d";

const adObjRefs = new Map<string, SVGGElement>();

const QUICK_EMOTIONS = [
  { id: "happy", emoji: "😊", label: "Happy" },
  { id: "neutral", emoji: "😐", label: "Neutral" },
  { id: "surprised", emoji: "😲", label: "Surprised" },
  { id: "angry", emoji: "😠", label: "Angry" },
  { id: "sad", emoji: "😢", label: "Sad" },
  { id: "laugh", emoji: "😂", label: "Laugh" },
  { id: "sleepy", emoji: "😴", label: "Sleepy" },
  { id: "wink", emoji: "😉", label: "Wink" },
  { id: "love", emoji: "😍", label: "Love" },
  { id: "cry", emoji: "😭", label: "Cry" },
];

const QUICK_ACTIONS = [
  { id: "wave", label: "👋 Wave" },
  { id: "explain", label: "💬 Explain" },
  { id: "point", label: "👉 Point" },
  { id: "cheer", label: "🙌 Cheer" },
  { id: "clap", label: "👏 Clap" },
  { id: "nod", label: "🙂 Nod" },
  { id: "shrug", label: "🤷 Shrug" },
  { id: "think", label: "🤔 Think" },
  { id: "thumbs-up", label: "👍 Like" },
  { id: "facepalm", label: "🤦 Oops" },
  { id: "dance-groove", label: "💃 Dance" },
  { id: "punch", label: "🥊 Punch" },
];

export function AutoDraftStudio() {
  const [scriptOpen, setScriptOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT")) return;
      const st = useAutoDraft.getState();
      if (e.key === " ") {
        e.preventDefault();
        if (st.playing) st.setPlaying(false);
        else {
          if (adClock.t >= projectDuration(st.clips, st.audioClips, st.cameraClips)) adClock.t = 0;
          st.setPlaying(true);
        }
      }
      if (e.key === "Home") {
        adClock.t = 0;
        st.setPlaying(false);
        st.setT(0);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-[#11131a]">
      <AutoDraftStoryboard onOpenScript={() => setScriptOpen(true)} />
      <div className="flex min-h-0 flex-1">
        <AutoDraftLeft onOpenScript={() => setScriptOpen(true)} />
        <main className="flex min-w-0 flex-1 flex-col">
          <AutoDraftStage />
          <AutoDraftTimeline />
        </main>
        <AutoDraftRight />
      </div>
      {scriptOpen && <ScriptToSceneModal target="autodraft" onClose={() => setScriptOpen(false)} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Top Storyboard Strip                                               */
/* ------------------------------------------------------------------ */

function AutoDraftStoryboard({ onOpenScript }: { onOpenScript: () => void }) {
  const clips = useAutoDraft((s) => s.clips);
  const actors = useAutoDraft((s) => s.actors);
  const cameraClips = useAutoDraft((s) => s.cameraClips);
  const selected = useAutoDraft((s) => s.selected);
  const t = useAutoDraft((s) => s.t);
  const setT = useAutoDraft((s) => s.setT);
  const setPlaying = useAutoDraft((s) => s.setPlaying);
  const select = useAutoDraft((s) => s.select);
  const addCameraClip = useAutoDraft((s) => s.addCameraClip);

  const sortedShots = useMemo(() => [...clips].sort((a, b) => a.start - b.start), [clips]);

  const jumpToShot = (c: Clip2D) => {
    setPlaying(false);
    adClock.t = c.start;
    setT(c.start);
    select({ kind: "clip", id: c.id });
  };

  return (
    <div className="flex h-11 shrink-0 items-center gap-2 overflow-x-auto border-b border-black/40 bg-[#151822] px-3">
      <button
        onClick={onOpenScript}
        className="flex shrink-0 items-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 via-fuchsia-600 to-amber-500 px-3 py-1.5 text-[11px] font-bold text-white shadow hover:brightness-110 transition"
      >
        <Sparkles className="h-3.5 w-3.5" />
        <span>Script-to-Scene</span>
      </button>

      <div className="h-5 w-[1px] shrink-0 bg-white/10" />

      <div className="flex items-center gap-1.5">
        {sortedShots.map((c, idx) => {
          const actorName = actors.find((a) => a.id === c.actorId)?.name ?? "Actor";
          const isNow = t >= c.start && t < c.start + c.duration;
          const isSel = selected?.kind === "clip" && selected.id === c.id;
          return (
            <button
              key={c.id}
              onClick={() => jumpToShot(c)}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-[10.5px] font-semibold transition",
                isSel
                  ? "border-violet-400 bg-violet-500/25 text-white shadow"
                  : isNow
                    ? "border-fuchsia-400/60 bg-fuchsia-500/15 text-fuchsia-100"
                    : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/10",
              )}
            >
              <span className="rounded bg-black/40 px-1 font-mono text-[9px] text-amber-300">#{idx + 1}</span>
              <span>{actorName}</span>
              <span className="text-[10px] text-slate-400">
                {c.kind === "walk" ? "🚶 Walk" : c.gesture !== "none" ? `· ${c.gesture}` : `· ${c.expression}`}
              </span>
              <span className="font-mono text-[9px] text-slate-500">{c.start.toFixed(1)}s</span>
            </button>
          );
        })}

        <button
          onClick={() => {
            const targetId = selected?.kind === "actor" ? selected.id : actors[0]?.id;
            addCameraClip({
              start: Math.round(adClock.t * 10) / 10,
              duration: 2.5,
              shot: targetId ? "close" : "medium",
              targetId,
              zoom: targetId ? 1.35 : 1.15,
              smooth: true,
              label: `Cam ${cameraClips.length + 1}`,
            });
          }}
          className="flex shrink-0 items-center gap-1 rounded-md border border-dashed border-white/15 px-2 py-1 text-[10px] font-semibold text-slate-400 hover:border-violet-400 hover:text-violet-200"
          title="Add Camera Cut at playhead"
        >
          <Video className="h-3 w-3" /> + Cam Cut
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Left Panel: Characters & Scenes/Props                              */
/* ------------------------------------------------------------------ */

function AutoDraftLeft({ onOpenScript }: { onOpenScript: () => void }) {
  const [tab, setTab] = useState<"characters" | "scenes">("characters");
  const [species, setSpecies] = useState<Species>("human");
  const [charSeed, setCharSeed] = useState(5);

  const actors = useAutoDraft((s) => s.actors);
  const selected = useAutoDraft((s) => s.selected);
  const scene = useAutoDraft((s) => s.scene);
  const aspect = useAutoDraft((s) => s.aspect);
  const addActor = useAutoDraft((s) => s.addActor);
  const patchActor = useAutoDraft((s) => s.patchActor);
  const setAppearance = useAutoDraft((s) => s.setAppearance);
  const removeActor = useAutoDraft((s) => s.removeActor);
  const setScene = useAutoDraft((s) => s.setScene);
  const addObject = useAutoDraft((s) => s.addObject);
  const select = useAutoDraft((s) => s.select);

  const selectedActor = useMemo(() => {
    if (selected?.kind === "actor") return actors.find((a) => a.id === selected.id) ?? null;
    if (selected?.kind === "clip") {
      const cl = useAutoDraft.getState().clips.find((c) => c.id === selected.id);
      if (cl) return actors.find((a) => a.id === cl.actorId) ?? null;
    }
    return actors[0] ?? null;
  }, [selected, actors]);

  const previewApp = useMemo(() => appearanceFromIndex(charSeed, species), [charSeed, species]);

  return (
    <aside className="flex w-[290px] shrink-0 flex-col border-r border-black/40 bg-[#181b24]">
      <div className="grid grid-cols-2 gap-1 border-b border-white/5 p-1.5">
        <button
          onClick={() => setTab("characters")}
          className={cn(
            "flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-bold transition",
            tab === "characters" ? "bg-violet-500/25 text-violet-200" : "text-slate-400 hover:bg-white/5",
          )}
        >
          <Users className="h-3.5 w-3.5" /> Characters
        </button>
        <button
          onClick={() => setTab("scenes")}
          className={cn(
            "flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-bold transition",
            tab === "scenes" ? "bg-violet-500/25 text-violet-200" : "text-slate-400 hover:bg-white/5",
          )}
        >
          <span>🌄</span> Scenes &amp; Props
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-4">
        {tab === "characters" ? (
          <>
            {/* Active Cast List */}
            <Section title={`Cast on Stage (${actors.length})`}>
              <div className="space-y-1.5">
                {actors.map((a) => (
                  <div
                    key={a.id}
                    onClick={() => select({ kind: "actor", id: a.id })}
                    className={cn(
                      "flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-2 text-xs transition",
                      selectedActor?.id === a.id
                        ? "border-violet-400/70 bg-violet-500/15 text-white"
                        : "border-white/5 bg-white/[0.03] text-slate-300 hover:bg-white/10",
                    )}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-bold">{a.name}</div>
                      <div className="text-[10px] capitalize text-slate-400">
                        {a.species} · x={Math.round(a.x)}
                      </div>
                    </div>
                    {actors.length > 1 && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeActor(a.id);
                        }}
                        className="rounded p-1 text-slate-500 hover:bg-red-500/20 hover:text-red-300"
                        title="Remove character"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </Section>

            {/* Add New Character */}
            <Section title="Add Character">
              <div className="flex flex-wrap gap-1">
                {SPECIES_LIST.filter((s) => s.id !== "creature").map((sp) => (
                  <button
                    key={sp.id}
                    onClick={() => setSpecies(sp.id)}
                    className={cn(
                      "rounded-md border px-2 py-1 text-[10.5px] font-semibold transition",
                      species === sp.id ? "border-violet-400 bg-violet-500/25 text-white" : "border-white/10 bg-black/20 text-slate-400 hover:text-white",
                    )}
                  >
                    {sp.emoji} {sp.label}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-2 rounded-lg border border-white/10 bg-black/30 p-2">
                <CharacterPreviewSVG app={previewApp} species={species} className="h-20 w-16 shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <button
                    onClick={() => setCharSeed((n) => n + 1)}
                    className="w-full rounded bg-white/10 py-1 text-[10.5px] font-semibold text-slate-200 hover:bg-white/20"
                  >
                    🎲 Random Look
                  </button>
                  <button
                    onClick={() => addActor(charSeed, Math.round(dimsOf(aspect)[0] * 0.5), species)}
                    className="w-full flex items-center justify-center gap-1 rounded bg-violet-500 py-1.5 text-[11px] font-bold text-white hover:bg-violet-400"
                  >
                    <Plus className="h-3.5 w-3.5" /> Add to Scene
                  </button>
                </div>
              </div>
            </Section>

            {/* Customize Selected Character */}
            {selectedActor && (
              <Section title={`Customize · ${selectedActor.name}`}>
                <Field label="Name">
                  <input
                    value={selectedActor.name}
                    onChange={(e) => patchActor(selectedActor.id, { name: e.target.value })}
                    className="w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-xs text-slate-100 outline-none focus:border-violet-400"
                  />
                </Field>
                <div className="grid grid-cols-2 gap-2">
                  <Slider
                    label="Size"
                    value={selectedActor.scale}
                    min={0.4}
                    max={2.0}
                    step={0.05}
                    onChange={(v) => patchActor(selectedActor.id, { scale: v })}
                    format={(v) => `${v.toFixed(2)}×`}
                  />
                  <Field label="Facing">
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        onClick={() => patchActor(selectedActor.id, { facing: -1 })}
                        className={cn("rounded py-1 text-[10.5px] font-semibold", selectedActor.facing === -1 ? "bg-violet-500 text-white" : "bg-white/5 text-slate-400")}
                      >
                        ← Left
                      </button>
                      <button
                        onClick={() => patchActor(selectedActor.id, { facing: 1 })}
                        className={cn("rounded py-1 text-[10.5px] font-semibold", selectedActor.facing === 1 ? "bg-violet-500 text-white" : "bg-white/5 text-slate-400")}
                      >
                        Right →
                      </button>
                    </div>
                  </Field>
                </div>

                {!isAnimal(selectedActor.species) && (
                  <div className="space-y-2.5 pt-1">
                    <Field label="Skin">
                      <Swatches colors={SKIN_TONES} value={selectedActor.app.skin} onPick={(c) => setAppearance(selectedActor.id, { skin: c })} />
                    </Field>
                    <Field label="Hair Style">
                      <Select
                        value={selectedActor.app.hairStyle}
                        onChange={(v) => setAppearance(selectedActor.id, { hairStyle: Number(v) })}
                        options={HAIR_STYLES.map((h, i) => ({ value: i, label: h }))}
                      />
                    </Field>
                    <Field label="Hair Color">
                      <Swatches colors={HAIR_COLORS} value={selectedActor.app.hair} onPick={(c) => setAppearance(selectedActor.id, { hair: c })} />
                    </Field>
                    <Field label="Outfit Style">
                      <Select
                        value={selectedActor.app.outfit ?? 0}
                        onChange={(v) => setAppearance(selectedActor.id, { outfit: Number(v) })}
                        options={OUTFIT_OPTIONS}
                      />
                    </Field>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Shirt Color">
                        <ColorInput value={selectedActor.app.shirt} onChange={(c) => setAppearance(selectedActor.id, { shirt: c })} />
                      </Field>
                      <Field label="Pants Color">
                        <ColorInput value={selectedActor.app.pants} onChange={(c) => setAppearance(selectedActor.id, { pants: c })} />
                      </Field>
                    </div>
                    <Field label="Hat">
                      <Select
                        value={selectedActor.app.hat}
                        onChange={(v) => setAppearance(selectedActor.id, { hat: Number(v) })}
                        options={HATS.map((h, i) => ({ value: i, label: h }))}
                      />
                    </Field>
                  </div>
                )}

                <Field label="Voice Preset">
                  <Select
                    value={selectedActor.voicePreset ?? "female"}
                    onChange={(v) => patchActor(selectedActor.id, { voicePreset: v as Actor2D["voicePreset"] })}
                    options={[
                      { value: "female", label: "👩 Female" },
                      { value: "male", label: "👨 Male" },
                      { value: "kid", label: "🧒 Kid / High" },
                      { value: "cartoon", label: "🎭 Cartoon" },
                      { value: "robot", label: "🤖 Robot" },
                      { value: "monk", label: "🧙 Deep" },
                    ]}
                  />
                </Field>
              </Section>
            )}
          </>
        ) : (
          <>
            <button
              onClick={onOpenScript}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 py-2.5 text-xs font-bold text-white shadow hover:brightness-110"
            >
              <Sparkles className="h-4 w-4" />
              <span>Open Script-to-Scene Builder</span>
            </button>

            <Section title="Background Scene">
              <div className="grid grid-cols-2 gap-1.5">
                {SCENE_KINDS.map((name, idx) => {
                  const pal = SCENE_PALETTES[DEFAULT_SCENE_PALETTE[idx] ?? 0];
                  return (
                    <button
                      key={name}
                      onClick={() => setScene({ kind: idx, palette: DEFAULT_SCENE_PALETTE[idx] ?? 0 })}
                      className={cn(
                        "overflow-hidden rounded-lg border text-left transition",
                        scene.kind === idx ? "border-violet-400 ring-1 ring-violet-400/50" : "border-white/10 hover:border-white/30",
                      )}
                    >
                      <div className="h-8" style={{ background: `linear-gradient(180deg, ${pal[0]}, ${pal[1]} 65%, ${pal[2]} 65%)` }} />
                      <div className="bg-black/40 px-2 py-1 text-[10.5px] font-semibold text-slate-200">{name}</div>
                    </button>
                  );
                })}
              </div>
            </Section>

            <Section title="Add Cartoon Props">
              <div className="grid grid-cols-3 gap-1">
                {[0, 10, 11, 13, 14, 15, 16, 20, 21, 33, 35, 36].map((fam) => (
                  <button
                    key={fam}
                    onClick={() => {
                      const [W, H] = dimsOf(aspect);
                      const y = GROUND_FAMILIES.has(fam) ? groundOf(aspect) : Math.round(H * 0.35);
                      addObject({ name: OBJECT_FAMILIES[fam], family: fam, palette: fam % OBJECT_PALETTES.length, x: Math.round(W * 0.5), y });
                    }}
                    className="rounded border border-white/10 bg-white/[0.03] px-1.5 py-1.5 text-[10px] font-semibold text-slate-300 hover:bg-violet-500/20 hover:text-white truncate"
                  >
                    + {OBJECT_FAMILIES[fam]}
                  </button>
                ))}
              </div>
            </Section>
          </>
        )}
      </div>
    </aside>
  );
}

/* ------------------------------------------------------------------ */
/* Center Stage Renderer                                              */
/* ------------------------------------------------------------------ */

function AutoDraftObjNode({ o, selected, onDown }: { o: Obj2D; selected: boolean; onDown: (e: RPointerEvent<SVGGElement>) => void }) {
  const pal = OBJECT_PALETTES[o.palette % OBJECT_PALETTES.length];
  const sc = OBJECT_VARIANTS[o.variant % OBJECT_VARIANTS.length] * o.scale;
  const flip = o.flip ? -1 : 1;
  return (
    <g
      ref={(el) => {
        if (el) adObjRefs.set(o.id, el);
        else adObjRefs.delete(o.id);
      }}
      transform={`translate(${o.x} ${o.y}) rotate(${o.rotation}) scale(${sc * flip} ${sc})`}
      onPointerDown={onDown}
      style={{ cursor: "grab" }}
    >
      {o.src ? (
        <image href={o.src} x={-120} y={-240} width={240} height={240} preserveAspectRatio="xMidYMax meet" />
      ) : (
        <ObjectArt family={o.family} pal={pal} variant={o.variant} />
      )}
      {selected && <rect x={-90} y={-200} width={180} height={210} fill="none" stroke="#a855f7" strokeWidth={3} strokeDasharray="8 6" rx={8} />}
    </g>
  );
}

function AutoDraftStage() {
  const actors = useAutoDraft((s) => s.actors);
  const objects = useAutoDraft((s) => s.objects);
  const scene = useAutoDraft((s) => s.scene);
  const aspect = useAutoDraft((s) => s.aspect);
  const selected = useAutoDraft((s) => s.selected);
  const playing = useAutoDraft((s) => s.playing);
  const pickWalkTargetForClipId = useAutoDraft((s) => s.pickWalkTargetForClipId);
  const select = useAutoDraft((s) => s.select);
  const patchActor = useAutoDraft((s) => s.patchActor);
  const patchObject = useAutoDraft((s) => s.patchObject);
  const patchClip = useAutoDraft((s) => s.patchClip);
  const setPickWalkTarget = useAutoDraft((s) => s.setPickWalkTarget);
  const clips = useAutoDraft((s) => s.clips);
  const cameraClips = useAutoDraft((s) => s.cameraClips);

  const [W, H] = dimsOf(aspect);
  const gy = groundOf(aspect);
  const gyRef = useRef(gy);
  gyRef.current = gy;
  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ kind: "actor" | "object"; id: string; dx: number; dy: number } | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [full, setFull] = useState(false);
  const [curScene, setCurScene] = useState({ kind: scene.kind, palette: scene.palette });

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((es) => {
      const r = es[0].contentRect;
      setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onFs = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  // Animation loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let uiAcc = 0;
    let wasPlaying = false;
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const st = useAutoDraft.getState();
      if (st.playing) {
        wasPlaying = true;
        adClock.t += dt;
        const dur = projectDuration(st.clips, st.audioClips, st.cameraClips);
        if (adClock.t >= dur) {
          stopSpeaking();
          if (st.loop) adClock.t = 0;
          else {
            adClock.t = dur;
            st.setPlaying(false);
          }
        }
      } else {
        if (wasPlaying) {
          stopSpeaking();
          wasPlaying = false;
        }
        adClock.t = st.t;
      }

      if (st.audioClips && st.audioClips.length > 0) {
        voiceEngine.syncPlayback(st.audioClips, adClock.t, st.playing);
      } else {
        voiceEngine.stopAllPlayback();
      }

      for (const a of st.actors) {
        const d = figRegistry.get(a.id);
        if (!d) continue;
        const frame = evalActor(a, sortedClips(st.clips, a.id), adClock.t);
        frame.species = a.species;

        const activeAudio = st.audioClips?.find((c) => c.actorId === a.id && adClock.t >= c.start && adClock.t < c.start + c.duration);
        if (activeAudio && st.playing) {
          const flap = 0.35 + Math.sin(adClock.t * 22) * 0.3;
          frame.face.jaw = Math.max(frame.face.jaw ?? 0, flap);
          frame.face.talk = true;
          frame.face.viseme = Math.floor(adClock.t * 9) % 4;
        } else if (st.playing) {
          const speechClip = st.clips.find(
            (c) => c.actorId === a.id && adClock.t >= c.start && adClock.t < c.start + c.duration && c.say && c.say.trim(),
          );
          if (speechClip) {
            const flap = 0.25 + Math.sin(adClock.t * 18) * 0.2;
            frame.face.jaw = Math.max(frame.face.jaw ?? 0, flap);
            frame.face.talk = true;
            frame.face.viseme = Math.floor(adClock.t * 8) % 4;
          }
        }
        applyFigure(d, frame, gyRef.current + (a.y ?? 0), a.scale, frame.rotation ?? (a.rotation ?? 0));
      }

      for (const o of st.objects) {
        const el = adObjRefs.get(o.id);
        if (!el) continue;
        const driveClips = st.clips.filter((c) => c.actorId === o.id && c.kind === "drive");
        const f = evalObj(o, driveClips, adClock.t);
        const flip = o.flip ? -1 : 1;
        el.setAttribute("transform", `translate(${f.x} ${o.y - f.bob}) rotate(${o.rotation}) scale(${o.scale * flip} ${o.scale})`);
      }

      const cam = evalCamera(st.cameraClips, st.actors, st.objects, adClock.t, st.aspect, st.clips);
      if (svgRef.current) {
        svgRef.current.setAttribute("viewBox", `${cam.vx.toFixed(1)} ${cam.vy.toFixed(1)} ${cam.vw.toFixed(1)} ${cam.vh.toFixed(1)}`);
      }

      const sc = sceneAt(st.sceneClips, st.scene, adClock.t);
      setCurScene((prev) => (prev.kind === sc.kind && prev.palette === sc.palette ? prev : sc));

      if (st.playing) {
        uiAcc += dt;
        if (uiAcc > 0.06) {
          uiAcc = 0;
          st.setT(adClock.t);
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const toPt = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current;
    if (!svg) return null;
    const m = svg.getScreenCTM();
    if (!m) return null;
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(m.inverse());
  };

  const selWalk = useMemo(() => {
    if (selected?.kind !== "clip") return null;
    const c = clips.find((x) => x.id === selected.id);
    return c && c.kind === "walk" ? c : null;
  }, [selected, clips]);

  const { w, h } = fitAspect(full ? box.w : box.w - 20, full ? box.h : box.h - 20, W / H);
  const initCam = evalCamera(cameraClips, actors, objects, adClock.t, aspect, clips);

  return (
    <div ref={wrapRef} className={cn("relative flex min-h-0 flex-1 items-center justify-center overflow-hidden", full ? "bg-black" : "bg-[#101218]")}>
      <div className="relative overflow-hidden shadow-2xl ring-1 ring-white/10" style={{ width: w || "100%", height: h || "100%" }}>
        {w > 0 && (
          <svg
            ref={(el) => {
              svgRef.current = el;
              setAutoDraftSvg(el);
            }}
            viewBox={`${initCam.vx} ${initCam.vy} ${initCam.vw} ${initCam.vh}`}
            width="100%"
            height="100%"
            className="block select-none"
            onPointerMove={(e) => {
              const d = dragRef.current;
              if (!d) return;
              const p = toPt(e);
              if (!p) return;
              if (d.kind === "actor") patchActor(d.id, { x: Math.round(p.x + d.dx), y: Math.round(p.y - gyRef.current + d.dy) });
              else patchObject(d.id, { x: Math.round(p.x + d.dx), y: Math.round(p.y + d.dy) });
            }}
            onPointerUp={() => {
              dragRef.current = null;
            }}
            onPointerDown={(e) => {
              const targetId = pickWalkTargetForClipId || selWalk?.id;
              if (targetId) {
                const p = toPt(e);
                if (p) {
                  patchClip(targetId, { toX: Math.round(p.x) });
                  setPickWalkTarget(null);
                  return;
                }
              }
              select(null);
            }}
          >
            <BackgroundArt kind={curScene.kind} palette={curScene.palette} W={W} H={H} gy={gy} image={scene.image} />
            {objects.map((o) => (
              <AutoDraftObjNode
                key={o.id}
                o={o}
                selected={selected?.kind === "object" && selected.id === o.id}
                onDown={(e) => {
                  e.stopPropagation();
                  select({ kind: "object", id: o.id });
                  const p = toPt(e);
                  if (p) dragRef.current = { kind: "object", id: o.id, dx: o.x - p.x, dy: o.y - p.y };
                }}
              />
            ))}
            {actors.map((a) => (
              <Figure2D
                key={a.id}
                actor={a}
                selected={selected?.kind === "actor" && selected.id === a.id}
                onDown={(e) => {
                  e.stopPropagation();
                  select({ kind: "actor", id: a.id });
                  if (playing) return;
                  const p = toPt(e);
                  if (p) dragRef.current = { kind: "actor", id: a.id, dx: a.x - p.x, dy: (a.y ?? 0) - (p.y - gyRef.current) };
                }}
              />
            ))}
            {selWalk && (
              <g pointerEvents="none">
                <line x1={selWalk.toX} y1={0} x2={selWalk.toX} y2={H} stroke="#34d399" strokeWidth={3} strokeDasharray="10 6" />
                <text x={selWalk.toX + 10} y={54} fontSize={22} fill="#34d399" fontFamily="monospace" fontWeight={700}>
                  Walk Target: x={Math.round(selWalk.toX)}
                </text>
              </g>
            )}
          </svg>
        )}

        <div className="pointer-events-none absolute left-2 top-2 flex gap-1.5">
          <span className="rounded bg-black/70 px-2 py-0.5 text-[10px] font-bold text-violet-300 border border-violet-500/30">AUTODRAFT · 2D</span>
          <span className="rounded bg-black/70 px-2 py-0.5 text-[10px] font-semibold text-slate-200">{aspect}</span>
        </div>

        {(pickWalkTargetForClipId || selWalk) && (
          <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-emerald-500/90 px-3 py-1 text-[11px] font-bold text-black shadow">
            🎯 Click anywhere on the stage to set Walk Destination!
          </div>
        )}

        <button
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void wrapRef.current?.requestFullscreen?.();
          }}
          className="absolute right-2 top-2 flex items-center gap-1 rounded-md bg-black/70 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-black/90"
        >
          {full ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
          <span>{full ? "Exit" : "Fullscreen"}</span>
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Bottom Shot Timeline Bar                                           */
/* ------------------------------------------------------------------ */

function AutoDraftTimeline() {
  const t = useAutoDraft((s) => s.t);
  const playing = useAutoDraft((s) => s.playing);
  const loop = useAutoDraft((s) => s.loop);
  const actors = useAutoDraft((s) => s.actors);
  const clips = useAutoDraft((s) => s.clips);
  const cameraClips = useAutoDraft((s) => s.cameraClips);
  const audioClips = useAutoDraft((s) => s.audioClips);
  const selected = useAutoDraft((s) => s.selected);
  const setT = useAutoDraft((s) => s.setT);
  const setPlaying = useAutoDraft((s) => s.setPlaying);
  const setLoop = useAutoDraft((s) => s.setLoop);
  const select = useAutoDraft((s) => s.select);
  const addClip = useAutoDraft((s) => s.addClip);
  const patchClip = useAutoDraft((s) => s.patchClip);

  const [pps] = useState(65);
  const dur = projectDuration(clips, audioClips, cameraClips);
  const width = Math.max(dur + 2, 12) * pps;

  const activeActorId =
    selected?.kind === "actor"
      ? selected.id
      : selected?.kind === "clip"
        ? clips.find((c) => c.id === selected.id)?.actorId ?? actors[0]?.id
        : actors[0]?.id;

  const setTime = (nt: number) => {
    const clamped = Math.max(0, Math.min(nt, 300));
    adClock.t = clamped;
    setPlaying(false);
    setT(clamped);
  };

  return (
    <section className="flex h-[200px] shrink-0 flex-col border-t border-black/40 bg-[#151822]">
      {/* Transport */}
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-white/5 px-3">
        <button onClick={() => setTime(0)} className="rounded p-1.5 text-slate-300 hover:bg-white/10" title="Back to start">
          <SkipBack className="h-4 w-4" />
        </button>
        <button
          onClick={() => {
            if (playing) setPlaying(false);
            else {
              if (adClock.t >= dur) adClock.t = 0;
              setPlaying(true);
            }
          }}
          className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white shadow hover:brightness-110"
        >
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 translate-x-px" />}
        </button>
        <button onClick={() => setLoop(!loop)} className={cn("rounded p-1.5 hover:bg-white/10", loop ? "text-violet-300" : "text-slate-500")}>
          <Repeat className="h-4 w-4" />
        </button>
        <span className="font-mono text-xs text-slate-200">
          {fmtTime(t)} <span className="text-slate-600">/ {fmtTime(dur)}</span>
        </span>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            disabled={!activeActorId}
            onClick={() => {
              if (!activeActorId) return;
              const actor = actors.find((a) => a.id === activeActorId);
              addClip({
                actorId: activeActorId,
                start: Math.round(adClock.t * 10) / 10,
                duration: 2.5,
                kind: "walk",
                toX: Math.min(1180, (actor?.x ?? 500) + 220),
                expression: "happy",
              });
            }}
            className="flex items-center gap-1 rounded-md bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40"
          >
            <Footprints className="h-3 w-3" /> + Walk Movement
          </button>
          <button
            disabled={!activeActorId}
            onClick={() => {
              if (!activeActorId) return;
              addClip({
                actorId: activeActorId,
                start: Math.round(adClock.t * 10) / 10,
                duration: 2.8,
                kind: "act",
                stance: "stand",
                gesture: "explain",
                expression: "happy",
                talk: true,
                say: "New line!",
              });
            }}
            className="flex items-center gap-1 rounded-md bg-violet-500/25 border border-violet-500/40 px-2.5 py-1 text-[11px] font-bold text-violet-200 hover:bg-violet-500/35 disabled:opacity-40"
          >
            <Plus className="h-3 w-3" /> + Action &amp; Emotion
          </button>
        </div>
      </div>

      {/* Tracks */}
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="relative" style={{ width: 130 + width }}>
          {/* Ruler */}
          <div className="sticky top-0 z-20 flex h-5 border-b border-white/5 bg-[#151822]">
            <div className="sticky left-0 z-30 w-[130px] shrink-0 border-r border-white/5 bg-[#181b24]" />
            <div
              className="relative flex-1 cursor-pointer"
              onPointerDown={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setTime((e.clientX - r.left) / pps);
              }}
            >
              {Array.from({ length: Math.ceil(width / pps) + 1 }, (_, s) => (
                <div key={s} className="absolute top-0 h-full border-l border-white/10 pl-1 text-[9px] text-slate-500" style={{ left: s * pps }}>
                  {s}s
                </div>
              ))}
              <div className="pointer-events-none absolute top-0 h-screen w-0.5 bg-violet-400" style={{ left: t * pps }} />
            </div>
          </div>

          {/* Actor Rows */}
          {actors.map((a) => (
            <div key={a.id} className="flex h-11 border-b border-white/5">
              <div
                onClick={() => select({ kind: "actor", id: a.id })}
                className="sticky left-0 z-10 flex w-[130px] shrink-0 cursor-pointer items-center border-r border-white/5 bg-[#181b24] px-3 text-[11px] font-semibold text-slate-200 hover:text-white"
              >
                <span className="truncate">{a.name}</span>
              </div>
              <div
                className="relative flex-1"
                onPointerDown={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  setTime((e.clientX - r.left) / pps);
                }}
              >
                {clips
                  .filter((c) => c.actorId === a.id)
                  .map((c) => {
                    const isSel = selected?.kind === "clip" && selected.id === c.id;
                    return (
                      <div
                        key={c.id}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          select({ kind: "clip", id: c.id });
                          const startX = e.clientX;
                          const s0 = c.start;
                          const move = (ev: PointerEvent) => patchClip(c.id, { start: Math.max(0, Math.round((s0 + (ev.clientX - startX) / pps) * 10) / 10) });
                          const up = () => {
                            window.removeEventListener("pointermove", move);
                            window.removeEventListener("pointerup", up);
                          };
                          window.addEventListener("pointermove", move);
                          window.addEventListener("pointerup", up);
                        }}
                        className={cn(
                          "absolute top-1.5 flex h-8 cursor-grab items-center overflow-hidden rounded-md border px-2 text-[10px] font-semibold text-white shadow",
                          c.kind === "walk"
                            ? "border-emerald-400/60 bg-emerald-500/30"
                            : "border-violet-400/60 bg-violet-500/35",
                          isSel && "ring-2 ring-white",
                        )}
                        style={{ left: c.start * pps, width: Math.max(30, c.duration * pps) }}
                      >
                        <span className="truncate">
                          {c.kind === "walk" ? `🚶 → ${Math.round(c.toX)}` : `${c.gesture !== "none" ? c.gesture : c.stance} · ${c.expression}`}
                          {c.say ? ` "${c.say}"` : ""}
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Right Panel: Shot Director (Movements · Actions · Emotions)        */
/* ------------------------------------------------------------------ */

function AutoDraftRight() {
  const selected = useAutoDraft((s) => s.selected);
  const clips = useAutoDraft((s) => s.clips);
  const actors = useAutoDraft((s) => s.actors);
  const objects = useAutoDraft((s) => s.objects);
  const audioClips = useAutoDraft((s) => s.audioClips);
  const patchClip = useAutoDraft((s) => s.patchClip);
  const removeClip = useAutoDraft((s) => s.removeClip);
  const removeObject = useAutoDraft((s) => s.removeObject);
  const patchObject = useAutoDraft((s) => s.patchObject);
  const setPickWalkTarget = useAutoDraft((s) => s.setPickWalkTarget);
  const addAudioClip = useAutoDraft((s) => s.addAudioClip);
  const removeAudioClip = useAutoDraft((s) => s.removeAudioClip);

  const [dubGenerating, setDubGenerating] = useState(false);

  const selectedClip = selected?.kind === "clip" ? clips.find((c) => c.id === selected.id) ?? null : null;
  const selectedObj = selected?.kind === "object" ? objects.find((o) => o.id === selected.id) ?? null : null;

  const clipActor = selectedClip ? actors.find((a) => a.id === selectedClip.actorId) : null;
  const animalMode = clipActor ? isAnimal(clipActor.species) : false;

  const handleGenerateDub = async (clip: Clip2D, actor: Actor2D) => {
    if (!clip.say.trim()) return;
    setDubGenerating(true);
    try {
      const take = await generateSpeechAudioTake(clip.say, actor, clip.start, clip.expression);
      addAudioClip({
        actorId: actor.id,
        start: clip.start,
        duration: take.duration || clip.duration,
        audioUrl: take.audioUrl,
        label: `Dub: ${clip.say.slice(0, 18)}`,
        mocapFrames: take.mocapFrames,
      });
    } finally {
      setDubGenerating(false);
    }
  };

  return (
    <aside className="flex w-[320px] shrink-0 flex-col border-l border-black/40 bg-[#181b24]">
      <div className="border-b border-white/5 px-3 py-2.5 text-xs font-bold text-violet-200">
        🎬 Shot Director · Actions &amp; Emotions
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-4">
        {selectedClip && clipActor ? (
          <>
            <div className="flex items-center justify-between rounded-lg bg-violet-500/15 border border-violet-500/30 px-2.5 py-2">
              <div>
                <div className="text-xs font-bold text-white">{clipActor.name}&apos;s Shot</div>
                <div className="text-[10px] text-slate-400">
                  {selectedClip.start.toFixed(1)}s → {(selectedClip.start + selectedClip.duration).toFixed(1)}s
                </div>
              </div>
              <button
                onClick={() => removeClip(selectedClip.id)}
                className="rounded bg-red-500/20 px-2 py-1 text-[10px] font-semibold text-red-300 hover:bg-red-500/30"
              >
                Delete Shot
              </button>
            </div>

            {/* 1. MOVEMENT */}
            <Section title="1. Movement (Walk or Stay)">
              <div className="grid grid-cols-3 gap-1">
                {[
                  { id: "act", label: "🎬 Act" },
                  { id: "walk", label: "🚶 Walk" },
                  { id: "rest", label: "🌙 Hide" },
                ].map((k) => (
                  <button
                    key={k.id}
                    onClick={() =>
                      patchClip(selectedClip.id, {
                        kind: k.id as Clip2D["kind"],
                        toX: k.id === "walk" ? Math.min(1180, clipActor.x + 220) : selectedClip.toX,
                      })
                    }
                    className={cn(
                      "rounded-md py-1.5 text-[11px] font-bold transition",
                      selectedClip.kind === k.id ? "bg-emerald-500 text-black" : "bg-white/5 text-slate-400 hover:text-white",
                    )}
                  >
                    {k.label}
                  </button>
                ))}
              </div>

              {selectedClip.kind === "walk" && (
                <div className="space-y-2 rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-2.5 mt-2">
                  <Slider
                    label="Walk Destination X"
                    value={selectedClip.toX}
                    min={40}
                    max={1240}
                    step={10}
                    onChange={(v) => patchClip(selectedClip.id, { toX: v })}
                    format={(v) => `${Math.round(v)}px`}
                  />
                  <button
                    onClick={() => setPickWalkTarget(selectedClip.id)}
                    className="w-full rounded-md bg-emerald-500/25 border border-emerald-400/50 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/35"
                  >
                    🎯 Click Stage to Pick Walk Point
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <Slider
                  label="Speed"
                  value={selectedClip.speed}
                  min={0.4}
                  max={2.5}
                  step={0.1}
                  onChange={(v) => patchClip(selectedClip.id, { speed: v })}
                  format={(v) => `${v.toFixed(1)}×`}
                />
                <Field label="Facing">
                  <Select
                    value={selectedClip.facing ?? 0}
                    onChange={(v) => patchClip(selectedClip.id, { facing: Number(v) === 0 ? undefined : (Number(v) as 1 | -1) })}
                    options={[
                      { value: 0, label: "Auto" },
                      { value: 1, label: "Right →" },
                      { value: -1, label: "← Left" },
                    ]}
                  />
                </Field>
              </div>
            </Section>

            {/* 2. ACTIONS (STANCE & GESTURE) */}
            {selectedClip.kind !== "rest" && (
              <Section title="2. Actions & Poses">
                {selectedClip.kind === "act" && (
                  <>
                    <Field label="Body Stance">
                      <Select
                        value={selectedClip.stance}
                        onChange={(v) => patchClip(selectedClip.id, { stance: String(v) })}
                        options={animalMode ? ANIMAL_STANCE_OPTIONS : STANCE_OPTIONS}
                      />
                    </Field>
                    {!animalMode && (
                      <>
                        <Field label="Action / Gesture">
                          <Select
                            value={selectedClip.gesture}
                            onChange={(v) => patchClip(selectedClip.id, { gesture: String(v) })}
                            options={GESTURE_OPTIONS}
                          />
                        </Field>
                        <div className="grid grid-cols-3 gap-1 pt-1">
                          {QUICK_ACTIONS.map((qa) => (
                            <button
                              key={qa.id}
                              onClick={() => patchClip(selectedClip.id, { gesture: qa.id })}
                              className={cn(
                                "rounded border py-1 text-[10px] font-semibold transition truncate px-1",
                                selectedClip.gesture === qa.id
                                  ? "border-violet-400 bg-violet-500/30 text-white"
                                  : "border-white/5 bg-white/[0.03] text-slate-300 hover:bg-white/10",
                              )}
                            >
                              {qa.label}
                            </button>
                          ))}
                        </div>
                      </>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex-1">
                        <Slider
                          label="Intensity"
                          value={selectedClip.intensity}
                          min={0.4}
                          max={2.0}
                          step={0.1}
                          onChange={(v) => patchClip(selectedClip.id, { intensity: v })}
                        />
                      </div>
                      <Toggle label="Mirror" checked={selectedClip.mirror} onChange={(v) => patchClip(selectedClip.id, { mirror: v })} />
                    </div>
                  </>
                )}
              </Section>
            )}

            {/* 3. EMOTIONS */}
            <Section title="3. Emotions & Expressions">
              <div className="grid grid-cols-5 gap-1">
                {QUICK_EMOTIONS.map((em) => (
                  <button
                    key={em.id}
                    onClick={() => patchClip(selectedClip.id, { expression: em.id })}
                    className={cn(
                      "flex flex-col items-center rounded-lg border py-1.5 text-center transition",
                      selectedClip.expression === em.id
                        ? "border-amber-400 bg-amber-500/25 text-white shadow"
                        : "border-white/5 bg-white/[0.03] text-slate-400 hover:bg-white/10 hover:text-white",
                    )}
                    title={em.label}
                  >
                    <span className="text-base leading-none">{em.emoji}</span>
                    <span className="mt-1 text-[9px] font-semibold">{em.label}</span>
                  </button>
                ))}
              </div>
              <Field label="All Expressions">
                <Select
                  value={selectedClip.expression}
                  onChange={(v) => patchClip(selectedClip.id, { expression: String(v) })}
                  options={animalMode ? ANIMAL_EXPRESSION_OPTIONS : EXPRESSION_OPTIONS}
                />
              </Field>
            </Section>

            {/* 4. DIALOGUE & TIMING */}
            <Section title="4. Dialogue, Dub & Timing">
              <Field label="Speech Bubble Text">
                <textarea
                  rows={2}
                  value={selectedClip.say}
                  onChange={(e) => patchClip(selectedClip.id, { say: e.target.value, talk: !!e.target.value.trim() })}
                  className="w-full rounded border border-white/10 bg-black/40 p-2 text-xs text-slate-100 outline-none focus:border-violet-400"
                  placeholder="Type spoken line..."
                />
              </Field>
              <Toggle label="Talking Mouth Lip-Sync" checked={selectedClip.talk} onChange={(v) => patchClip(selectedClip.id, { talk: v })} />

              {selectedClip.say.trim() && (
                <div className="flex gap-1.5 pt-1">
                  <button
                    onClick={() =>
                      speakBrowser(selectedClip.say, {
                        preset: clipActor.voicePreset,
                        pitch: clipActor.voicePitch,
                        rate: clipActor.voiceRate,
                        expression: selectedClip.expression,
                      })
                    }
                    className="flex flex-1 items-center justify-center gap-1 rounded bg-white/10 py-1.5 text-[10.5px] font-semibold text-white hover:bg-white/20"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Preview
                  </button>
                  <button
                    disabled={dubGenerating}
                    onClick={() => void handleGenerateDub(selectedClip, clipActor)}
                    className="flex flex-1 items-center justify-center gap-1 rounded bg-gradient-to-r from-violet-600 to-fuchsia-600 py-1.5 text-[10.5px] font-bold text-white hover:brightness-110 disabled:opacity-50"
                  >
                    <span>🎙️ {dubGenerating ? "Saving..." : "Add Dub Voice"}</span>
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 pt-2">
                <Field label="Start (s)">
                  <NumberInput value={selectedClip.start} min={0} step={0.1} onChange={(v) => patchClip(selectedClip.id, { start: Math.max(0, v) })} />
                </Field>
                <Field label="Duration (s)">
                  <NumberInput value={selectedClip.duration} min={0.3} step={0.1} onChange={(v) => patchClip(selectedClip.id, { duration: Math.max(0.3, v) })} />
                </Field>
              </div>
            </Section>
          </>
        ) : selectedObj ? (
          <Section
            title={`Prop · ${selectedObj.name}`}
            right={
              <button onClick={() => removeObject(selectedObj.id)} className="rounded bg-red-500/20 px-2 py-0.5 text-[10px] text-red-300">
                Delete
              </button>
            }
          >
            <Slider label="Scale" value={selectedObj.scale} min={0.3} max={3.0} step={0.1} onChange={(v) => patchObject(selectedObj.id, { scale: v })} />
            <Slider label="Rotate" value={selectedObj.rotation} min={-180} max={180} step={5} onChange={(v) => patchObject(selectedObj.id, { rotation: v })} />
            <Toggle label="Flip Horizontal" checked={selectedObj.flip} onChange={(v) => patchObject(selectedObj.id, { flip: v })} />
          </Section>
        ) : (
          <div className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs text-slate-400 space-y-2">
            <p className="font-semibold text-slate-200">Select a Shot on the Timeline or Storyboard</p>
            <p className="text-[11px] text-slate-500">
              Then customize its <b>Movement</b> (Walk/Stay), <b>Actions</b> (Stance &amp; Gesture), <b>Emotions</b>, and <b>Dialogue</b> right here!
            </p>
          </div>
        )}

        {audioClips.length > 0 && (
          <Section title={`Dubbed Audio Tracks (${audioClips.length})`}>
            <div className="space-y-1">
              {audioClips.map((ac) => (
                <div key={ac.id} className="flex items-center justify-between rounded bg-white/[0.04] px-2 py-1 text-[10.5px] text-slate-300">
                  <span className="truncate">{ac.label || "Voice Take"} ({ac.start.toFixed(1)}s)</span>
                  <button onClick={() => removeAudioClip(ac.id)} className="text-red-300 hover:text-red-200">
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          </Section>
        )}
      </div>
    </aside>
  );
}
