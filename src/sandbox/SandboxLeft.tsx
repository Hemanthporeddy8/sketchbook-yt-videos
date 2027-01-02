import { useMemo, useState } from "react";
import { Blocks, Box, Compass, RotateCcw, RotateCw, Search, Sparkles, Sun, Trash2, Users } from "lucide-react";
import { ASSETS, ASSET_CATS, ASSET_MAP, type AssetCat } from "./assets";
import { SANDBOX_COLORS, useSandbox, type SceneTemplateId, type TimeOfDay } from "./sandboxStore";
import { WORLDS } from "../three/Worlds";
import { cn } from "../utils/cn";
import { Section, Slider, Toggle } from "../ui/ui-kit";
import { CastTab } from "./CastTab";

const PAGE = 90;

const SCENE_KITS: { id: SceneTemplateId; label: string; desc: string }[] = [
  { id: "starter", label: "Town Square", desc: "Cottage, shop, car, fountain & Kai" },
  { id: "market", label: "Market Festival", desc: "Village stalls, crates & 3 villagers" },
  { id: "forest-camp", label: "Forest Mystery", desc: "Glowing crystal, pines, camp & scouts" },
  { id: "city-chase", label: "Neon City Chase", desc: "Night avenue, coupe, bus & patrol" },
  { id: "desert-oasis", label: "Desert Oasis", desc: "Dunes, palms, plane & Captain Ari" },
];

const TIMES: { id: TimeOfDay; label: string }[] = [
  { id: "dawn", label: "Dawn" },
  { id: "day", label: "Day" },
  { id: "golden", label: "Golden" },
  { id: "sunset", label: "Sunset" },
  { id: "night", label: "Night" },
];

const SNAPS: (0 | 0.5 | 1 | 2)[] = [0, 0.5, 1, 2];

/** World, Props, Cast, and Blocks Studio Builder drawer on the left. */
export function SandboxLeft() {
  const open = useSandbox((s) => s.drawerOpen);
  const setDrawer = useSandbox((s) => s.setDrawer);
  const [tab, setTab] = useState<"world" | "assets" | "chars" | "blocks">("world");
  if (!open) return null;

  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-r border-black/40 bg-[#1f2126]">
      <div className="flex h-7 shrink-0 items-center justify-between border-b border-black/30 px-3 text-[11px] font-semibold text-slate-300">
        <span>Studio Builder</span>
        <button onClick={() => setDrawer(false)} className="rounded px-1.5 text-slate-400 hover:bg-white/10 hover:text-white">
          Hide
        </button>
      </div>
      <div className="grid grid-cols-4 gap-0.5 border-b border-black/30 p-1">
        {(
          [
            { id: "world", label: "World", icon: Compass },
            { id: "assets", label: "Props", icon: Box },
            { id: "chars", label: "Cast", icon: Users },
            { id: "blocks", label: "Blocks", icon: Blocks },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "flex flex-col items-center gap-1 rounded-md py-1.5 text-[10px] font-semibold transition",
              tab === t.id ? "bg-[#e87d0d]/20 text-[#ffb36b]" : "text-slate-500 hover:bg-white/5 hover:text-slate-300",
            )}
          >
            <t.icon className="h-3.5 w-3.5" />
            {t.label}
          </button>
        ))}
      </div>
      {tab === "world" && <WorldTab />}
      {tab === "assets" && <AssetsTab />}
      {tab === "chars" && <CastTab />}
      {tab === "blocks" && <BlocksTab />}
    </aside>
  );
}

function WorldTab() {
  const worldId = useSandbox((s) => s.worldId);
  const setWorld = useSandbox((s) => s.setWorld);
  const env = useSandbox((s) => s.env);
  const updateEnv = useSandbox((s) => s.updateEnv);
  const loadSceneTemplate = useSandbox((s) => s.loadSceneTemplate);

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
      <Section title="Story Scene Kits (1-click)">
        <div className="space-y-1.5">
          {SCENE_KITS.map((k) => (
            <button
              key={k.id}
              onClick={() => loadSceneTemplate(k.id)}
              className="flex w-full items-start gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2 text-left transition hover:border-[#e87d0d]/60 hover:bg-[#e87d0d]/10"
            >
              <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#ffb36b]" />
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-100">{k.label}</div>
                <div className="text-[10px] text-slate-400">{k.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Landscape Biome">
        <div className="grid grid-cols-2 gap-1.5">
          {WORLDS.map((w) => {
            const desc: Record<string, string> = {
              meadow: "Rolling hills & wildflowers",
              forest: "Dense pines & misty woods",
              desert: "Sand dunes & pyramids",
              snow: "Alpine peaks & ice crystals",
              island: "Ocean water & palm shores",
              city: "Skyscrapers & neon glow",
              space: "Asteroid belt & ringed giant",
              village: "Cottages & country trees",
            };
            return (
              <button
                key={w.id}
                onClick={() => setWorld(w.id)}
                className={cn(
                  "rounded-md border px-2 py-2 text-left transition",
                  worldId === w.id
                    ? "border-[#e87d0d] bg-[#e87d0d]/15 text-white"
                    : "border-white/5 bg-white/[0.03] text-slate-300 hover:border-white/20",
                )}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold">
                  <span>{w.emoji}</span>
                  <span className="truncate">{w.name}</span>
                </div>
                <div className="mt-0.5 truncate text-[9px] text-slate-500">{desc[w.kind] ?? w.kind}</div>
              </button>
            );
          })}
        </div>
      </Section>

      <Section title="Time of Day & Atmosphere">
        <div className="grid grid-cols-5 gap-1">
          {TIMES.map((t) => (
            <button
              key={t.id}
              onClick={() => updateEnv({ timeOfDay: t.id })}
              className={cn(
                "rounded py-1.5 text-[10px] font-semibold transition",
                env.timeOfDay === t.id ? "bg-[#e87d0d] text-black" : "bg-white/5 text-slate-300 hover:bg-white/10",
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="space-y-2.5 pt-1">
          <Slider
            label="Atmosphere Fog"
            value={env.fogDensity}
            min={0}
            max={1}
            step={0.05}
            onChange={(v) => updateEnv({ fogDensity: v })}
            format={(v) => `${Math.round(v * 100)}%`}
          />
          <Slider
            label="Sun Direction"
            value={env.sunYaw}
            min={0}
            max={360}
            step={5}
            onChange={(v) => updateEnv({ sunYaw: v })}
            format={(v) => `${Math.round(v)}°`}
          />
        </div>
      </Section>

      <Section title="Build Stage & Snap">
        <Toggle
          label="Show 56m Build Grid (Edit mode)"
          checked={env.showGrid}
          onChange={(v) => updateEnv({ showGrid: v })}
        />
        <div className="space-y-1">
          <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-400">
            <Sun className="h-3 w-3 text-slate-500" />
            <span>Snap Props to Grid</span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {SNAPS.map((s) => (
              <button
                key={s}
                onClick={() => updateEnv({ snapGrid: s })}
                className={cn(
                  "rounded py-1 text-[10px] font-semibold transition tabular-nums",
                  env.snapGrid === s ? "bg-cyan-400 text-black" : "bg-white/5 text-slate-300 hover:bg-white/10",
                )}
              >
                {s === 0 ? "Free" : `${s}m`}
              </button>
            ))}
          </div>
        </div>
      </Section>
    </div>
  );
}

function AssetsTab() {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<AssetCat | "All">("All");
  const [limit, setLimit] = useState(PAGE);
  const assetId = useSandbox((s) => s.assetId);
  const tool = useSandbox((s) => s.tool);
  const ghostYaw = useSandbox((s) => s.ghostYaw);
  const setAssetId = useSandbox((s) => s.setAssetId);
  const setTool = useSandbox((s) => s.setTool);
  const rotateGhost = useSandbox((s) => s.rotateGhost);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return ASSETS.filter((a) => (cat === "All" || a.cat === cat) && (!term || a.name.toLowerCase().includes(term) || a.sub.toLowerCase().includes(term)));
  }, [q, cat]);

  const yawDeg = Math.round((((ghostYaw * 180) / Math.PI) % 360 + 360) % 360);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-2 p-3">
        <div className="flex items-center justify-between gap-1.5 rounded-md border border-white/10 bg-black/25 px-2 py-1.5">
          <span className="text-[10px] text-slate-400">
            Placement Angle: <b className="tabular-nums text-slate-200">{yawDeg}°</b>
          </span>
          <div className="flex gap-1">
            <button onClick={() => rotateGhost(-45)} className="rounded bg-white/10 p-1 text-slate-200 hover:bg-white/20" title="Rotate -45° ([)">
              <RotateCcw className="h-3 w-3" />
            </button>
            <button onClick={() => rotateGhost(45)} className="rounded bg-white/10 p-1 text-slate-200 hover:bg-white/20" title="Rotate +45° (])">
              <RotateCw className="h-3 w-3" />
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setLimit(PAGE);
            }}
            placeholder="Search houses, trees, cars, roads…"
            className="w-full rounded-md border border-white/10 bg-black/30 py-2 pl-8 pr-2 text-xs text-slate-100 outline-none placeholder:text-slate-600 focus:border-[#e87d0d]/60"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {(["All", ...ASSET_CATS] as const).map((c) => (
            <button
              key={c}
              onClick={() => {
                setCat(c);
                setLimit(PAGE);
              }}
              className={cn(
                "rounded-md border px-2 py-0.5 text-[10px] font-medium transition",
                cat === c ? "border-[#e87d0d] bg-[#e87d0d]/15 text-[#ffb36b]" : "border-white/10 text-slate-400 hover:border-white/25",
              )}
            >
              {c}
            </button>
          ))}
        </div>
        <p className="text-[10px] text-slate-500">
          {ASSETS.length} props · {list.length} shown · click one, then click ground to place
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3">
        <div className="grid grid-cols-2 gap-1.5">
          {list.slice(0, limit).map((a) => (
            <button
              key={a.id}
              onClick={() => setAssetId(a.id)}
              className={cn(
                "rounded-md border px-2 py-2 text-left transition",
                tool === "asset" && assetId === a.id ? "border-[#e87d0d] bg-[#e87d0d]/15" : "border-white/5 bg-white/[0.03] hover:border-white/20 hover:bg-white/[0.06]",
              )}
            >
              <div className="text-base leading-none">{a.emoji}</div>
              <div className="mt-1 truncate text-[11px] font-semibold text-slate-100">{a.name}</div>
              <div className="truncate text-[9px] text-slate-500">
                {a.cat} · {a.sub}
                {a.vehicle ? " · drivable" : ""}
                {a.mech ? " · moves" : ""}
              </div>
            </button>
          ))}
        </div>
        {list.length > limit && (
          <button onClick={() => setLimit((l) => l + PAGE)} className="mt-2 w-full rounded-md border border-white/10 py-2 text-xs text-slate-300 hover:bg-white/5">
            Show more ({list.length - limit} left)
          </button>
        )}
        {tool !== "asset" && (
          <button onClick={() => setTool("asset")} className="mt-2 w-full rounded-md bg-[#e87d0d] py-2 text-xs font-bold text-black hover:bg-[#ff9430]">
            Place “{ASSET_MAP[assetId]?.name ?? "prop"}”
          </button>
        )}
      </div>
    </div>
  );
}

function BlocksTab() {
  const blockColor = useSandbox((s) => s.blockColor);
  const setBlockColor = useSandbox((s) => s.setBlockColor);
  const fillFloor = useSandbox((s) => s.fillFloor);
  const clearBlocks = useSandbox((s) => s.clearBlocks);
  const undo = useSandbox((s) => s.undo);
  const count = useSandbox((s) => Object.keys(s.blocks).length);
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3">
      <Section title="Block palette">
        <div className="grid grid-cols-8 gap-1">
          {SANDBOX_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setBlockColor(c)}
              className={cn("h-7 rounded-md border-2 transition", blockColor === c ? "scale-105 border-white" : "border-transparent")}
              style={{ background: c }}
            />
          ))}
        </div>
      </Section>
      <Section title="How to build">
        <ul className="space-y-1 text-[11px] leading-relaxed text-slate-400">
          <li>
            <b className="text-slate-200">Left click</b> a face or the floor to place a block (cyan ghost shows where).
          </li>
          <li>
            <b className="text-slate-200">Right click</b> a block to remove it.
          </li>
          <li>Blocks are solid: walk on them and build walls, forts, or stages.</li>
        </ul>
      </Section>
      <Section title="Quick actions">
        <div className="grid grid-cols-2 gap-1.5">
          <button onClick={() => fillFloor(16, blockColor)} className="rounded-md bg-white/5 py-2 text-[11px] text-slate-200 hover:bg-white/10">
            Floor 16×16
          </button>
          <button onClick={() => fillFloor(32, "#4ade80")} className="rounded-md bg-white/5 py-2 text-[11px] text-slate-200 hover:bg-white/10">
            Grass 32×32
          </button>
          <button onClick={undo} className="rounded-md bg-white/5 py-2 text-[11px] text-slate-200 hover:bg-white/10">
            Undo
          </button>
          {confirmClear ? (
            <button
              onClick={() => {
                clearBlocks();
                setConfirmClear(false);
              }}
              onMouseLeave={() => setConfirmClear(false)}
              className="flex items-center justify-center gap-1 rounded-md bg-red-600 py-2 text-[11px] font-bold text-white hover:bg-red-500"
            >
              Confirm clear?
            </button>
          ) : (
            <button
              onClick={() => setConfirmClear(true)}
              className="flex items-center justify-center gap-1 rounded-md bg-red-500/15 py-2 text-[11px] text-red-300 hover:bg-red-500/25"
            >
              <Trash2 className="h-3 w-3" /> Clear all
            </button>
          )}
        </div>
        <div className="text-[11px] tabular-nums text-slate-500">{count.toLocaleString()} blocks placed</div>
      </Section>
    </div>
  );
}
