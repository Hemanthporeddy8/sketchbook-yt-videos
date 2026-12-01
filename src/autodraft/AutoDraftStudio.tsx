import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as RPointerEvent,
} from "react";
import {
  AudioLines,
  Camera,
  ChevronLeft,
  Clapperboard,
  FolderOpen,
  Hand,
  Image as ImageIcon,
  Layers,
  Lock,
  Maximize2,
  Mic,
  Minimize2,
  Music,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  RotateCw,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Sparkles,
  Star,
  Trash2,
  Unlock,
  User,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { adClock, useAutoDraft, type SceneEffectMode } from "./autodraftStore";
import {
  AUTODRAFT_ANIMATIONS,
  AUTODRAFT_CHARACTERS,
  AUTODRAFT_TEMPLATES,
  CHARACTER_CATEGORIES,
  TURNAROUND_ANGLES,
  type AnimationTabKind,
  type AutoDraftAnimationItem,
  type AutoDraftPreset,
  type CharacterCategory,
  type TurnaroundAngle,
} from "./autodraftCatalog";
import {
  AnimationSilhouetteSvg,
  AutoDraftCardPreview,
  AutoDraftStageCharacter,
  type AdPoseState,
} from "./AutoDraftFigure";
import {
  MUSIC_TRACKS,
  SFX_ITEMS,
  playCartoonSfx,
  stopBackgroundMusic,
  toggleBackgroundMusic,
} from "./autodraftAudio";
import {
  HAIR_COLORS,
  OBJECT_FAMILIES,
  OBJECT_PALETTES,
  SCENE_KINDS,
  SCENE_PALETTES,
  SKIN_TONES,
} from "../twod/gen2d";
import { BackgroundArt, ObjectArt } from "../twod/art2d";
import {
  deg,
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
import { fmtTime, uid } from "../lib/util";
import { cn } from "../utils/cn";
import type { Actor2D, Clip2D } from "../twod/types2d";

type LeftRailTab = "character" | "media" | "templates" | "scenes" | "voice";
type RightToolTab = "assets" | "effects" | "music" | "sounds" | "inspector" | null;

const STAGE_BG_SWATCHES = ["#ffffff", "#f8fafc", "#fef3c7", "#e0f2fe", "#ede9fe", "#dcfce7", "#1e293b", "#090d16"];

export function AutoDraftStudio() {
  const [leftRail, setLeftRail] = useState<LeftRailTab>("character");
  const [rightTool, setRightTool] = useState<RightToolTab>(null);
  const [charSubView, setCharSubView] = useState<"library" | "animations">("library");
  const [scriptOpen, setScriptOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState<AutoDraftPreset | null>(null);
  const [activeMusic, setActiveMusic] = useState<string | null>(null);

  const selected = useAutoDraft((s) => s.selected);
  const actors = useAutoDraft((s) => s.actors);

  // Determine the focused actor whenever an actor or clip is selected
  const activeActor = useMemo(() => {
    const clips = useAutoDraft.getState().clips;
    if (selected?.kind === "actor") return actors.find((a) => a.id === selected.id) ?? actors[0] ?? null;
    if (selected?.kind === "clip") {
      const c = clips.find((k) => k.id === selected.id);
      if (c) return actors.find((a) => a.id === c.actorId) ?? actors[0] ?? null;
    }
    return actors[0] ?? null;
  }, [selected, actors]);

  useEffect(() => {
    return () => stopBackgroundMusic();
  }, []);

  // Keyboard spacebar play/pause & Delete selected clip/actor
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT")) return;
      const st = useAutoDraft.getState();
      if (e.key === " ") {
        e.preventDefault();
        if (st.playing) {
          st.setPlaying(false);
          voiceEngine.stopAllPlayback();
          stopSpeaking();
        } else {
          const end = projectDuration(st.clips, st.audioClips, st.cameraClips);
          if (adClock.t >= end) {
            adClock.t = 0;
            st.setT(0);
          }
          st.setPlaying(true);
        }
      } else if ((e.key === "Delete" || e.key === "Backspace") && st.selected) {
        if (st.selected.kind === "clip") st.removeClip(st.selected.id);
        else if (st.selected.kind === "object") st.removeObject(st.selected.id);
        else if (st.selected.kind === "actor") st.removeActor(st.selected.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const selectCharacterFromLibrary = (preset: AutoDraftPreset, angle: TurnaroundAngle) => {
    const st = useAutoDraft.getState();
    const existing = st.actors.find((a) => st.actorPresetIds[a.id] === preset.id || a.name === preset.name);
    if (existing) {
      st.select({ kind: "actor", id: existing.id });
      st.setActorAngle(existing.id, angle);
    } else {
      st.addPresetActor(preset, angle);
    }
    setCharSubView("animations");
  };

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden bg-[#0e1015] text-slate-200 select-none">
      {/* 1) LEFT SLIM VERTICAL ICON RAIL (Screenshot 2 & 3) */}
      <nav className="flex w-[72px] shrink-0 flex-col items-center gap-1 border-r border-white/10 bg-[#13151c] py-2.5 z-20">
        {(
          [
            { id: "character", label: "Character", icon: User, badge: null },
            { id: "media", label: "Media", icon: FolderOpen, badge: null },
            { id: "templates", label: "Templates", icon: Clapperboard, badge: null },
            { id: "scenes", label: "Scenes", icon: ImageIcon, badge: null },
            { id: "voice", label: "AI Voice", icon: Mic, badge: "AI" },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = leftRail === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                setLeftRail(item.id);
                if (item.id === "character" && active) {
                  setCharSubView((v) => (v === "library" ? "animations" : "library"));
                }
              }}
              className={cn(
                "relative flex w-[62px] flex-col items-center justify-center gap-1 rounded-lg py-2.5 text-[10px] font-medium transition",
                active ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-slate-200",
              )}
            >
              {item.badge && (
                <span className="absolute right-1.5 top-1 rounded bg-sky-500 px-1 text-[8px] font-extrabold text-white">
                  {item.badge}
                </span>
              )}
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}

        <div className="mt-auto w-full px-1.5">
          <button
            onClick={() => setScriptOpen(true)}
            title="AI Script-to-Scene Generator"
            className="flex w-full flex-col items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 py-2 text-[9px] font-bold text-cyan-300 hover:bg-cyan-500/20"
          >
            <Sparkles className="h-4 w-4" />
            <span>AI Script</span>
          </button>
        </div>
      </nav>

      {/* 2) CONTEXTUAL LEFT DRAWER (Screenshots 2 & 3) */}
      <aside className="flex w-[345px] shrink-0 flex-col border-r border-white/10 bg-[#151821] z-10">
        {leftRail === "character" ? (
          charSubView === "library" || !activeActor ? (
            <CharacterLibraryPanel
              onSelectPreset={selectCharacterFromLibrary}
              onEditPreset={(p) => setEditingPreset(p)}
              onCreateNew={() =>
                setEditingPreset({
                  id: `custom_${uid()}`,
                  name: "NEW HERO",
                  categories: ["Latest", "Pinned"],
                  species: "human",
                  voicePreset: "male",
                  scale: 1,
                  defaultAngle: "three_quarter_front",
                  app: { ...AUTODRAFT_CHARACTERS[0].app, shirt: "#2563eb", neckwearColor: "#facc15" },
                })
              }
            />
          ) : (
            <CharacterAnimationsPanel
              actor={activeActor}
              onBack={() => setCharSubView("library")}
              onCreateNew={() =>
                setEditingPreset({
                  id: `custom_${uid()}`,
                  name: "NEW HERO",
                  categories: ["Latest", "Pinned"],
                  species: "human",
                  voicePreset: "male",
                  scale: 1,
                  defaultAngle: "three_quarter_front",
                  app: { ...AUTODRAFT_CHARACTERS[0].app, shirt: "#2563eb", neckwearColor: "#facc15" },
                })
              }
            />
          )
        ) : leftRail === "media" ? (
          <MediaDrawer />
        ) : leftRail === "templates" ? (
          <TemplatesDrawer onOpenScript={() => setScriptOpen(true)} />
        ) : leftRail === "scenes" ? (
          <ScenesDrawer />
        ) : (
          <VoiceDrawer actor={activeActor} />
        )}
      </aside>

      {/* 3) CENTER COLUMN: STAGE VIEWPORT + CAPCUT TIMELINE */}
      <div className="relative flex min-w-0 flex-1 flex-col bg-[#0d0f14]">
        <AutoDraftStage
          onPickActor={() => {
            setLeftRail("character");
            setCharSubView("animations");
          }}
        />
        <AutoDraftTimeline onOpenScript={() => setScriptOpen(true)} />

        {/* Right Floating Tool Drawer (when a tool on the right rail is active) */}
        {rightTool && (
          <RightFloatingDrawer
            tool={rightTool}
            activeMusic={activeMusic}
            onToggleMusic={(id) => setActiveMusic(toggleBackgroundMusic(id))}
            onClose={() => setRightTool(null)}
          />
        )}
      </div>

      {/* 4) RIGHT SLIM VERTICAL TOOL RAIL (Screenshot 2 & 3) */}
      <aside className="flex w-[72px] shrink-0 flex-col items-center gap-1 border-l border-white/10 bg-[#13151c] py-2.5 z-20">
        {(
          [
            { id: "assets", label: "Asset Library", icon: Layers, badge: "AI" },
            { id: "effects", label: "Effects", icon: Sparkles, badge: null },
            { id: "music", label: "Music", icon: Music, badge: null },
            { id: "sounds", label: "Sounds", icon: AudioLines, badge: null },
            { id: "inspector", label: "Inspector", icon: SlidersHorizontal, badge: null },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = rightTool === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setRightTool((cur) => (cur === item.id ? null : item.id))}
              className={cn(
                "relative flex w-[62px] flex-col items-center justify-center gap-1 rounded-lg px-1 py-2.5 text-center text-[10px] font-medium leading-tight transition",
                active ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-slate-200",
              )}
            >
              {item.badge && (
                <span className="absolute right-1.5 top-1 rounded bg-sky-500 px-1 text-[8px] font-extrabold text-white">
                  {item.badge}
                </span>
              )}
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </aside>

      {editingPreset && (
        <CharacterEditorModal
          preset={editingPreset}
          onClose={() => setEditingPreset(null)}
          onSave={(saved) => {
            const st = useAutoDraft.getState();
            const existingCustom = st.customPresets.find((x) => x.id === saved.id);
            if (!existingCustom && !AUTODRAFT_CHARACTERS.some((x) => x.id === saved.id)) {
              st.addCustomPreset(saved);
            } else {
              // Patch existing stage actor(s) using this preset
              st.actors.forEach((a) => {
                if (st.actorPresetIds[a.id] === saved.id || a.name === saved.name) {
                  st.patchActor(a.id, { name: saved.name, app: { ...saved.app }, voicePreset: saved.voicePreset });
                }
              });
              if (!existingCustom) st.addCustomPreset({ ...saved, id: `custom_${uid()}` });
            }
            selectCharacterFromLibrary(saved, saved.defaultAngle);
            setEditingPreset(null);
          }}
        />
      )}

      {scriptOpen && <ScriptToSceneModal target="autodraft" onClose={() => setScriptOpen(false)} />}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Screenshot 2: Characters Library Drawer                                    */
/* -------------------------------------------------------------------------- */

function CharacterLibraryPanel({
  onSelectPreset,
  onEditPreset,
  onCreateNew,
}: {
  onSelectPreset: (p: AutoDraftPreset, angle: TurnaroundAngle) => void;
  onEditPreset: (p: AutoDraftPreset) => void;
  onCreateNew: () => void;
}) {
  const customPresets = useAutoDraft((s) => s.customPresets);
  const pinnedIds = useAutoDraft((s) => s.pinnedPresetIds);
  const togglePinPreset = useAutoDraft((s) => s.togglePinPreset);

  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<CharacterCategory>("All");
  const [cardAngles, setCardAngles] = useState<Record<string, TurnaroundAngle>>({});

  const allPresets = useMemo(() => [...customPresets, ...AUTODRAFT_CHARACTERS], [customPresets]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allPresets.filter((p) => {
      if (q && !p.name.toLowerCase().includes(q)) return false;
      if (cat === "All") return true;
      if (cat === "Pinned") return pinnedIds.includes(p.id);
      return p.categories.includes(cat);
    });
  }, [allPresets, query, cat, pinnedIds]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Header row */}
      <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
        <h2 className="text-[15px] font-bold text-white">Characters</h2>
        <button
          onClick={onCreateNew}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-200 hover:bg-white/10"
        >
          <span>Create</span>
          <span className="flex h-4 w-4 items-center justify-center rounded-full border border-white/40 text-[10px]">+</span>
        </button>
      </div>

      {/* Search bar */}
      <div className="px-4 pb-2.5">
        <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#1c202b] px-3 py-2">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Characters"
            className="w-full bg-transparent text-xs text-white placeholder-slate-400 outline-none"
          />
          {query && (
            <button onClick={() => setQuery("")} className="text-slate-400 hover:text-white">
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Category Pills (Screenshot 2) */}
      <div className="flex flex-wrap gap-1.5 px-4 pb-3">
        {CHARACTER_CATEGORIES.map((c) => {
          const active = cat === c;
          return (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={cn(
                "flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium transition",
                active
                  ? "border-white bg-white text-black font-semibold"
                  : "border-white/10 bg-[#1c202b] text-slate-300 hover:border-white/25 hover:text-white",
              )}
            >
              {c === "Pinned" && <Star className="h-3 w-3" />}
              <span>{c}</span>
            </button>
          );
        })}
      </div>

      {/* 2-Column Character Cards Grid */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-4">
        <div className="grid grid-cols-2 gap-2.5">
          {filtered.map((preset) => {
            const angle = cardAngles[preset.id] ?? preset.defaultAngle;
            const pinned = pinnedIds.includes(preset.id);
            return (
              <div
                key={preset.id}
                onClick={() => onSelectPreset(preset, angle)}
                className="group relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-[#1a1d26] p-2 transition hover:border-sky-400/60 hover:bg-[#1f2330]"
              >
                {/* Top Edit & Star Buttons */}
                <div className="flex items-start justify-between">
                  <span className="truncate text-[10px] font-bold tracking-wide text-slate-300">
                    {preset.name}
                  </span>
                  <div className="flex flex-col items-end gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditPreset(preset);
                      }}
                      className="flex items-center gap-1 rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-white/25"
                    >
                      <Pencil className="h-2.5 w-2.5" /> Edit
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePinPreset(preset.id);
                      }}
                      title={pinned ? "Unpin" : "Pin character"}
                      className={cn(
                        "flex h-5 w-5 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20",
                        pinned ? "text-amber-400" : "text-slate-400",
                      )}
                    >
                      <Star className={cn("h-3 w-3", pinned && "fill-amber-400")} />
                    </button>
                  </div>
                </div>

                {/* Illustrated Character Turnaround Preview */}
                <div className="flex items-center justify-center py-1">
                  <AutoDraftCardPreview preset={preset} angle={angle} className="h-32 w-24" />
                </div>

                {/* Bottom Angle Links: FRONT | 3/4 FRONT | 3/4 BACK | BACK | SIDE */}
                <div
                  className="mt-1 flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5 border-t border-white/10 pt-1.5"
                  onClick={(e) => e.stopPropagation()}
                >
                  {TURNAROUND_ANGLES.map((a, idx) => (
                    <span key={a.id} className="flex items-center gap-1">
                      <button
                        onClick={() => setCardAngles((m) => ({ ...m, [preset.id]: a.id }))}
                        className={cn(
                          "text-[7.5px] font-bold tracking-tight transition",
                          angle === a.id ? "text-sky-400 underline" : "text-slate-400 hover:text-white",
                        )}
                      >
                        {a.label}
                      </button>
                      {idx < TURNAROUND_ANGLES.length - 1 && (
                        <span className="text-[7px] text-slate-600">|</span>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Screenshot 3: Selected Character Animations / Movements / Emotions Drawer  */
/* -------------------------------------------------------------------------- */

function CharacterAnimationsPanel({
  actor,
  onBack,
  onCreateNew,
}: {
  actor: Actor2D;
  onBack: () => void;
  onCreateNew: () => void;
}) {
  const actorAngles = useAutoDraft((s) => s.actorAngles);
  const actorPresetIds = useAutoDraft((s) => s.actorPresetIds);
  const customPresets = useAutoDraft((s) => s.customPresets);
  const clips = useAutoDraft((s) => s.clips);
  const selected = useAutoDraft((s) => s.selected);
  const setActorAngle = useAutoDraft((s) => s.setActorAngle);
  const addClip = useAutoDraft((s) => s.addClip);
  const patchClip = useAutoDraft((s) => s.patchClip);
  const removeActor = useAutoDraft((s) => s.removeActor);
  const setPickWalkTarget = useAutoDraft((s) => s.setPickWalkTarget);
  const pickWalkTargetForClipId = useAutoDraft((s) => s.pickWalkTargetForClipId);
  const setPlaying = useAutoDraft((s) => s.setPlaying);

  const [animSearch, setAnimSearch] = useState("");
  const [animTab, setAnimTab] = useState<AnimationTabKind>("all");

  const angle = actorAngles[actor.id] ?? "three_quarter_front";
  const allPresets = useMemo(() => [...customPresets, ...AUTODRAFT_CHARACTERS], [customPresets]);
  const matchedPreset = useMemo(
    () =>
      allPresets.find((p) => p.id === actorPresetIds[actor.id] || p.name === actor.name) ?? {
        id: actor.id,
        name: actor.name,
        categories: ["Latest" as const],
        species: actor.species,
        voicePreset: actor.voicePreset ?? "male",
        scale: 1,
        defaultAngle: angle,
        app: actor.app,
      },
    [allPresets, actorPresetIds, actor, angle],
  );

  const actorClips = useMemo(() => clips.filter((c) => c.actorId === actor.id).sort((a, b) => a.start - b.start), [clips, actor.id]);
  const activeClip = useMemo(() => {
    if (selected?.kind === "clip") {
      const c = clips.find((k) => k.id === selected.id && k.actorId === actor.id);
      if (c) return c;
    }
    const atPlayhead = actorClips.find((c) => adClock.t >= c.start && adClock.t <= c.start + c.duration);
    return atPlayhead ?? actorClips[actorClips.length - 1] ?? null;
  }, [selected, clips, actor.id, actorClips]);

  const filteredAnims = useMemo(() => {
    const q = animSearch.trim().toLowerCase();
    return AUTODRAFT_ANIMATIONS.filter((item) => {
      if (q && !item.label.toLowerCase().includes(q)) return false;
      if (animTab === "all") return true;
      return item.category === animTab;
    });
  }, [animSearch, animTab]);

  const applyAnimationItem = (item: AutoDraftAnimationItem) => {
    const startT = activeClip ? activeClip.start : Math.max(0.1, Number(adClock.t.toFixed(1)));

    if (item.category === "actions") {
      const isWalkAction = item.stance === "walk" || item.stance === "run";
      const patch: Partial<Clip2D> = {
        kind: isWalkAction ? "walk" : "act",
        stance: item.stance ?? "stand",
        gesture: item.gesture ?? "none",
        speed: item.speed ?? 1,
        talk: item.talk ?? activeClip?.talk ?? false,
        toX: isWalkAction ? Math.min(1180, Math.max(100, actor.x + actor.facing * 240)) : actor.x,
      };
      if (activeClip) {
        patchClip(activeClip.id, patch);
      } else {
        addClip({ actorId: actor.id, start: startT, duration: 2.6, ...patch });
      }
      adClock.t = startT + 0.05;
      setPlaying(true);
    } else if (item.category === "movements") {
      let toX = actor.x;
      let facing: 1 | -1 = actor.facing;
      if (item.moveMode === "right" || item.moveMode === "run-right") {
        toX = Math.min(1180, actor.x + 280);
        facing = 1;
      } else if (item.moveMode === "left" || item.moveMode === "run-left") {
        toX = Math.max(100, actor.x - 280);
        facing = -1;
      } else if (item.moveMode === "enter-left") {
        useAutoDraft.getState().patchActor(actor.id, { x: 90, facing: 1 });
        toX = 560;
        facing = 1;
      } else if (item.moveMode === "exit-right") {
        toX = 1190;
        facing = 1;
      }
      const patch: Partial<Clip2D> = {
        kind: "walk",
        stance: item.moveMode?.includes("run") ? "run" : "walk",
        toX,
        facing,
        speed: item.speed ?? 1,
      };
      if (activeClip) {
        patchClip(activeClip.id, patch);
      } else {
        addClip({ actorId: actor.id, start: startT, duration: 2.8, ...patch });
      }
      if (angle === "front" || angle === "back") {
        setActorAngle(actor.id, "three_quarter_front");
      }
      adClock.t = startT + 0.05;
      setPlaying(true);
    } else if (item.category === "emotions") {
      const patch: Partial<Clip2D> = {
        expression: item.expression ?? "happy",
      };
      if (activeClip) {
        patchClip(activeClip.id, patch);
      } else {
        addClip({ actorId: actor.id, start: startT, duration: 2.4, ...patch });
      }
      setPlaying(true);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pb-2 pt-3.5">
        <h2 className="text-[15px] font-bold text-white">Characters</h2>
        <button
          onClick={onCreateNew}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold text-slate-200 hover:bg-white/10"
        >
          <span>Create</span>
          <span className="flex h-4 w-4 items-center justify-center rounded-full border border-white/40 text-[10px]">+</span>
        </button>
      </div>

      {/* Selected Character Header Card (< JAMES [Selected] — Screenshot 3) */}
      <div className="mx-3.5 mb-2.5 flex items-center justify-between rounded-xl border border-white/10 bg-[#1a1d26] px-2.5 py-2">
        <button
          onClick={onBack}
          className="flex min-w-0 items-center gap-2 text-left hover:opacity-90"
          title="Back to Character Library"
        >
          <ChevronLeft className="h-4 w-4 shrink-0 text-slate-300" />
          <div className="flex h-10 w-8 shrink-0 items-center justify-center overflow-hidden rounded bg-[#11131a]">
            <AutoDraftCardPreview preset={matchedPreset} angle={angle} className="h-10 w-8" />
          </div>
          <span className="truncate text-xs font-bold uppercase tracking-wide text-white">{actor.name}</span>
        </button>
        <div className="flex items-center gap-1.5">
          <span className="rounded-md bg-gradient-to-r from-indigo-500 to-rose-400 px-2.5 py-1 text-[10px] font-bold text-white shadow">
            Selected
          </span>
          <button
            onClick={() => {
              removeActor(actor.id);
              onBack();
            }}
            title="Remove character from stage"
            className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Search Animations */}
      <div className="px-3.5 pb-2">
        <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-[#1c202b] px-3 py-2">
          <Search className="h-3.5 w-3.5 text-slate-400" />
          <input
            value={animSearch}
            onChange={(e) => setAnimSearch(e.target.value)}
            placeholder="Search Animations"
            className="w-full bg-transparent text-xs text-white placeholder-slate-400 outline-none"
          />
        </div>
      </div>

      {/* Angle Tabs: FRONT | 3/4 FRONT | 3/4 BACK | BACK | SIDE (Screenshot 3) */}
      <div className="flex flex-wrap gap-1 px-3.5 pb-2">
        {TURNAROUND_ANGLES.map((a) => {
          const active = angle === a.id;
          return (
            <button
              key={a.id}
              onClick={() => setActorAngle(actor.id, a.id)}
              className={cn(
                "rounded-full px-2.5 py-1 text-[9.5px] font-bold tracking-wide transition",
                active ? "bg-white text-black shadow" : "bg-[#1c202b] text-slate-300 hover:bg-white/10 hover:text-white",
              )}
            >
              {a.label}
            </button>
          );
        })}
      </div>

      {/* Sub-Tabs: All | Actions | Movements | Emotions */}
      <div className="mx-3.5 mb-2 grid grid-cols-4 gap-1 rounded-lg bg-[#101218] p-1">
        {(
          [
            { id: "all", label: "All" },
            { id: "actions", label: "Actions" },
            { id: "movements", label: "Move" },
            { id: "emotions", label: "Emotions" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setAnimTab(t.id)}
            className={cn(
              "rounded-md py-1 text-[10px] font-semibold transition",
              animTab === t.id ? "bg-sky-500 text-black font-bold" : "text-slate-400 hover:text-white",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* 2-Column Dark Animation Silhouette Grid (Screenshot 3) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-2">
        <div className="grid grid-cols-2 gap-2">
          {filteredAnims.map((item) => {
            const isSelectedAnim =
              activeClip &&
              ((item.category === "actions" && activeClip.stance === item.stance && activeClip.gesture === (item.gesture ?? "none")) ||
                (item.category === "emotions" && activeClip.expression === item.expression));
            return (
              <button
                key={item.id}
                onClick={() => applyAnimationItem(item)}
                className={cn(
                  "flex flex-col items-center justify-between rounded-xl border p-2 transition",
                  isSelectedAnim
                    ? "border-sky-400 bg-sky-500/15"
                    : "border-white/10 bg-[#1a1d26] hover:border-white/30 hover:bg-[#202431]",
                )}
              >
                <div className="flex h-24 w-full items-center justify-center">
                  <AnimationSilhouetteSvg item={item} angle={angle} />
                </div>
                <span className="mt-1 w-full truncate text-left text-[11px] font-medium text-slate-200">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Inline Action/Dialogue Bar for Selected Clip */}
      {activeClip && (
        <div className="border-t border-white/10 bg-[#12141b] p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span>
              Clip: <b className="text-sky-300">{activeClip.stance}</b> · <b className="text-amber-300">{activeClip.expression}</b>
            </span>
            {activeClip.kind === "walk" && (
              <button
                onClick={() => setPickWalkTarget(pickWalkTargetForClipId === activeClip.id ? null : activeClip.id)}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[9px] font-bold",
                  pickWalkTargetForClipId === activeClip.id ? "bg-amber-400 text-black" : "bg-white/10 text-amber-300",
                )}
              >
                {pickWalkTargetForClipId === activeClip.id ? "Click Stage..." : "📍 Set Walk Point"}
              </button>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <input
              value={activeClip.say}
              onChange={(e) => patchClip(activeClip.id, { say: e.target.value, talk: e.target.value.trim().length > 0 })}
              placeholder="Type dialogue line..."
              className="min-w-0 flex-1 rounded border border-white/10 bg-black/40 px-2 py-1 text-[11px] text-white outline-none focus:border-sky-400"
            />
            <button
              onClick={() => {
                if (activeClip.say.trim()) {
                  speakBrowser(activeClip.say, {
                    preset: actor.voicePreset,
                    expression: activeClip.expression,
                  });
                }
              }}
              title="Preview Voice"
              className="rounded bg-sky-500/20 px-2 py-1 text-[10px] font-bold text-sky-300 hover:bg-sky-500/30"
            >
              🔊
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Secondary Left Drawers (Media, Templates, Scenes, AI Voice)                */
/* -------------------------------------------------------------------------- */

function MediaDrawer() {
  const setScene = useAutoDraft((s) => s.setScene);
  const setStageBgMode = useAutoDraft((s) => s.setStageBgMode);
  const addObject = useAutoDraft((s) => s.addObject);
  const aspect = useAutoDraft((s) => s.aspect);
  const bgInput = useRef<HTMLInputElement>(null);
  const propInput = useRef<HTMLInputElement>(null);

  const onUploadBg = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      if (typeof r.result === "string") {
        setScene({ image: r.result });
        setStageBgMode("scene");
      }
    };
    r.readAsDataURL(f);
  };

  const onUploadProp = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      if (typeof r.result === "string") {
        addObject({
          name: f.name.replace(/\.[^.]+$/, ""),
          family: -1,
          src: r.result,
          x: 640,
          y: groundOf(aspect),
          scale: 1,
        });
      }
    };
    r.readAsDataURL(f);
  };

  return (
    <div className="flex flex-1 flex-col gap-3 p-4 overflow-y-auto">
      <h2 className="text-[15px] font-bold text-white">Media & Imports</h2>
      <p className="text-xs text-slate-400">Upload custom background art or transparent PNG props directly into your stage.</p>
      <input ref={bgInput} type="file" accept="image/*" onChange={onUploadBg} className="hidden" />
      <input ref={propInput} type="file" accept="image/*" onChange={onUploadProp} className="hidden" />
      <button
        onClick={() => bgInput.current?.click()}
        className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-sky-400/50 bg-sky-500/10 py-4 text-xs font-bold text-sky-200 hover:bg-sky-500/20"
      >
        <ImageIcon className="h-4 w-4" /> Upload Background Image
      </button>
      <button
        onClick={() => propInput.current?.click()}
        className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/5 py-4 text-xs font-bold text-slate-200 hover:bg-white/10"
      >
        <Plus className="h-4 w-4" /> Import PNG / SVG Prop
      </button>
      <button
        onClick={() => {
          setScene({ image: undefined });
          setStageBgMode("white");
        }}
        className="rounded-lg bg-white/5 py-2 text-xs text-slate-300 hover:bg-white/10"
      >
        Clear Uploaded Background
      </button>
    </div>
  );
}

function TemplatesDrawer({ onOpenScript }: { onOpenScript: () => void }) {
  const applyTemplate = useAutoDraft((s) => s.applyTemplate);
  return (
    <div className="flex flex-1 flex-col gap-3 p-4 overflow-y-auto">
      <h2 className="text-[15px] font-bold text-white">Story Templates</h2>
      <button
        onClick={onOpenScript}
        className="flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-fuchsia-500 py-2.5 text-xs font-extrabold text-white shadow-lg"
      >
        <Sparkles className="h-4 w-4" /> Script-to-Scene Builder
      </button>
      <div className="space-y-2.5">
        {AUTODRAFT_TEMPLATES.map((tpl) => (
          <div
            key={tpl.id}
            className="rounded-xl border border-white/10 bg-[#1a1d26] p-3 hover:border-sky-400/50"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-white">{tpl.title}</span>
              <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[9px] font-bold text-sky-300">
                {tpl.badge}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">{tpl.desc}</p>
            <button
              onClick={() => applyTemplate(tpl.id)}
              className="mt-2.5 w-full rounded-lg bg-white/10 py-1.5 text-[11px] font-bold text-white hover:bg-sky-500 hover:text-black"
            >
              Use Template
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

function ScenesDrawer() {
  const scene = useAutoDraft((s) => s.scene);
  const stageBgMode = useAutoDraft((s) => s.stageBgMode);
  const stageBgColor = useAutoDraft((s) => s.stageBgColor);
  const setScene = useAutoDraft((s) => s.setScene);
  const setStageBgMode = useAutoDraft((s) => s.setStageBgMode);
  const setStageBgColor = useAutoDraft((s) => s.setStageBgColor);

  return (
    <div className="flex flex-1 flex-col gap-3 p-4 overflow-y-auto">
      <h2 className="text-[15px] font-bold text-white">Canvas & Backgrounds</h2>

      <div>
        <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Studio Backdrop Color
        </div>
        <div className="flex flex-wrap gap-2">
          {STAGE_BG_SWATCHES.map((hex) => (
            <button
              key={hex}
              onClick={() => setStageBgColor(hex)}
              className={cn(
                "h-7 w-7 rounded-lg border-2 transition",
                stageBgMode === "white" && stageBgColor === hex ? "border-sky-400 scale-110" : "border-white/20",
              )}
              style={{ backgroundColor: hex }}
              title={hex}
            />
          ))}
        </div>
      </div>

      <div>
        <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
          Illustrated Environments
        </div>
        <div className="grid grid-cols-2 gap-2">
          {SCENE_KINDS.map((kindName, idx) => {
            const active = stageBgMode === "scene" && scene.kind === idx;
            return (
              <button
                key={kindName}
                onClick={() => {
                  setScene({ kind: idx });
                  setStageBgMode("scene");
                }}
                className={cn(
                  "rounded-xl border p-2 text-left text-xs transition",
                  active ? "border-sky-400 bg-sky-500/15 text-white font-bold" : "border-white/10 bg-[#1a1d26] text-slate-300 hover:border-white/25",
                )}
              >
                <div className="truncate text-[11px]">{kindName}</div>
              </button>
            );
          })}
        </div>
      </div>

      {stageBgMode === "scene" && (
        <div>
          <div className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Time / Palette
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SCENE_PALETTES.map((pal, i) => (
              <button
                key={i}
                onClick={() => setScene({ palette: i })}
                className={cn(
                  "flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10px]",
                  scene.palette === i ? "border-sky-400 bg-sky-500/20 text-sky-200" : "border-white/10 text-slate-400",
                )}
              >
                <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: pal[0] }} />
                <span>Theme {i + 1}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function VoiceDrawer({ actor }: { actor: Actor2D | null }) {
  const [line, setLine] = useState("Hello everyone! Watch this animated story!");
  const [preset, setPreset] = useState<NonNullable<Actor2D["voicePreset"]>>(actor?.voicePreset ?? "male");
  const addClip = useAutoDraft((s) => s.addClip);
  const addAudioClip = useAutoDraft((s) => s.addAudioClip);
  const patchActor = useAutoDraft((s) => s.patchActor);

  const handleGenerateTalk = async () => {
    if (!actor || !line.trim()) return;
    const updatedActor: Actor2D = { ...actor, voicePreset: preset };
    patchActor(actor.id, { voicePreset: preset });
    const clipStart = Math.max(0.1, Number(adClock.t.toFixed(1)));
    const take = await generateSpeechAudioTake(line, updatedActor, clipStart, "happy");
    addClip({
      actorId: actor.id,
      start: clipStart,
      duration: Math.max(1.8, take.duration),
      kind: "act",
      stance: "stand",
      gesture: "explain",
      expression: "happy",
      talk: true,
      say: line,
    });
    if (take.audioUrl) {
      addAudioClip({
        actorId: actor.id,
        start: clipStart,
        duration: Math.max(1.8, take.duration),
        audioUrl: take.audioUrl,
      });
    }
    speakBrowser(line, { preset });
  };

  return (
    <div className="flex flex-1 flex-col gap-3 p-4 overflow-y-auto">
      <h2 className="text-[15px] font-bold text-white">AI Voice & Lip-Sync</h2>
      {!actor ? (
        <div className="rounded-lg bg-white/5 p-3 text-xs text-slate-400">
          Select or add a character first to attach speech & lip-sync.
        </div>
      ) : (
        <>
          <div className="rounded-lg bg-[#1a1d26] px-3 py-2 text-xs text-slate-300">
            Speaking as: <b className="text-sky-300">{actor.name}</b>
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-slate-400">Voice Character</label>
            <select
              value={preset}
              onChange={(e) => setPreset(e.target.value as NonNullable<Actor2D["voicePreset"]>)}
              className="mt-1 w-full rounded-lg border border-white/10 bg-[#1a1d26] px-2.5 py-2 text-xs text-white outline-none"
            >
              <option value="male">Male Narrator</option>
              <option value="female">Female Narrator</option>
              <option value="kid">Kid Energetic</option>
              <option value="monk">Deep Dramatic</option>
              <option value="cartoon">Cartoon Quirk</option>
              <option value="robot">AI Synth</option>
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold uppercase text-slate-400">Dialogue Line</label>
            <textarea
              rows={4}
              value={line}
              onChange={(e) => setLine(e.target.value)}
              className="mt-1 w-full rounded-lg border border-white/10 bg-[#1a1d26] p-2.5 text-xs text-white outline-none focus:border-sky-400"
            />
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => speakBrowser(line, { preset })}
              className="flex-1 rounded-lg bg-white/10 py-2 text-xs font-bold text-white hover:bg-white/20"
            >
              ▶ Preview
            </button>
            <button
              onClick={() => void handleGenerateTalk()}
              className="flex-1 rounded-lg bg-sky-500 py-2 text-xs font-bold text-black hover:bg-sky-400"
            >
              + Add Talk Clip
            </button>
          </div>
        </>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Stage Viewport (Screenshot 2 & 3 crisp white / scene stage)                */
/* -------------------------------------------------------------------------- */

function AutoDraftStage({ onPickActor }: { onPickActor: () => void }) {
  const aspect = useAutoDraft((s) => s.aspect);
  const actors = useAutoDraft((s) => s.actors);
  const actorAngles = useAutoDraft((s) => s.actorAngles);
  const actorPresetIds = useAutoDraft((s) => s.actorPresetIds);
  const customPresets = useAutoDraft((s) => s.customPresets);
  const objects = useAutoDraft((s) => s.objects);
  const clips = useAutoDraft((s) => s.clips);
  const cameraClips = useAutoDraft((s) => s.cameraClips);
  const scene = useAutoDraft((s) => s.scene);
  const sceneClips = useAutoDraft((s) => s.sceneClips);
  const stageBgMode = useAutoDraft((s) => s.stageBgMode);
  const stageBgColor = useAutoDraft((s) => s.stageBgColor);
  const sceneEffect = useAutoDraft((s) => s.sceneEffect);
  const selected = useAutoDraft((s) => s.selected);
  const playing = useAutoDraft((s) => s.playing);
  const tState = useAutoDraft((s) => s.t);
  const pickWalkTargetForClipId = useAutoDraft((s) => s.pickWalkTargetForClipId);
  const select = useAutoDraft((s) => s.select);
  const patchActor = useAutoDraft((s) => s.patchActor);
  const patchObject = useAutoDraft((s) => s.patchObject);
  const patchClip = useAutoDraft((s) => s.patchClip);
  const setPickWalkTarget = useAutoDraft((s) => s.setPickWalkTarget);

  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [liveTime, setLiveTime] = useState(adClock.t);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const dragRef = useRef<{
    kind: "actor" | "object";
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const spokenRef = useRef(new Set<string>());

  useEffect(() => {
    setAutoDraftSvg(svgRef.current);
    return () => setAutoDraftSvg(null);
  }, []);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setBox({ w: r.width, h: r.height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Keep synced when scrubbed externally
  useEffect(() => {
    if (!playing) setLiveTime(adClock.t);
  }, [tState, playing]);

  // 60fps playback & lip-sync / voice playback loop
  useEffect(() => {
    if (!playing) {
      spokenRef.current.clear();
      return;
    }
    let raf = 0;
    let last = performance.now();
    let storeSync = 0;

    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      const st = useAutoDraft.getState();
      const end = projectDuration(st.clips, st.audioClips, st.cameraClips);
      let nextT = adClock.t + dt;
      if (nextT >= end) {
        spokenRef.current.clear();
        stopSpeaking();
        voiceEngine.stopAllPlayback();
        if (st.loop && st.rec !== "recording") {
          nextT = 0;
        } else {
          adClock.t = end;
          st.setT(end);
          st.setPlaying(false);
          setLiveTime(end);
          return;
        }
      }
      adClock.t = nextT;
      setLiveTime(nextT);
      voiceEngine.syncPlayback(st.audioClips, nextT, true);

      for (const c of st.clips) {
        if (c.say && c.say.trim() && nextT >= c.start && nextT < c.start + c.duration) {
          if (!spokenRef.current.has(c.id)) {
            spokenRef.current.add(c.id);
            const hasRecorded = st.audioClips.some(
              (ac) => ac.actorId === c.actorId && nextT >= ac.start && nextT <= ac.start + ac.duration,
            );
            if (!hasRecorded) {
              const a = st.actors.find((x) => x.id === c.actorId);
              speakBrowser(c.say, { preset: a?.voicePreset, expression: c.expression });
            }
          }
        }
      }

      storeSync += dt;
      if (storeSync >= 0.08) {
        storeSync = 0;
        st.setT(nextT);
      }
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const [W, H] = dimsOf(aspect);
  const gy = groundOf(aspect);
  const curScene = sceneAt(sceneClips, scene, liveTime);
  const cam = evalCamera(cameraClips, actors, objects, liveTime, aspect, clips);
  const allPresets = useMemo(() => [...customPresets, ...AUTODRAFT_CHARACTERS], [customPresets]);

  const toStageCoords = (clientX: number, clientY: number) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return { x: 640, y: gy };
    return {
      x: ((clientX - rect.left) / rect.width) * W,
      y: ((clientY - rect.top) / rect.height) * H,
    };
  };

  const onSvgDown = (e: RPointerEvent<SVGSVGElement>) => {
    if (pickWalkTargetForClipId) {
      const pt = toStageCoords(e.clientX, e.clientY);
      patchClip(pickWalkTargetForClipId, { toX: Math.round(pt.x) });
      setPickWalkTarget(null);
      return;
    }
    select(null);
  };

  const onSvgMove = (e: RPointerEvent<SVGSVGElement>) => {
    if (!dragRef.current) return;
    const pt = toStageCoords(e.clientX, e.clientY);
    const dx = pt.x - dragRef.current.startX;
    const dy = pt.y - dragRef.current.startY;
    if (dragRef.current.kind === "actor") {
      patchActor(dragRef.current.id, {
        x: Math.round(dragRef.current.origX + dx),
        y: Math.round(dragRef.current.origY + dy),
      });
    } else {
      patchObject(dragRef.current.id, {
        x: Math.round(dragRef.current.origX + dx),
        y: Math.round(dragRef.current.origY + dy),
      });
    }
  };

  const ratio = W / H;
  const { w, h } = fitAspect(Math.max(200, box.w - 32), Math.max(160, box.h - 24), ratio);

  return (
    <div
      ref={wrapRef}
      className="relative flex min-h-0 flex-1 items-center justify-center overflow-hidden bg-[#0e1015] p-3"
    >
      {/* Top-right floating stage controls */}
      <div className="absolute right-3 top-3 z-20 flex items-center gap-1.5">
        {pickWalkTargetForClipId && (
          <span className="animate-pulse rounded-md bg-amber-400 px-2.5 py-1 text-[10px] font-bold text-black">
            Click anywhere on white stage to set walk destination
          </span>
        )}
        <button
          onClick={() => {
            if (document.fullscreenElement) void document.exitFullscreen();
            else void wrapRef.current?.requestFullscreen?.();
          }}
          title="Fullscreen Stage"
          className="flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-black/60 text-slate-200 hover:bg-white/15"
        >
          {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
        </button>
      </div>

      {/* Crisp Canvas Stage (Screenshot 2 & 3 White Default + Camera Framing) */}
      <div
        className="relative overflow-hidden rounded-sm shadow-2xl ring-1 ring-white/15"
        style={{ width: w || "100%", height: h || "100%", background: stageBgColor }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="h-full w-full"
          onPointerDown={onSvgDown}
          onPointerMove={onSvgMove}
          onPointerUp={() => {
            dragRef.current = null;
          }}
          onPointerLeave={() => {
            dragRef.current = null;
          }}
        >
          {/* Camera Transform Wrapper */}
          <g transform={`translate(${W / 2}, ${H / 2}) scale(${cam.zoom}) translate(${-cam.panX}, ${-cam.panY})`}>
            {stageBgMode === "scene" ? (
              <BackgroundArt kind={curScene.kind} palette={curScene.palette} W={W} H={H} gy={gy} image={scene.image} />
            ) : (
              <rect x={-400} y={-400} width={W + 800} height={H + 800} fill={stageBgColor} />
            )}

            {/* Props / Objects */}
            {objects.map((o) => {
              const p = evalObj(o, sortedClips(clips, o.id), liveTime);
              const pal = OBJECT_PALETTES[o.palette % OBJECT_PALETTES.length];
              return (
                <g
                  key={o.id}
                  transform={`translate(${p.x}, ${o.y + p.bob}) scale(${o.scale * (o.flip ? -1 : 1)}, ${o.scale}) rotate(${o.rotation})`}
                  style={{ cursor: "grab" }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const pt = toStageCoords(e.clientX, e.clientY);
                    select({ kind: "object", id: o.id });
                    dragRef.current = { kind: "object", id: o.id, startX: pt.x, startY: pt.y, origX: o.x, origY: o.y };
                  }}
                >
                  {o.src ? (
                    <image href={o.src} x={-90} y={-140} width={180} height={140} preserveAspectRatio="xMidYMax meet" />
                  ) : (
                    <ObjectArt family={o.family} pal={pal} variant={o.variant} />
                  )}
                </g>
              );
            })}

            {/* Characters (AutoDraft Multi-Angle Rig) */}
            {actors.map((a) => {
              const actorClipList = sortedClips(clips, a.id);
              const ev = evalActor(a, actorClipList, liveTime);
              if (ev.hidden) return null;
              const activeClipNow = actorClipList.find((c) => liveTime >= c.start && liveTime < c.start + c.duration);
              const angle = actorAngles[a.id] ?? "three_quarter_front";
              const preset = allPresets.find((p) => p.id === actorPresetIds[a.id] || p.name === a.name);
              const pose: Partial<AdPoseState> = {
                x: ev.x,
                facing: ev.facing,
                lean: deg(ev.angles.spine ?? 0),
                bob: ev.py,
                walkPhase: ev.gait * Math.PI * 2,
                armR: deg(ev.angles.rUpperArm ?? 0),
                armL: deg(ev.angles.lUpperArm ?? 0),
                foreR: deg(ev.angles.rLowerArm ?? 0),
                foreL: deg(ev.angles.lLowerArm ?? 0),
                legR: deg(ev.angles.rUpperLeg ?? 0),
                legL: deg(ev.angles.lUpperLeg ?? 0),
                headTilt: deg(ev.angles.head ?? 0),
                expression: activeClipNow?.expression ?? "neutral",
                talkOpen: ev.face.jaw ?? 0,
                blink: ev.face.blinkL ?? 0,
                stance: activeClipNow?.stance ?? "stand",
                gesture: activeClipNow?.gesture ?? "none",
              };
              return (
                <AutoDraftStageCharacter
                  key={a.id}
                  actor={a}
                  angle={angle}
                  shirtPattern={preset?.shirtPattern}
                  selected={selected?.kind === "actor" && selected.id === a.id}
                  talkText={ev.bubble}
                  pose={pose}
                  onDown={(e) => {
                    e.stopPropagation();
                    const pt = toStageCoords(e.clientX, e.clientY);
                    select({ kind: "actor", id: a.id });
                    onPickActor();
                    dragRef.current = {
                      kind: "actor",
                      id: a.id,
                      startX: pt.x,
                      startY: pt.y,
                      origX: a.x,
                      origY: a.y ?? gy,
                    };
                  }}
                />
              );
            })}
          </g>

          {/* Visual Stage Effects Overlay */}
          {sceneEffect === "vignette" && (
            <rect
              x={0}
              y={0}
              width={W}
              height={H}
              fill="none"
              stroke="#000000"
              strokeOpacity={0.35}
              strokeWidth={110}
              pointerEvents="none"
            />
          )}
          {sceneEffect === "spotlight" && (
            <ellipse
              cx={W / 2}
              cy={H * 0.48}
              rx={W * 0.32}
              ry={H * 0.42}
              fill="#fde047"
              fillOpacity={0.08}
              pointerEvents="none"
            />
          )}
          {sceneEffect === "warm" && (
            <rect x={0} y={0} width={W} height={H} fill="#fb923c" fillOpacity={0.1} pointerEvents="none" />
          )}
          {sceneEffect === "cool" && (
            <rect x={0} y={0} width={W} height={H} fill="#38bdf8" fillOpacity={0.1} pointerEvents="none" />
          )}
        </svg>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Screenshot 2 & 3 Bottom CapCut-Style Timeline + Camera Track               */
/* -------------------------------------------------------------------------- */

function AutoDraftTimeline({ onOpenScript }: { onOpenScript: () => void }) {
  const actors = useAutoDraft((s) => s.actors);
  const clips = useAutoDraft((s) => s.clips);
  const cameraClips = useAutoDraft((s) => s.cameraClips);
  const audioClips = useAutoDraft((s) => s.audioClips);
  const playing = useAutoDraft((s) => s.playing);
  const loop = useAutoDraft((s) => s.loop);
  const t = useAutoDraft((s) => s.t);
  const selected = useAutoDraft((s) => s.selected);
  const setPlaying = useAutoDraft((s) => s.setPlaying);
  const setLoop = useAutoDraft((s) => s.setLoop);
  const setT = useAutoDraft((s) => s.setT);
  const select = useAutoDraft((s) => s.select);
  const patchClip = useAutoDraft((s) => s.patchClip);
  const addClip = useAutoDraft((s) => s.addClip);
  const addCameraClip = useAutoDraft((s) => s.addCameraClip);
  const removeCameraClip = useAutoDraft((s) => s.removeCameraClip);

  const [pxPerSec, setPxPerSec] = useState(72);
  const [camLocked, setCamLocked] = useState(false);

  const totalDur = Math.max(12, Math.ceil(projectDuration(clips, audioClips, cameraClips) + 2));

  const seekTo = (sec: number) => {
    const clamped = Math.max(0, Math.min(totalDur, sec));
    adClock.t = clamped;
    setT(clamped);
  };

  const togglePlay = () => {
    if (playing) {
      setPlaying(false);
      stopSpeaking();
      voiceEngine.stopAllPlayback();
    } else {
      if (adClock.t >= totalDur - 1) seekTo(0);
      setPlaying(true);
    }
  };

  const scrubTimeline = (e: RPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    seekTo(x / pxPerSec);
  };

  const secondMarks = useMemo(() => Array.from({ length: totalDur + 1 }, (_, i) => i), [totalDur]);

  return (
    <section className="flex h-[215px] shrink-0 flex-col border-t border-white/10 bg-[#12141a]">
      {/* Transport Bar (matches Screenshot 2 & 3!) */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <div className="flex items-center gap-1.5 text-xs text-slate-400">
          <button
            onClick={() => {
              const target = actors[0];
              if (target) {
                addClip({
                  actorId: target.id,
                  start: Number(t.toFixed(1)),
                  duration: 2.5,
                  kind: "act",
                  stance: "stand",
                  gesture: "wave",
                  expression: "happy",
                });
              }
            }}
            className="flex items-center gap-1 rounded-md bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
          >
            <Plus className="h-3 w-3" /> Add Clip
          </button>
          <button
            onClick={() =>
              addCameraClip({
                start: Number(t.toFixed(1)),
                duration: 2.5,
                shot: "close",
                targetId: actors[0]?.id,
                zoom: 1.35,
                label: "Zoom Cut",
              })
            }
            className="flex items-center gap-1 rounded-md bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-sky-300 hover:bg-sky-500/20"
          >
            <Camera className="h-3 w-3" /> + Cam Cut
          </button>
        </div>

        {/* Center Transport Controls */}
        <div className="flex items-center gap-2">
          <button onClick={() => seekTo(0)} className="rounded p-1.5 text-slate-300 hover:bg-white/10" title="Start">
            <SkipBack className="h-4 w-4" />
          </button>
          <button onClick={() => seekTo(t - 5)} className="rounded p-1.5 text-slate-300 hover:bg-white/10" title="-5s">
            <RotateCcw className="h-4 w-4" />
          </button>
          <button
            onClick={togglePlay}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-black shadow hover:scale-105 transition"
            title={playing ? "Pause (Space)" : "Play (Space)"}
          >
            {playing ? <Pause className="h-4 w-4 fill-black" /> : <Play className="h-4 w-4 fill-black ml-0.5" />}
          </button>
          <button
            onClick={onOpenScript}
            className="rounded p-1.5 text-slate-300 hover:bg-white/10"
            title="Script-to-Scene"
          >
            <Clapperboard className="h-4 w-4" />
          </button>
          <button onClick={() => seekTo(t + 5)} className="rounded p-1.5 text-slate-300 hover:bg-white/10" title="+5s">
            <RotateCw className="h-4 w-4" />
          </button>
          <button onClick={() => seekTo(totalDur - 2)} className="rounded p-1.5 text-slate-300 hover:bg-white/10" title="End">
            <SkipForward className="h-4 w-4" />
          </button>
          <span className="ml-2 font-mono text-xs text-slate-300">{fmtTime(t)}</span>
          <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold text-slate-300">1x</span>
          <button
            onClick={() => setLoop(!loop)}
            title="Toggle Loop"
            className={cn("rounded p-1.5 transition", loop ? "text-sky-400" : "text-slate-500 hover:text-slate-200")}
          >
            <Repeat className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Right Timeline Tools */}
        <div className="flex items-center gap-1.5 text-slate-300">
          <button
            onClick={() => {
              if (selected?.kind === "clip") {
                const clip = clips.find((c) => c.id === selected.id);
                if (clip && t > clip.start + 0.3 && t < clip.start + clip.duration - 0.3) {
                  const firstDur = Number((t - clip.start).toFixed(2));
                  const secondDur = Number((clip.duration - firstDur).toFixed(2));
                  patchClip(clip.id, { duration: firstDur });
                  addClip({ ...clip, start: Number(t.toFixed(2)), duration: secondDur });
                }
              }
            }}
            title="Split selected clip at playhead"
            className="rounded p-1.5 hover:bg-white/10"
          >
            <Scissors className="h-3.5 w-3.5" />
          </button>
          <button title="Hand Mode" className="rounded bg-white/10 p-1.5 text-white">
            <Hand className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => setPxPerSec((p) => Math.max(36, p - 14))} className="rounded p-1.5 hover:bg-white/10" title="Zoom Out">
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button onClick={() => setPxPerSec((p) => Math.min(140, p + 14))} className="rounded p-1.5 hover:bg-white/10" title="Zoom In">
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Scrollable Ruler + Tracks */}
      <div className="flex min-h-0 flex-1 overflow-auto">
        {/* Left Sticky Track Headers */}
        <div className="sticky left-0 z-10 flex w-[112px] shrink-0 flex-col border-r border-white/10 bg-[#12141a]">
          <div className="h-6 border-b border-white/10" />
          <div className="flex h-10 items-center justify-between border-b border-white/10 px-2.5 text-[11px] font-semibold text-slate-300">
            <span>Camera</span>
            <button onClick={() => setCamLocked((v) => !v)} className="text-slate-400 hover:text-white">
              {camLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            </button>
          </div>
          {actors.map((a) => (
            <div
              key={a.id}
              onClick={() => select({ kind: "actor", id: a.id })}
              className="flex h-11 cursor-pointer items-center justify-between border-b border-white/5 px-2.5 text-[11px] font-semibold text-slate-200 hover:bg-white/5"
            >
              <span className="truncate">{a.name}</span>
            </div>
          ))}
        </div>

        {/* Right Track Grid */}
        <div className="relative flex-1" style={{ minWidth: totalDur * pxPerSec + 80 }}>
          {/* Time Ruler */}
          <div
            onPointerDown={scrubTimeline}
            className="relative flex h-6 cursor-pointer items-end border-b border-white/10 bg-[#151821]"
          >
            {secondMarks.map((s) => (
              <div
                key={s}
                style={{ left: s * pxPerSec }}
                className="absolute bottom-0 flex flex-col items-start text-[10px] text-slate-400"
              >
                <span className="pl-1 pb-0.5">{s}</span>
                <div className="h-1.5 w-px bg-white/25" />
              </div>
            ))}
          </div>

          {/* Playhead Red/White Line */}
          <div
            style={{ left: t * pxPerSec }}
            className="pointer-events-none absolute bottom-0 top-0 z-20 w-0.5 bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]"
          />

          {/* Camera Track */}
          <div className="relative h-10 border-b border-white/10 bg-[#101218]">
            {cameraClips.map((cc) => (
              <div
                key={cc.id}
                style={{ left: cc.start * pxPerSec, width: Math.max(28, cc.duration * pxPerSec) }}
                className="group absolute top-1.5 flex h-7 items-center justify-between rounded-md border border-indigo-400/50 bg-indigo-500/25 px-2 text-[10px] font-semibold text-indigo-100"
              >
                <span className="truncate">{cc.label || cc.shot}</span>
                {!camLocked && (
                  <button
                    onClick={() => removeCameraClip(cc.id)}
                    className="hidden text-indigo-200 hover:text-rose-300 group-hover:block"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Actor Clip Tracks */}
          {actors.map((a) => {
            const list = sortedClips(clips, a.id);
            return (
              <div key={a.id} className="relative h-11 border-b border-white/5 bg-[#12141a]">
                {list.map((c) => {
                  const isSel = selected?.kind === "clip" && selected.id === c.id;
                  const isMove = c.kind === "walk" || c.kind === "drive";
                  return (
                    <div
                      key={c.id}
                      onClick={(e) => {
                        e.stopPropagation();
                        select({ kind: "clip", id: c.id });
                        seekTo(c.start);
                      }}
                      style={{ left: c.start * pxPerSec, width: Math.max(36, c.duration * pxPerSec) }}
                      className={cn(
                        "absolute top-1.5 flex h-8 cursor-pointer items-center justify-between overflow-hidden rounded-md border px-2 text-[10px] font-bold transition",
                        isMove
                          ? "border-emerald-400/60 bg-emerald-500/25 text-emerald-100"
                          : "border-sky-400/60 bg-sky-500/25 text-sky-100",
                        isSel && "ring-2 ring-white",
                      )}
                    >
                      <span className="truncate">
                        {isMove ? `Walk →` : c.gesture !== "none" ? c.gesture : c.stance} · {c.expression}
                      </span>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */
/* Right Floating Tool Popover (Asset Library, Effects, Music, Sounds, Insp)  */
/* -------------------------------------------------------------------------- */

function RightFloatingDrawer({
  tool,
  activeMusic,
  onToggleMusic,
  onClose,
}: {
  tool: Exclude<RightToolTab, null>;
  activeMusic: string | null;
  onToggleMusic: (id: string) => void;
  onClose: () => void;
}) {
  const sceneEffect = useAutoDraft((s) => s.sceneEffect);
  const setSceneEffect = useAutoDraft((s) => s.setSceneEffect);
  const addObject = useAutoDraft((s) => s.addObject);
  const aspect = useAutoDraft((s) => s.aspect);
  const selected = useAutoDraft((s) => s.selected);
  const clips = useAutoDraft((s) => s.clips);
  const patchClip = useAutoDraft((s) => s.patchClip);
  const removeClip = useAutoDraft((s) => s.removeClip);
  const gy = groundOf(aspect);

  const selClip = selected?.kind === "clip" ? clips.find((c) => c.id === selected.id) ?? null : null;

  return (
    <div className="absolute bottom-[225px] right-3 top-3 z-30 flex w-72 flex-col overflow-hidden rounded-xl border border-white/15 bg-[#161922]/95 shadow-2xl backdrop-blur">
      <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-2.5">
        <span className="text-xs font-bold uppercase tracking-wide text-white">
          {tool === "assets"
            ? "Asset Library"
            : tool === "effects"
            ? "Stage Effects"
            : tool === "music"
            ? "Background Music"
            : tool === "sounds"
            ? "Cartoon Sound Effects"
            : "Clip Inspector"}
        </span>
        <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white">
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {tool === "assets" && (
          <div className="grid grid-cols-2 gap-2">
            {OBJECT_FAMILIES.map((fam, idx) => (
              <button
                key={fam}
                onClick={() =>
                  addObject({
                    name: fam,
                    family: idx,
                    palette: 0,
                    variant: 0,
                    x: 640,
                    y: fam === "Cloud" || fam === "Sun" || fam === "Moon" || fam === "Star" ? 160 : gy,
                    scale: 1,
                  })
                }
                className="flex flex-col items-center gap-1 rounded-lg border border-white/10 bg-[#1d212d] p-2 hover:border-sky-400"
              >
                <svg viewBox="-60 -120 120 130" className="h-14 w-14">
                  <ObjectArt family={idx} pal={OBJECT_PALETTES[0]} variant={0} />
                </svg>
                <span className="text-[10px] font-semibold text-slate-200">{fam}</span>
              </button>
            ))}
          </div>
        )}

        {tool === "effects" && (
          <div className="space-y-2">
            {(
              [
                { id: "none", label: "Clean Studio (No Filter)" },
                { id: "spotlight", label: "✨ Center Spotlight Glow" },
                { id: "vignette", label: "🎬 Cinema Vignette Frame" },
                { id: "warm", label: "☀️ Warm Golden Grade" },
                { id: "cool", label: "❄️ Cool Mystery Blue" },
              ] as { id: SceneEffectMode; label: string }[]
            ).map((fx) => (
              <button
                key={fx.id}
                onClick={() => setSceneEffect(fx.id)}
                className={cn(
                  "w-full rounded-lg border px-3 py-2 text-left text-xs font-semibold transition",
                  sceneEffect === fx.id ? "border-sky-400 bg-sky-500/20 text-white" : "border-white/10 bg-white/5 text-slate-300",
                )}
              >
                {fx.label}
              </button>
            ))}
          </div>
        )}

        {tool === "music" && (
          <div className="space-y-2">
            {MUSIC_TRACKS.map((tr) => {
              const active = activeMusic === tr.id;
              return (
                <button
                  key={tr.id}
                  onClick={() => onToggleMusic(tr.id)}
                  className={cn(
                    "flex w-full items-center justify-between rounded-lg border px-3 py-2.5 text-left transition",
                    active ? "border-emerald-400 bg-emerald-500/20 text-white" : "border-white/10 bg-white/5 text-slate-300 hover:border-white/25",
                  )}
                >
                  <div>
                    <div className="text-xs font-bold">{tr.label}</div>
                    <div className="text-[10px] text-slate-400">{tr.vibe}</div>
                  </div>
                  <span className="text-xs font-bold text-sky-300">{active ? "Stop" : "▶ Play"}</span>
                </button>
              );
            })}
          </div>
        )}

        {tool === "sounds" && (
          <div className="grid grid-cols-2 gap-2">
            {SFX_ITEMS.map((sfx) => (
              <button
                key={sfx.id}
                onClick={() => playCartoonSfx(sfx.id)}
                className="flex flex-col items-start rounded-lg border border-white/10 bg-white/5 p-2.5 text-left hover:border-sky-400 hover:bg-sky-500/15"
              >
                <span className="text-lg">{sfx.emoji}</span>
                <span className="mt-1 text-xs font-bold text-white">{sfx.label}</span>
                <span className="text-[10px] text-slate-400">{sfx.desc}</span>
              </button>
            ))}
          </div>
        )}

        {tool === "inspector" && (
          <>
            {!selClip ? (
              <div className="rounded-lg bg-white/5 p-3 text-xs text-slate-400">
                Click any clip block in the timeline below to inspect timing, speed, and dialogue.
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] text-slate-400">Start (s)</label>
                    <input
                      type="number"
                      step={0.1}
                      value={selClip.start}
                      onChange={(e) => patchClip(selClip.id, { start: Math.max(0, Number(e.target.value) || 0) })}
                      className="mt-1 w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-400">Duration (s)</label>
                    <input
                      type="number"
                      step={0.1}
                      value={selClip.duration}
                      onChange={(e) => patchClip(selClip.id, { duration: Math.max(0.3, Number(e.target.value) || 1) })}
                      className="mt-1 w-full rounded border border-white/10 bg-black/40 px-2 py-1 text-white"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">Speed: {selClip.speed.toFixed(1)}x</label>
                  <input
                    type="range"
                    min={0.5}
                    max={2.5}
                    step={0.1}
                    value={selClip.speed}
                    onChange={(e) => patchClip(selClip.id, { speed: Number(e.target.value) })}
                    className="mt-1 w-full accent-sky-400"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">Speech Bubble Text</label>
                  <input
                    value={selClip.say}
                    onChange={(e) => patchClip(selClip.id, { say: e.target.value, talk: e.target.value.trim().length > 0 })}
                    className="mt-1 w-full rounded border border-white/10 bg-black/40 px-2 py-1.5 text-white"
                  />
                </div>
                <button
                  onClick={() => removeClip(selClip.id)}
                  className="flex w-full items-center justify-center gap-1 rounded-lg bg-rose-500/20 py-2 font-bold text-rose-300 hover:bg-rose-500/30"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete Clip
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Character Editor / Creator Modal ("Edit" & "Create +" on Screenshot 2)     */
/* -------------------------------------------------------------------------- */

function CharacterEditorModal({
  preset,
  onSave,
  onClose,
}: {
  preset: AutoDraftPreset;
  onSave: (p: AutoDraftPreset) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<AutoDraftPreset>({ ...preset, app: { ...preset.app } });
  const [previewAngle, setPreviewAngle] = useState<TurnaroundAngle>(preset.defaultAngle);

  const patchApp = (p: Partial<AutoDraftPreset["app"]>) => setDraft((d) => ({ ...d, app: { ...d.app, ...p } }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="flex w-full max-w-2xl overflow-hidden rounded-2xl border border-white/15 bg-[#151821] shadow-2xl">
        {/* Left Live Turnaround Preview */}
        <div className="flex w-64 flex-col items-center justify-between border-r border-white/10 bg-[#101218] p-4">
          <div className="text-xs font-bold uppercase tracking-wide text-slate-300">{draft.name}</div>
          <AutoDraftCardPreview preset={draft} angle={previewAngle} className="h-56 w-40" />
          <div className="flex flex-wrap justify-center gap-1">
            {TURNAROUND_ANGLES.map((a) => (
              <button
                key={a.id}
                onClick={() => setPreviewAngle(a.id)}
                className={cn(
                  "rounded px-2 py-0.5 text-[9px] font-bold",
                  previewAngle === a.id ? "bg-sky-500 text-black" : "bg-white/10 text-slate-300",
                )}
              >
                {a.label}
              </button>
            ))}
          </div>
        </div>

        {/* Right Controls */}
        <div className="flex flex-1 flex-col gap-3 p-5 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
              <Wand2 className="h-4 w-4 text-sky-400" /> Customize Character
            </h3>
            <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-white/10">
              <X className="h-4 w-4" />
            </button>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase text-slate-400">Character Name</label>
            <input
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-white/10 bg-black/40 px-3 py-1.5 text-white outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase text-slate-400">Skin Tone</label>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {SKIN_TONES.map((c) => (
                <button
                  key={c}
                  onClick={() => patchApp({ skin: c })}
                  className={cn("h-6 w-6 rounded-full border-2", draft.app.skin === c ? "border-sky-400" : "border-white/20")}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="text-[10px] font-bold uppercase text-slate-400">Hair Color</label>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {HAIR_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => patchApp({ hair: c, beardColor: c })}
                  className={cn("h-6 w-6 rounded-full border-2", draft.app.hair === c ? "border-sky-400" : "border-white/20")}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400">Shirt</label>
              <input
                type="color"
                value={draft.app.shirt}
                onChange={(e) => patchApp({ shirt: e.target.value })}
                className="mt-1 h-8 w-full cursor-pointer rounded bg-transparent"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400">Pants</label>
              <input
                type="color"
                value={draft.app.pants}
                onChange={(e) => patchApp({ pants: e.target.value })}
                className="mt-1 h-8 w-full cursor-pointer rounded bg-transparent"
              />
            </div>
            <div>
              <label className="text-[10px] font-bold uppercase text-slate-400">Tie / Trim</label>
              <input
                type="color"
                value={draft.app.neckwearColor || draft.app.accentColor || "#1e3a8a"}
                onChange={(e) => patchApp({ neckwearColor: e.target.value, accentColor: e.target.value })}
                className="mt-1 h-8 w-full cursor-pointer rounded bg-transparent"
              />
            </div>
          </div>

          <div className="flex items-center gap-4 pt-1">
            <label className="flex items-center gap-1.5 text-slate-300">
              <input type="checkbox" checked={draft.app.beard} onChange={(e) => patchApp({ beard: e.target.checked })} />
              Beard
            </label>
            <label className="flex items-center gap-1.5 text-slate-300">
              <input type="checkbox" checked={(draft.app.glasses ?? 0) > 0} onChange={(e) => patchApp({ glasses: e.target.checked ? 3 : 0 })} />
              Glasses
            </label>
            <label className="flex items-center gap-1.5 text-slate-300">
              <input type="checkbox" checked={draft.app.dress} onChange={(e) => patchApp({ dress: e.target.checked })} />
              Dress / Skirt
            </label>
          </div>

          <div className="mt-auto flex justify-end gap-2 pt-2">
            <button onClick={onClose} className="rounded-lg bg-white/10 px-4 py-2 font-semibold text-slate-300 hover:bg-white/20">
              Cancel
            </button>
            <button
              onClick={() => onSave(draft)}
              className="rounded-lg bg-sky-500 px-5 py-2 font-bold text-black hover:bg-sky-400"
            >
              Save & Use Character
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
