import { useMemo, useRef, useState } from "react";
import { Box, Plus, Search, Sparkles, Upload } from "lucide-react";
import { CATALOG, CATALOG_CATEGORIES, type CatalogCategory } from "../lib/catalog";
import { ACTION_CATEGORIES, buildMotionPresets, motionVariantCount } from "../lib/motions";
import { useStore } from "../store";
import { usePlayback } from "../playback";
import { cn } from "../utils/cn";
import { ImageTo3DModal } from "../three/ImageTo3DModal";
import { importGlbFile } from "../three/glbStore";

const PAGE = 120;

export function Library() {
  const [sub, setSub] = useState<"characters" | "motions">("characters");
  const [imgModalOpen, setImgModalOpen] = useState(false);
  const [glbLoading, setGlbLoading] = useState(false);
  const [glbError, setGlbError] = useState<string | null>(null);
  const glbInputRef = useRef<HTMLInputElement>(null);
  const addGlbModel = useStore((s) => s.addGlbModel);
  const addExplainerProp = useStore((s) => s.addExplainerProp);

  const handleGlbPick = async (file: File) => {
    setGlbLoading(true);
    setGlbError(null);
    try {
      const { id, name } = await importGlbFile(file);
      addGlbModel({ glbId: id, name });
    } catch (err) {
      console.error("GLB import error:", err);
      setGlbError("Could not load .glb/.gltf model. Use a valid binary .glb or self-contained .gltf.");
    } finally {
      setGlbLoading(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-1.5 p-2 border-b border-white/5">
        <button
          onClick={() => setImgModalOpen(true)}
          className="w-full flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-cyan-500/20 to-blue-600/20 border border-cyan-500/40 py-2 text-xs font-bold text-cyan-200 hover:from-cyan-500/30 hover:to-blue-600/30 shadow-md transition"
        >
          <Sparkles className="h-4 w-4 text-cyan-300" />
          <span>📦 Image to 3D Model Converter</span>
        </button>

        <button
          onClick={() => glbInputRef.current?.click()}
          disabled={glbLoading}
          className="w-full flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-amber-500/15 to-orange-600/15 border border-amber-500/40 py-1.5 text-[11px] font-bold text-amber-200 hover:from-amber-500/25 hover:to-orange-600/25 transition disabled:opacity-50"
          title="Import real Blender / Sketchfab / Poly Pizza .glb or .gltf 3D models"
        >
          <Upload className="h-3.5 w-3.5 text-amber-300" />
          <span>{glbLoading ? "Loading 3D Model..." : "Import .GLB / .GLTF 3D Model"}</span>
        </button>
        {glbError && (
          <div className="rounded-md border border-rose-500/40 bg-rose-500/10 px-2 py-1.5 text-[10px] text-rose-200">
            {glbError}
          </div>
        )}
        <input
          ref={glbInputRef}
          type="file"
          accept=".glb,.gltf"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void handleGlbPick(f);
            e.target.value = "";
          }}
        />

        {/* Explainer VFX Props */}
        <div className="pt-1">
          <div className="mb-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            <Box className="h-3 w-3 text-fuchsia-400" /> 3D Explainer VFX Props
          </div>
          <div className="grid grid-cols-3 gap-1">
            <button
              onClick={() => addExplainerProp("energy-flow")}
              className="rounded border border-white/10 bg-white/[0.04] py-1.5 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/20"
              title="Animated glowing electron/energy flow beam"
            >
              ⚡ Energy Flow
            </button>
            <button
              onClick={() => addExplainerProp("arrow-3d")}
              className="rounded border border-white/10 bg-white/[0.04] py-1.5 text-[10px] font-semibold text-amber-200 hover:bg-amber-500/20"
              title="Glowing 3D callout pointer arrow"
            >
              ➡️ 3D Arrow
            </button>
            <button
              onClick={() => addExplainerProp("solar-cell")}
              className="rounded border border-white/10 bg-white/[0.04] py-1.5 text-[10px] font-semibold text-cyan-200 hover:bg-cyan-500/20"
              title="Multi-layer 3D Solar Cell cutaway"
            >
              ☀️ Solar Cell
            </button>
          </div>
        </div>
      </div>

      <div className="flex gap-1 border-b border-white/5 p-2">
        {(["characters", "motions"] as const).map((k) => (
          <button
            key={k}
            onClick={() => setSub(k)}
            className={cn(
              "flex-1 rounded-md px-2 py-1.5 text-xs font-semibold capitalize transition",
              sub === k ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-slate-200",
            )}
          >
            {k === "characters" ? `Characters · ${CATALOG.length}` : `Motions · ${buildMotionPresets().length.toLocaleString()}+`}
          </button>
        ))}
      </div>
      {sub === "characters" ? <CharacterLibrary /> : <MotionLibrary />}
      {imgModalOpen && <ImageTo3DModal onClose={() => setImgModalOpen(false)} />}
    </div>
  );
}

function CharacterLibrary() {
  const addCharacter = useStore((s) => s.addCharacter);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<CatalogCategory | "All">("Heroes");
  const [limit, setLimit] = useState(PAGE);

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase();
    return CATALOG.filter(
      (c) =>
        (cat === "All" || c.category === cat) &&
        (!term || c.name.toLowerCase().includes(term) || c.tags.some((t) => t.includes(term)) || c.config.species.toLowerCase().includes(term)),
    );
  }, [q, cat]);

  const counts = useMemo(() => {
    const m: Record<string, number> = {};
    for (const c of CATALOG) m[c.category] = (m[c.category] ?? 0) + 1;
    return m;
  }, []);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 p-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="Search people, animals, memeoji…"
            className="w-full rounded-md border border-white/10 bg-black/30 py-2 pl-8 pr-2 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500/60"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {(["All", ...CATALOG_CATEGORIES] as const).map((c) => (
            <button
              key={c}
              onClick={() => {
                setCat(c);
                setLimit(PAGE);
              }}
              className={cn(
                "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition",
                cat === c ? "border-cyan-400 bg-cyan-400/15 text-cyan-200" : "border-white/10 text-slate-400 hover:border-white/25",
              )}
            >
              {c}
              <span className="ml-1 text-slate-500">{c === "All" ? CATALOG.length : counts[c]}</span>
            </button>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">{filtered.length} matches · click + to add to your scene</p>
      </div>
      <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto px-3 pb-3">
        {filtered.slice(0, limit).map((c) => (
          <div key={c.id} className="group flex items-center gap-2.5 rounded-lg border border-white/5 bg-white/[0.03] p-2 hover:border-white/15 hover:bg-white/[0.06]">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg"
              style={{ background: `linear-gradient(135deg, ${c.config.rig === "human" ? c.config.top : c.config.bodyColor}, ${c.config.rig === "human" ? c.config.skin : c.config.bellyColor})` }}
            >
              {c.emoji}
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-semibold text-slate-100">{c.name}</div>
              <div className="truncate text-[10px] text-slate-500">
                {c.category} · {c.config.rig}
                {c.config.species ? ` · ${c.config.species}` : ""}
              </div>
            </div>
            <button
              onClick={() => addCharacter(c)}
              title="Add to scene"
              className="flex h-7 w-7 items-center justify-center rounded-md bg-cyan-500/15 text-cyan-300 opacity-70 transition hover:bg-cyan-500/30 hover:opacity-100"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
        ))}
        {filtered.length > limit && (
          <button onClick={() => setLimit((l) => l + PAGE)} className="w-full rounded-md border border-white/10 py-2 text-xs text-slate-300 hover:bg-white/5">
            Show more ({filtered.length - limit} left)
          </button>
        )}
      </div>
    </div>
  );
}

function MotionLibrary() {
  const selectedId = useStore((s) => s.selectedCharId);
  const rig = useStore((s) => s.characters.find((c) => c.id === s.selectedCharId)?.config.rig);
  const addClip = useStore((s) => s.addClip);
  const [mq, setMq] = useState("");
  const [mCat, setMCat] = useState<string>("All");
  const [mLimit, setMLimit] = useState(90);

  const variants = motionVariantCount();
  const allPresets = useMemo(() => buildMotionPresets(rig), [rig]);
  const filtered = useMemo(() => {
    const term = mq.trim().toLowerCase();
    return allPresets.filter(
      (p) =>
        (mCat === "All" || p.cat === mCat) &&
        (!term || p.label.toLowerCase().includes(term) || p.cat.toLowerCase().includes(term) || p.style.toLowerCase().includes(term)),
    );
  }, [allPresets, mq, mCat]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 border-b border-white/5 p-3">
        <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-2.5">
          <div className="text-[10px] uppercase tracking-wider text-cyan-300">Pre-loaded Actions & Movements</div>
          <div className="mt-0.5 flex items-baseline gap-2">
            <span className="text-lg font-bold text-white">{allPresets.length.toLocaleString()}+</span>
            <span className="text-[10px] text-slate-400">presets ({variants.toLocaleString()} total variants)</span>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            value={mq}
            onChange={(e) => {
              setMq(e.target.value);
              setMLimit(90);
            }}
            placeholder="Search sword, bow, walk, royal, dance…"
            className="w-full rounded-md border border-white/10 bg-black/30 py-2 pl-8 pr-2 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-cyan-500/60"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {["All", ...ACTION_CATEGORIES].map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setMCat(cat);
                setMLimit(90);
              }}
              className={cn(
                "rounded-full border px-2 py-0.5 text-[10px] font-medium transition",
                mCat === cat ? "border-cyan-400 bg-cyan-400/15 text-cyan-200" : "border-white/10 text-slate-400 hover:border-white/25",
              )}
            >
              {cat}
            </button>
          ))}
        </div>

        {!selectedId && <p className="text-[10px] text-amber-300/80">Select a character in Cast to apply motions.</p>}
        {selectedId && rig && (
          <p className="text-[10px] text-slate-500">
            Showing {filtered.length.toLocaleString()} {rig} motions · click to add to timeline
          </p>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <div className="grid grid-cols-2 gap-1.5">
          {filtered.slice(0, mLimit).map((a) => (
            <button
              key={a.key}
              disabled={!selectedId}
              onClick={() => {
                if (!selectedId) return;
                addClip({
                  characterId: selectedId,
                  start: Math.max(0, Math.round(usePlayback.getState().time * 10) / 10),
                  duration: 3,
                  kind: "action",
                  actionId: a.actionId,
                  style: a.style,
                  intensity: a.intensity,
                  speed: a.speed,
                  mirror: a.mirror,
                  variant: 0,
                  expression: "neutral",
                  talk: false,
                });
              }}
              className="rounded-md border border-white/5 bg-white/[0.03] px-2 py-1.5 text-left text-[11px] text-slate-200 transition hover:border-cyan-500/40 hover:bg-cyan-500/10 disabled:opacity-40"
            >
              <div className="truncate font-medium">{a.label}</div>
              <span className="block truncate text-[9px] text-slate-500">{a.cat} · {a.rig}</span>
            </button>
          ))}
        </div>
        {filtered.length > mLimit && (
          <button
            onClick={() => setMLimit((l) => l + 120)}
            className="mt-2.5 w-full rounded-md border border-white/10 py-2 text-xs text-slate-300 hover:bg-white/5"
          >
            Show more ({(filtered.length - mLimit).toLocaleString()} left)
          </button>
        )}
      </div>
    </div>
  );
}
