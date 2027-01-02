import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Camera,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  Download,
  Eraser,
  FilePlus2,
  Film,
  Flag,
  Globe2,
  ImagePlus,
  Layers,
  MapPin,
  Newspaper,
  Pause,
  Plane,
  Play,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";
import { GlobalEarthRenderer } from "./earthRenderer";
import {
  filterCountries,
  filterStates,
  summarizeCountriesWithStates,
  toggleCountryHighlightOnCue,
  toggleStateHighlightOnCue,
} from "./geoSearch";
import { GLOBAL_PRESETS } from "./presets";
import {
  createClearedGlobalProject,
  createNewGlobalProject,
  GLOBAL_REGION_PRESETS,
} from "./projectFactory";
import type {
  CountryData,
  CountryFillStyle,
  FlightArc,
  GlobalProject,
  GlobeCue,
  MapMarkerLabel,
  StateData,
  VehicleKind,
} from "./types";

function cloneProject(p: GlobalProject): GlobalProject {
  return JSON.parse(JSON.stringify(p)) as GlobalProject;
}

const CITY_ANCHORS: { label: string; lat: number; lon: number }[] = [
  { label: "Miami, USA", lat: 25.76, lon: -80.19 },
  { label: "Havana, Cuba", lat: 23.11, lon: -82.36 },
  { label: "Washington DC", lat: 38.9, lon: -77.03 },
  { label: "Warsaw, Poland", lat: 52.22, lon: 21.01 },
  { label: "Kyiv, Ukraine", lat: 50.45, lon: 30.52 },
  { label: "Moscow, Russia", lat: 55.75, lon: 37.61 },
  { label: "New Delhi, India", lat: 28.61, lon: 77.2 },
  { label: "Chennai, India", lat: 13.08, lon: 80.27 },
  { label: "Dhaka, Bangladesh", lat: 23.81, lon: 90.41 },
  { label: "Tehran, Iran", lat: 35.68, lon: 51.38 },
  { label: "Strait of Hormuz", lat: 26.56, lon: 56.25 },
  { label: "Beijing, China", lat: 39.9, lon: 116.4 },
  { label: "London, UK", lat: 51.5, lon: -0.12 },
  { label: "Tokyo, Japan", lat: 35.67, lon: 139.65 },
];

export const GlobalAnimStudio: React.FC = () => {
  const [project, setProject] = useState<GlobalProject>(() =>
    cloneProject(GLOBAL_PRESETS[0].project),
  );
  const [selectedCueIdx, setSelectedCueIdx] = useState(0);
  const [inspectorTab, setInspectorTab] = useState<"map" | "routes" | "card" | "camera">("map");
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [timelineOpen, setTimelineOpen] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [exportedVideoUrl, setExportedVideoUrl] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("Loading Natural Earth 3D globe...");
  const [countries, setCountries] = useState<CountryData[]>([]);
  const [states, setStates] = useState<StateData[]>([]);
  const [geoBrowseMode, setGeoBrowseMode] = useState<"countries" | "states">("countries");
  const [countrySearch, setCountrySearch] = useState("");
  const [stateCountryFilter, setStateCountryFilter] = useState("");
  const [stateSearch, setStateSearch] = useState("");
  const [showStateBorders, setShowStateBorders] = useState(true);
  const [fillStyle, setFillStyle] = useState<CountryFillStyle>("flag");

  // New arc form state
  const [arcFromIdx, setArcFromIdx] = useState(0);
  const [arcToIdx, setArcToIdx] = useState(1);
  const [arcVehicle, setArcVehicle] = useState<VehicleKind>("jet");

  // New map label input
  const [newLabelText, setNewLabelText] = useState("");

  // Create New Video modal state
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("My World Story");
  const [newAspect, setNewAspect] = useState<"9:16" | "16:9">("9:16");
  const [newDuration, setNewDuration] = useState(16);
  const [newRegionId, setNewRegionId] = useState("world");
  const [newCountryIso, setNewCountryIso] = useState("");
  const [newHighlightCountry, setNewHighlightCountry] = useState(true);
  const [newHeadline, setNewHeadline] = useState("");
  const [newCaption, setNewCaption] = useState("");

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rendererRef = useRef<GlobalEarthRenderer | null>(null);
  const lanesRef = useRef<HTMLDivElement | null>(null);
  const dragCueRef = useRef<{
    kind: "move" | "resize";
    cueId: string;
    startClientX: number;
    origT: number;
    origDur: number;
  } | null>(null);
  const projectRef = useRef(project);
  projectRef.current = project;
  const selectedCueIdxRef = useRef(selectedCueIdx);
  selectedCueIdxRef.current = selectedCueIdx;
  const timeRef = useRef(time);
  timeRef.current = time;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const exportingRef = useRef(isExporting);
  exportingRef.current = isExporting;
  const onExportDoneRef = useRef<(() => void) | null>(null);

  const activeCue: GlobeCue = project.cues[selectedCueIdx] ?? project.cues[0];

  // Initialize Three.js Global Earth Engine + World GeoJSON
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new GlobalEarthRenderer(canvas);
    rendererRef.current = engine;
    engine.setAspect(projectRef.current.aspect);
    engine.setOnCameraChange((cam) => {
      // Automatically sync dragged/zoomed Earth angle onto the active Camera Swoop cue on the timeline!
      const idx = selectedCueIdxRef.current;
      setProject((prev) => ({
        ...prev,
        cues: prev.cues.map((c, i) =>
          i === idx
            ? { ...c, lat: cam.lat, lon: cam.lon, distance: cam.distance, tilt: cam.tilt }
            : c,
        ),
      }));
      setStatusMsg(`Updated cue camera (${cam.lat}°, ${cam.lon}° · zoom ${cam.distance}) on timeline`);
    });

    let alive = true;
    Promise.all([engine.loadCountries(), engine.loadStates().catch(() => [] as StateData[])])
      .then(([countryList, stateList]) => {
        if (!alive) return;
        setCountries(countryList);
        setStates(stateList);
        setStatusMsg(
          stateList.length > 0
            ? `${countryList.length} countries & ${stateList.length.toLocaleString()} states loaded · Drag Earth to orbit, Wheel to zoom`
            : `${countryList.length} countries loaded · Drag Earth to orbit, Wheel to zoom`,
        );
      })
      .catch((err) => {
        if (!alive) return;
        setStatusMsg(`Map geometry error: ${String(err)}`);
      });

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      if (!alive) return;
      const dt = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;

      if (playingRef.current) {
        const nextT = timeRef.current + dt;
        const dur = Math.max(2, projectRef.current.duration);
        if (nextT >= dur) {
          if (exportingRef.current && onExportDoneRef.current) {
            timeRef.current = dur;
            setTime(dur);
            playingRef.current = false;
            setPlaying(false);
            const finish = onExportDoneRef.current;
            onExportDoneRef.current = null;
            finish();
          } else {
            timeRef.current = 0;
            setTime(0);
          }
        } else {
          timeRef.current = nextT;
          setTime(nextT);
        }
      }

      engine.setAspect(projectRef.current.aspect);
      if (playingRef.current) {
        engine.renderFrame(projectRef.current.cues, timeRef.current, true);
        engine.consumeDirty();
      } else if (engine.consumeDirty()) {
        engine.renderFrame(projectRef.current.cues, timeRef.current, false);
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      engine.dispose();
      rendererRef.current = null;
    };
  }, []);

  useEffect(() => {
    rendererRef.current?.markDirty();
  }, [project, time, playing, selectedCueIdx]);

  useEffect(() => {
    rendererRef.current?.setShowStateBorders(showStateBorders);
  }, [showStateBorders]);

  // Re-sync selected cue when scrubbing / timeline changes
  const selectCue = useCallback(
    (idx: number) => {
      const c = project.cues[idx];
      if (!c) return;
      setSelectedCueIdx(idx);
      setPlaying(false);
      timeRef.current = c.t;
      setTime(c.t);
      rendererRef.current?.releaseManualCamera();
    },
    [project.cues],
  );

  const updateActiveCue = useCallback(
    (updater: (cue: GlobeCue) => GlobeCue) => {
      setProject((prev) => {
        const cues = prev.cues.map((c, idx) => (idx === selectedCueIdx ? updater(c) : c));
        return { ...prev, cues };
      });
    },
    [selectedCueIdx],
  );

  const filteredCountries = useMemo(
    () => filterCountries(countries, countrySearch),
    [countries, countrySearch],
  );

  const countryStateSummary = useMemo(
    () => summarizeCountriesWithStates(states),
    [states],
  );

  const filteredStates = useMemo(
    () => filterStates(states, stateSearch, stateCountryFilter),
    [states, stateSearch, stateCountryFilter],
  );

  const handleToggleHighlight = (country: CountryData) => {
    updateActiveCue((cue) => toggleCountryHighlightOnCue(cue, country, fillStyle));
    rendererRef.current?.releaseManualCamera();
  };

  const handleToggleStateHighlight = (st: StateData) => {
    updateActiveCue((cue) => toggleStateHighlightOnCue(cue, st, fillStyle));
    rendererRef.current?.releaseManualCamera();
  };

  const handleBrowseCountryStates = (iso: string) => {
    setStateCountryFilter(iso.toUpperCase());
    setStateSearch("");
    setGeoBrowseMode("states");
  };

  const handleChangeHighlightStyle = (iso: string, style: CountryFillStyle) => {
    updateActiveCue((cue) => ({
      ...cue,
      highlights: cue.highlights.map((h) => (h.iso === iso ? { ...h, style } : h)),
    }));
  };

  const handleAddArc = () => {
    const from = CITY_ANCHORS[arcFromIdx] ?? CITY_ANCHORS[0];
    const to = CITY_ANCHORS[arcToIdx] ?? CITY_ANCHORS[1];
    const newArc: FlightArc = {
      id: `arc-${Date.now()}`,
      fromLat: from.lat,
      fromLon: from.lon,
      toLat: to.lat,
      toLon: to.lon,
      fromLabel: from.label.split(",")[0].toUpperCase(),
      toLabel: to.label.split(",")[0].toUpperCase(),
      vehicle: arcVehicle,
      color: arcVehicle === "ship" ? "#34d399" : arcVehicle === "missile" ? "#f97316" : "#38bdf8",
      contrail: arcVehicle !== "ship",
    };
    updateActiveCue((cue) => ({ ...cue, arcs: [...cue.arcs, newArc] }));
  };

  const handleAddMapLabel = () => {
    const txt = newLabelText.trim();
    if (!txt) return;
    const cam = rendererRef.current?.getCurrentCamera() ?? { lat: activeCue.lat, lon: activeCue.lon };
    const item: MapMarkerLabel = {
      id: `lbl-${Date.now()}`,
      text: txt,
      lat: cam.lat,
      lon: cam.lon,
      color: "#facc15",
    };
    updateActiveCue((cue) => ({ ...cue, mapLabels: [...cue.mapLabels, item] }));
    setNewLabelText("");
  };

  const handleAddCue = () => {
    const cam = rendererRef.current?.getCurrentCamera() ?? {
      lat: activeCue.lat,
      lon: activeCue.lon,
      distance: activeCue.distance,
      tilt: activeCue.tilt,
    };
    const lastEnd = project.cues.reduce((mx, c) => Math.max(mx, c.t + c.dur), 0);
    const nextCue: GlobeCue = {
      id: `cue-${Date.now()}`,
      t: lastEnd,
      dur: 5,
      title: `${project.cues.length + 1}. Camera Swoop`,
      lat: cam.lat,
      lon: cam.lon,
      distance: cam.distance,
      tilt: cam.tilt,
      highlights: [...activeCue.highlights],
      arcs: [...activeCue.arcs],
      newsCard: { ...activeCue.newsCard, enabled: false },
      mapLabels: [...activeCue.mapLabels],
      caption: "",
    };
    setProject((prev) => ({
      ...prev,
      duration: Math.max(prev.duration, lastEnd + 5),
      cues: [...prev.cues, nextCue],
    }));
    setSelectedCueIdx(project.cues.length);
  };

  const handleUploadCardPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    updateActiveCue((cue) => ({
      ...cue,
      newsCard: { ...cue.newsCard, enabled: true, customImageUrl: url },
    }));
  };

  const handleSnapshot = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = `global-animation-frame-${Date.now()}.png`;
    a.click();
    setStatusMsg("Saved HD snapshot PNG.");
  };

  const handleExportVideo = async () => {
    const engine = rendererRef.current;
    if (!engine || exportingRef.current) return;
    if (exportedVideoUrl) {
      URL.revokeObjectURL(exportedVideoUrl);
      setExportedVideoUrl(null);
    }
    setIsExporting(true);
    exportingRef.current = true;
    setPlaying(false);
    engine.releaseManualCamera();
    timeRef.current = 0;
    setTime(0);

    const ok = engine.startRecording();
    if (!ok) {
      setIsExporting(false);
      exportingRef.current = false;
      setStatusMsg("Unable to start MediaRecorder in this browser.");
      return;
    }

    onExportDoneRef.current = async () => {
      const blob = await engine.stopRecording();
      setIsExporting(false);
      exportingRef.current = false;
      if (blob && blob.size > 0) {
        const url = URL.createObjectURL(blob);
        setExportedVideoUrl(url);
        const a = document.createElement("a");
        a.href = url;
        a.download = `global-news-3d-${Date.now()}.webm`;
        a.click();
        setStatusMsg(
          `Video created cleanly (${(blob.size / 1024 / 1024).toFixed(2)} MB WebM) — ready to watch & download!`,
        );
      } else {
        setStatusMsg("Export finished cleanly (empty stream buffer).");
      }
    };

    playingRef.current = true;
    setPlaying(true);
    setStatusMsg("Recording smooth 3D Global Animation video (0.0s → end)...");
  };

  useEffect(() => {
    if (!newModalOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNewModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [newModalOpen]);

  const sortedCountryOptions = useMemo(
    () =>
      countries
        .filter((c) => c.c && c.c !== "-99")
        .slice()
        .sort((a, b) => a.n.localeCompare(b.n)),
    [countries],
  );

  const handleClearStage = () => {
    if (exportedVideoUrl) {
      URL.revokeObjectURL(exportedVideoUrl);
      setExportedVideoUrl(null);
    }
    const cam = rendererRef.current?.getCurrentCamera();
    const cleared = createClearedGlobalProject(project, cam);
    setPlaying(false);
    playingRef.current = false;
    timeRef.current = 0;
    setTime(0);
    setSelectedCueIdx(0);
    setProject(cleared);
    rendererRef.current?.releaseManualCamera();
    setStatusMsg("Cleared globe stage — ready for your own countries, routes & cues.");
  };

  const handleOpenNewVideoModal = () => {
    setNewTitle("");
    setNewAspect(project.aspect);
    setNewDuration(16);
    setNewRegionId("world");
    setNewCountryIso("");
    setNewHighlightCountry(true);
    setNewHeadline("");
    setNewCaption("");
    setNewModalOpen(true);
  };

  const handleCreateNewVideo = (e: React.FormEvent) => {
    e.preventDefault();
    if (exportedVideoUrl) {
      URL.revokeObjectURL(exportedVideoUrl);
      setExportedVideoUrl(null);
    }
    const focusCountry = newCountryIso
      ? sortedCountryOptions.find((c) => c.c.toUpperCase() === newCountryIso.toUpperCase()) ?? null
      : null;
    const nextProj = createNewGlobalProject({
      title: newTitle.trim() || "My World Story",
      aspect: newAspect,
      duration: newDuration,
      regionId: newRegionId,
      focusCountry,
      highlightCountry: newHighlightCountry,
      highlightStyle: fillStyle,
      headline: newHeadline,
      caption: newCaption,
    });
    setPlaying(false);
    playingRef.current = false;
    timeRef.current = 0;
    setTime(0);
    setSelectedCueIdx(0);
    setInspectorTab("map");
    setProject(nextProj);
    rendererRef.current?.releaseManualCamera();
    setNewModalOpen(false);
    setStatusMsg(`Created new video "${nextProj.title}" (${nextProj.aspect} · ${nextProj.duration}s)`);
  };

  return (
    <div className="flex flex-1 min-h-0 flex-col bg-[#060913] text-slate-100 select-none overflow-hidden">
      {/* Top Studio Strip */}
      <div className="flex h-11 shrink-0 items-center justify-between border-b border-white/10 bg-[#0b101d] px-3 gap-2">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 rounded-md bg-sky-500/15 border border-sky-400/30 px-2.5 py-1 text-xs font-bold text-sky-300 shrink-0">
            <Globe2 className="w-3.5 h-3.5" />
            <span>Global Animation 3D</span>
          </div>

          <button
            type="button"
            onClick={handleClearStage}
            title="Clear all country highlights, flight routes, labels, and extra cues"
            className="inline-flex items-center gap-1.5 rounded-md border border-rose-400/35 bg-rose-500/15 px-2.5 py-1 text-[11px] font-bold text-rose-200 hover:bg-rose-500/25 whitespace-nowrap cursor-pointer shrink-0"
          >
            <Eraser className="w-3.5 h-3.5" />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={handleOpenNewVideoModal}
            title="Start a brand-new blank Global Animation video"
            className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30 whitespace-nowrap cursor-pointer shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>Create New Video</span>
          </button>

          <span className="h-4 w-px bg-white/10 shrink-0" />

          {GLOBAL_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                setProject(cloneProject(preset.project));
                setSelectedCueIdx(0);
                setPlaying(false);
                timeRef.current = 0;
                setTime(0);
                rendererRef.current?.releaseManualCamera();
                setStatusMsg(`Loaded "${preset.label}"`);
              }}
              className="rounded-md border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-sky-500/20 hover:border-sky-400/40 whitespace-nowrap cursor-pointer shrink-0"
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() =>
              setProject((p) => ({ ...p, aspect: p.aspect === "9:16" ? "16:9" : "9:16" }))
            }
            className="rounded-md border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
          >
            {project.aspect === "9:16" ? "9:16 Shorts" : "16:9 YouTube"}
          </button>

          <button
            type="button"
            onClick={handleSnapshot}
            className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.05] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
            title="Download current frame as PNG"
          >
            <Camera className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">PNG</span>
          </button>

          <button
            type="button"
            disabled={isExporting}
            onClick={handleExportVideo}
            className="inline-flex items-center gap-1.5 rounded-md bg-sky-400 px-3 py-1 text-[11px] font-bold text-slate-950 hover:bg-sky-300 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExporting ? "Recording..." : "Export Video"}</span>
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="flex flex-1 min-h-0 flex-col lg:flex-row">
        {/* Left/Center: Live 3D Globe Preview + Cue Timeline */}
        <div className="flex flex-1 min-h-0 flex-col bg-[#040711]">
          <div className="relative flex flex-1 min-h-0 items-center justify-center p-3 overflow-hidden">
            <canvas
              ref={canvasRef}
              width={720}
              height={1280}
              className="max-h-full max-w-full rounded-xl border border-white/10 shadow-[0_0_50px_rgba(14,165,233,0.16)] cursor-grab active:cursor-grabbing"
              style={{
                aspectRatio: project.aspect === "9:16" ? "9 / 16" : "16 / 9",
              }}
            />

            <button
              type="button"
              onClick={() => setShowStateBorders((v) => !v)}
              aria-pressed={showStateBorders}
              title="Toggle internal state & province boundary lines on the 3D Earth"
              className={`absolute top-4 right-4 z-20 inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold backdrop-blur-sm cursor-pointer transition ${
                showStateBorders
                  ? "border-emerald-400/45 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30"
                  : "border-white/15 bg-black/65 text-slate-300 hover:bg-white/10"
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>State Borders: {showStateBorders ? "On" : "Off"}</span>
            </button>

            <div className="pointer-events-none absolute bottom-5 left-5 rounded-full bg-black/65 border border-white/10 px-3 py-1 text-[11px] text-slate-300 backdrop-blur-sm">
              {statusMsg}
            </div>

            {exportedVideoUrl && (
              <div className="absolute right-4 bottom-4 z-30 w-56 rounded-xl border border-sky-400/40 bg-[#0b101d]/95 p-2 shadow-2xl backdrop-blur-md">
                <div className="mb-1 flex items-center justify-between text-[10px] font-bold text-sky-300">
                  <span>Exported Video Preview</span>
                  <button
                    type="button"
                    onClick={() => {
                      URL.revokeObjectURL(exportedVideoUrl);
                      setExportedVideoUrl(null);
                    }}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
                <video
                  src={exportedVideoUrl}
                  controls
                  autoPlay
                  loop
                  playsInline
                  className="max-h-40 w-full rounded-lg bg-black"
                />
              </div>
            )}
          </div>

          {/* Multi-Track Interactive Timeline Dock (Swoops, Flags, Jets, News) */}
          <div className="shrink-0 border-t border-white/10 bg-[#0b101d] px-3 py-2 space-y-2">
            {/* Transport + Selected Cue Inline Editor */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    rendererRef.current?.releaseManualCamera();
                    setPlaying((v) => !v);
                  }}
                  className="flex h-7 items-center gap-1 rounded-md bg-sky-400 px-2.5 text-[11px] font-bold text-slate-950 hover:bg-sky-300 cursor-pointer"
                  title={playing ? "Pause" : "Play 3D Globe Animation"}
                >
                  {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{playing ? "Pause" : "Play Timeline"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setPlaying(false);
                    timeRef.current = 0;
                    setTime(0);
                    setSelectedCueIdx(0);
                    rendererRef.current?.releaseManualCamera();
                  }}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-white/10 bg-white/[0.04] text-slate-300 hover:bg-white/10 cursor-pointer"
                  title="Rewind to 0:00"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <span className="font-mono text-xs text-sky-300 font-bold w-24 shrink-0">
                  {time.toFixed(1)}s / {project.duration.toFixed(1)}s
                </span>

                <select
                  value={project.duration}
                  onChange={(e) => {
                    const dur = Math.max(4, Number(e.target.value));
                    setProject((p) => ({ ...p, duration: dur }));
                  }}
                  className="h-7 rounded-md border border-white/10 bg-black/40 px-1.5 text-[10px] text-slate-200 cursor-pointer"
                  title="Timeline total duration"
                >
                  <option value={12}>12s</option>
                  <option value={16}>16s</option>
                  <option value={24}>24s</option>
                  <option value={30}>30s</option>
                  <option value={45}>45s</option>
                </select>

                <button
                  type="button"
                  onClick={handleAddCue}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-sky-400/40 bg-sky-500/15 px-2.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
                >
                  <Plus className="w-3 h-3" /> Add Swoop Cue
                </button>

                <button
                  type="button"
                  onClick={() => setTimelineOpen((v) => !v)}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 text-[10px] text-slate-300 hover:text-white cursor-pointer"
                >
                  {timelineOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
                  {timelineOpen ? "Hide Tracks" : "Show Tracks"}
                </button>
              </div>

              {/* Selected Cue Timing Controls */}
              {activeCue && (
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-sky-400/35 bg-sky-500/10 px-2 py-0.5 text-[10px]">
                  <span className="font-bold text-sky-300">CUE:</span>
                  <input
                    type="text"
                    value={activeCue.title}
                    onChange={(e) =>
                      updateActiveCue((c) => ({ ...c, title: e.target.value }))
                    }
                    className="w-36 rounded bg-black/50 border border-white/15 px-1.5 py-0.5 text-[10px] text-white"
                  />
                  <label className="flex items-center gap-1 text-slate-300">
                    Start
                    <input
                      type="number"
                      step={0.5}
                      min={0}
                      max={project.duration}
                      value={activeCue.t}
                      onChange={(e) =>
                        updateActiveCue((c) => ({
                          ...c,
                          t: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      className="w-12 rounded bg-black/50 border border-white/15 px-1 py-0.5 font-mono text-white"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-slate-300">
                    Dur
                    <input
                      type="number"
                      step={0.5}
                      min={0.5}
                      max={45}
                      value={activeCue.dur}
                      onChange={(e) => {
                        const durVal = Math.max(0.5, Number(e.target.value) || 1);
                        setProject((prev) => {
                          const cues = prev.cues.map((c, i) =>
                            i === selectedCueIdx ? { ...c, dur: durVal } : c,
                          );
                          const mx = cues.reduce((m, c) => Math.max(m, c.t + c.dur), prev.duration);
                          return { ...prev, duration: Math.ceil(mx), cues };
                        });
                      }}
                      className="w-12 rounded bg-black/50 border border-white/15 px-1 py-0.5 font-mono text-white"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      const nextEnd = project.cues.reduce((mx, c) => Math.max(mx, c.t + c.dur), 0);
                      const copyCue: GlobeCue = {
                        ...JSON.parse(JSON.stringify(activeCue)),
                        id: `cue-${Date.now()}`,
                        t: nextEnd,
                        title: `${activeCue.title} (Copy)`,
                      };
                      setProject((p) => ({
                        ...p,
                        duration: Math.max(p.duration, Math.ceil(nextEnd + copyCue.dur)),
                        cues: [...p.cues, copyCue],
                      }));
                      setSelectedCueIdx(project.cues.length);
                    }}
                    className="rounded p-1 text-sky-300 hover:bg-white/10 cursor-pointer"
                    title="Duplicate selected cue"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  {project.cues.length > 1 && (
                    <button
                      type="button"
                      onClick={() => {
                        setProject((prev) => ({
                          ...prev,
                          cues: prev.cues.filter((_, i) => i !== selectedCueIdx),
                        }));
                        setSelectedCueIdx(Math.max(0, selectedCueIdx - 1));
                      }}
                      className="rounded p-1 text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                      title="Delete cue"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}
            </div>

            {timelineOpen && (
              <div className="flex pt-0.5">
                {/* Left Track Names */}
                <div className="w-20 shrink-0 space-y-1 pr-2 text-[10px]">
                  <div className="h-4 text-[9px] font-mono uppercase text-slate-500">Tracks</div>
                  <div className="flex h-6 items-center gap-1 rounded bg-sky-500/15 border border-sky-400/25 px-1.5 font-bold text-sky-200">
                    <Film className="w-3 h-3 text-sky-400 shrink-0" /> Swoop
                  </div>
                  <div className="flex h-5 items-center gap-1 rounded bg-emerald-500/10 border border-emerald-400/20 px-1.5 font-semibold text-emerald-200">
                    <Flag className="w-2.5 h-2.5 text-emerald-400 shrink-0" /> Flags
                  </div>
                  <div className="flex h-5 items-center gap-1 rounded bg-amber-500/10 border border-amber-400/20 px-1.5 font-semibold text-amber-200">
                    <Plane className="w-2.5 h-2.5 text-amber-400 shrink-0" /> Jets
                  </div>
                  <div className="flex h-5 items-center gap-1 rounded bg-rose-500/10 border border-rose-400/20 px-1.5 font-semibold text-rose-200">
                    <Newspaper className="w-2.5 h-2.5 text-rose-400 shrink-0" /> News
                  </div>
                </div>

                {/* Synchronized Scrubber & Track Bars */}
                <div
                  ref={lanesRef}
                  onPointerDown={(e) => {
                    const el = lanesRef.current;
                    if (!el) return;
                    const rect = el.getBoundingClientRect();
                    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
                    const tVal = Math.round(frac * project.duration * 10) / 10;
                    setPlaying(false);
                    timeRef.current = tVal;
                    setTime(tVal);
                    const cIdx = project.cues.findIndex((c) => tVal >= c.t && tVal < c.t + c.dur);
                    if (cIdx >= 0) setSelectedCueIdx(cIdx);
                    rendererRef.current?.releaseManualCamera();
                  }}
                  className="relative flex-1 cursor-pointer select-none space-y-1 overflow-hidden"
                >
                  {/* Time Ruler */}
                  <div className="relative h-4 border-b border-white/10">
                    {Array.from({ length: Math.floor(project.duration / 2) + 1 }).map((_, k) => {
                      const sec = k * 2;
                      return (
                        <span
                          key={sec}
                          className="absolute top-0 -translate-x-1/2 text-[9px] font-mono text-slate-500"
                          style={{ left: `${(sec / Math.max(1, project.duration)) * 100}%` }}
                        >
                          {sec}s
                        </span>
                      );
                    })}
                  </div>

                  {/* Helper to drag/resize cue blocks cleanly */}
                  {(() => {
                    const beginCueDrag = (
                      e: React.PointerEvent,
                      cue: GlobeCue,
                      idx: number,
                      kind: "move" | "resize",
                    ) => {
                      e.stopPropagation();
                      selectCue(idx);
                      dragCueRef.current = {
                        kind,
                        cueId: cue.id,
                        startClientX: e.clientX,
                        origT: cue.t,
                        origDur: cue.dur,
                      };
                      const onMove = (ev: PointerEvent) => {
                        const d = dragCueRef.current;
                        const el = lanesRef.current;
                        if (!d || !el) return;
                        const rect = el.getBoundingClientRect();
                        const dt = ((ev.clientX - d.startClientX) / Math.max(1, rect.width)) * projectRef.current.duration;
                        if (d.kind === "move") {
                          const nt = Math.max(0, Math.round((d.origT + dt) * 10) / 10);
                          setProject((prev) => ({
                            ...prev,
                            cues: prev.cues.map((c) => (c.id === d.cueId ? { ...c, t: nt } : c)),
                          }));
                          timeRef.current = nt;
                          setTime(nt);
                        } else {
                          const nd = Math.max(0.5, Math.round((d.origDur + dt) * 10) / 10);
                          setProject((prev) => {
                            const cues = prev.cues.map((c) => (c.id === d.cueId ? { ...c, dur: nd } : c));
                            const mx = cues.reduce((m, c) => Math.max(m, c.t + c.dur), prev.duration);
                            return { ...prev, duration: Math.ceil(mx), cues };
                          });
                        }
                      };
                      const onUp = () => {
                        dragCueRef.current = null;
                        window.removeEventListener("pointermove", onMove);
                        window.removeEventListener("pointerup", onUp);
                      };
                      window.addEventListener("pointermove", onMove);
                      window.addEventListener("pointerup", onUp);
                    };

                    const renderRow = (
                      rowHeightCls: string,
                      getLabel: (c: GlobeCue) => string,
                      onPickTab: "map" | "routes" | "card" | "camera",
                      activeCls: string,
                      idleCls: string,
                      draggable: boolean,
                    ) => (
                      <div className={`relative ${rowHeightCls} rounded bg-black/45 border border-white/5`}>
                        {project.cues.map((cue, idx) => {
                          const left = (cue.t / Math.max(1, project.duration)) * 100;
                          const width = Math.max(4, (cue.dur / Math.max(1, project.duration)) * 100);
                          const isSel = idx === selectedCueIdx;
                          const lbl = getLabel(cue);
                          if (!lbl) return null;
                          return (
                            <div
                              key={`${onPickTab}-${cue.id}`}
                              onPointerDown={(e) => {
                                setInspectorTab(onPickTab);
                                if (draggable) beginCueDrag(e, cue, idx, "move");
                                else {
                                  e.stopPropagation();
                                  selectCue(idx);
                                }
                              }}
                              className={`group absolute top-0.5 bottom-0.5 flex items-center justify-between rounded px-1.5 text-[10px] font-bold overflow-hidden ${
                                draggable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
                              } ${isSel ? activeCls : idleCls}`}
                              style={{ left: `${left}%`, width: `${width}%` }}
                              title={`${lbl} (${cue.t.toFixed(1)}s–${(cue.t + cue.dur).toFixed(1)}s)`}
                            >
                              <span className="truncate pointer-events-none">{lbl}</span>
                              {draggable && (
                                <div
                                  onPointerDown={(e) => beginCueDrag(e, cue, idx, "resize")}
                                  className="h-full w-2 shrink-0 cursor-ew-resize bg-black/25 opacity-60 group-hover:opacity-100 rounded-r"
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );

                    return (
                      <>
                        {renderRow(
                          "h-6",
                          (c) => `${c.title} (${c.lat.toFixed(0)}°,${c.lon.toFixed(0)}°)`,
                          "camera",
                          "bg-sky-400 text-slate-950 ring-2 ring-white",
                          "bg-sky-600/80 text-white hover:bg-sky-500",
                          true,
                        )}
                        {renderRow(
                          "h-5",
                          (c) => c.highlights.map((h) => h.iso).join(", "),
                          "map",
                          "bg-emerald-400 text-slate-950",
                          "bg-emerald-700/75 text-emerald-100 hover:bg-emerald-600/80",
                          false,
                        )}
                        {renderRow(
                          "h-5",
                          (c) => c.arcs.map((a) => `${a.fromLabel}→${a.toLabel}`).join(", "),
                          "routes",
                          "bg-amber-400 text-slate-950",
                          "bg-amber-600/75 text-amber-50 hover:bg-amber-500/80",
                          false,
                        )}
                        {renderRow(
                          "h-5",
                          (c) => (c.newsCard.enabled ? c.newsCard.tag || "NEWS" : c.caption),
                          "card",
                          "bg-rose-400 text-slate-950",
                          "bg-rose-700/75 text-rose-100 hover:bg-rose-600/80",
                          false,
                        )}
                      </>
                    );
                  })()}

                  {/* Playhead Vertical Line */}
                  <div
                    className="pointer-events-none absolute top-0 bottom-0 z-20 w-0.5 bg-amber-400 shadow-[0_0_8px_#f59e0b]"
                    style={{ left: `${Math.min(100, (time / Math.max(1, project.duration)) * 100)}%` }}
                  >
                    <div className="absolute -left-1.5 top-0 h-2.5 w-3.5 rounded-b bg-amber-400" />
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Inspector Panel */}
        <aside className="w-full lg:w-[340px] shrink-0 border-t lg:border-t-0 lg:border-l border-white/10 bg-[#0d1322] flex flex-col min-h-0">
          {/* Tabs */}
          <div className="grid grid-cols-4 border-b border-white/10 bg-[#090e1a] p-1 gap-1 shrink-0">
            {[
              { id: "map" as const, label: "Flags", icon: Flag },
              { id: "routes" as const, label: "Jets", icon: Plane },
              { id: "card" as const, label: "News", icon: Newspaper },
              { id: "camera" as const, label: "Swoop", icon: MapPin },
            ].map((item) => {
              const Icon = item.icon;
              const active = inspectorTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setInspectorTab(item.id)}
                  className={`flex flex-col items-center justify-center gap-0.5 rounded-md py-1.5 text-[10px] font-bold transition-colors cursor-pointer ${
                    active ? "bg-sky-400 text-slate-950" : "text-slate-300 hover:bg-white/[0.06]"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Active Cue Header */}
          <div className="flex items-center justify-between border-b border-white/10 px-3 py-2 text-xs bg-white/[0.02] shrink-0">
            <span className="font-bold text-sky-300 truncate">{activeCue.title}</span>
            <span className="font-mono text-[10px] text-slate-400">
              {activeCue.t.toFixed(1)}s–{(activeCue.t + activeCue.dur).toFixed(1)}s
            </span>
          </div>

          {/* Tab Contents */}
          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {inspectorTab === "map" && (
              <>
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-300">
                    Highlighted Nations &amp; States ({activeCue.highlights.length})
                  </div>
                  {activeCue.highlights.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-white/15 p-2.5 text-[11px] text-slate-400">
                      Click countries or states below to paint National Flags or Alliance Colors onto the 3D Earth!
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      {activeCue.highlights.map((hl) => (
                        <div
                          key={hl.iso}
                          className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5"
                        >
                          <span className="text-xs font-semibold truncate">
                            {hl.name} ({hl.iso})
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <select
                              value={hl.style}
                              onChange={(e) =>
                                handleChangeHighlightStyle(
                                  hl.iso,
                                  e.target.value as CountryFillStyle,
                                )
                              }
                              className="rounded bg-[#161e31] border border-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-slate-100 cursor-pointer"
                            >
                              <option value="flag">Flag Fill</option>
                              <option value="blue">NATO Blue</option>
                              <option value="red">Alert Red</option>
                              <option value="emerald">Emerald</option>
                              <option value="amber">Amber</option>
                              <option value="purple">Purple</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveCue((c) => ({
                                  ...c,
                                  highlights: c.highlights.filter((x) => x.iso !== hl.iso),
                                }))
                              }
                              className="text-slate-400 hover:text-rose-400 p-0.5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1 rounded-md border border-white/10 bg-black/40 p-0.5">
                      <button
                        type="button"
                        onClick={() => setGeoBrowseMode("countries")}
                        className={`rounded px-2 py-0.5 text-[10px] font-bold cursor-pointer transition-colors ${
                          geoBrowseMode === "countries"
                            ? "bg-sky-400 text-slate-950"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        Countries ({countries.filter((c) => c.c && c.c !== "-99").length || 245})
                      </button>
                      <button
                        type="button"
                        onClick={() => setGeoBrowseMode("states")}
                        className={`rounded px-2 py-0.5 text-[10px] font-bold cursor-pointer transition-colors ${
                          geoBrowseMode === "states"
                            ? "bg-emerald-400 text-slate-950"
                            : "text-slate-300 hover:text-white"
                        }`}
                      >
                        States ({states.length ? states.length.toLocaleString() : "..."})
                      </button>
                    </div>
                    <select
                      aria-label="Highlight fill style"
                      value={fillStyle}
                      onChange={(e) => setFillStyle(e.target.value as CountryFillStyle)}
                      className="rounded bg-[#161e31] border border-white/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300 cursor-pointer"
                    >
                      <option value="flag">National Flag</option>
                      <option value="red">Alert Red</option>
                      <option value="blue">Allied Blue</option>
                      <option value="emerald">Emerald</option>
                      <option value="amber">Amber</option>
                      <option value="purple">Purple</option>
                    </select>
                  </div>

                  {geoBrowseMode === "countries" ? (
                    <>
                      <input
                        type="text"
                        value={countrySearch}
                        onChange={(e) => setCountrySearch(e.target.value)}
                        placeholder="Type country (India, USA, Cuba, Ukraine...)"
                        className="w-full rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                      />
                      <div className="grid grid-cols-2 gap-1.5">
                        {filteredCountries.map((c) => {
                          const active = activeCue.highlights.some(
                            (h) => h.iso.toUpperCase() === c.c.toUpperCase(),
                          );
                          return (
                            <div
                              key={`${c.c}-${c.n}`}
                              className={`flex items-stretch rounded-md border overflow-hidden transition-colors ${
                                active
                                  ? "border-sky-400 bg-sky-500/25 text-white"
                                  : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.07]"
                              }`}
                            >
                              <button
                                type="button"
                                onClick={() => handleToggleHighlight(c)}
                                className={`flex-1 min-w-0 px-2 py-1 text-left text-[11px] truncate cursor-pointer ${
                                  active ? "font-bold text-white" : "font-medium text-slate-200"
                                }`}
                                title={`Highlight ${c.n} (${c.c})`}
                              >
                                {c.n}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleBrowseCountryStates(c.c)}
                                title={`Browse states in ${c.n}`}
                                aria-label={`Browse states in ${c.n}`}
                                className="shrink-0 border-l border-white/10 px-1 text-slate-400 hover:bg-emerald-500/25 hover:text-emerald-200 cursor-pointer flex items-center"
                              >
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <select
                        aria-label="Filter states by country"
                        value={stateCountryFilter}
                        onChange={(e) => setStateCountryFilter(e.target.value)}
                        className="w-full rounded-lg border border-white/15 bg-[#161e31] px-2.5 py-1.5 text-xs text-white cursor-pointer"
                      >
                        <option value="">
                          All Countries ({states.length.toLocaleString()} states &amp; provinces)
                        </option>
                        {countryStateSummary.map((cs) => (
                          <option key={cs.iso} value={cs.iso}>
                            {cs.name} ({cs.count})
                          </option>
                        ))}
                      </select>

                      <input
                        type="text"
                        value={stateSearch}
                        onChange={(e) => setStateSearch(e.target.value)}
                        placeholder="Type state or code (Texas, Maharashtra, Bavaria, ON...)"
                        className="w-full rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                      />

                      <div className="flex items-center justify-between text-[10px] text-slate-400">
                        <span>
                          Showing {filteredStates.length}
                          {stateCountryFilter
                            ? ` in ${stateCountryFilter}`
                            : ` of ${states.length.toLocaleString()}`}
                        </span>
                        {(stateCountryFilter || stateSearch) && (
                          <button
                            type="button"
                            onClick={() => {
                              setStateCountryFilter("");
                              setStateSearch("");
                            }}
                            className="text-sky-300 hover:text-sky-200 cursor-pointer"
                          >
                            Reset filter
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-1.5">
                        {filteredStates.map((st) => {
                          const active = activeCue.highlights.some(
                            (h) => h.iso.toUpperCase() === st.id.toUpperCase(),
                          );
                          return (
                            <button
                              key={st.id}
                              type="button"
                              onClick={() => handleToggleStateHighlight(st)}
                              className={`rounded-md border px-2 py-1 text-left cursor-pointer transition-colors ${
                                active
                                  ? "border-emerald-400 bg-emerald-500/25 text-white"
                                  : "border-white/10 bg-white/[0.03] text-slate-300 hover:bg-white/[0.08]"
                              }`}
                              title={`${st.n} (${st.id}) · ${st.t} in ${st.cn}`}
                            >
                              <div className="text-[11px] font-semibold truncate">{st.n}</div>
                              <div className="text-[9px] text-slate-400 truncate">
                                {st.id} · {st.t}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </div>
              </>
            )}

            {inspectorTab === "routes" && (
              <>
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-slate-300">
                    Launch Animated 3D Route / Aircraft
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={arcFromIdx}
                      onChange={(e) => setArcFromIdx(Number(e.target.value))}
                      className="rounded-lg bg-[#161e31] border border-white/15 px-2 py-1.5 text-[11px] text-white"
                    >
                      {CITY_ANCHORS.map((c, idx) => (
                        <option key={c.label} value={idx}>
                          From: {c.label}
                        </option>
                      ))}
                    </select>
                    <select
                      value={arcToIdx}
                      onChange={(e) => setArcToIdx(Number(e.target.value))}
                      className="rounded-lg bg-[#161e31] border border-white/15 px-2 py-1.5 text-[11px] text-white"
                    >
                      {CITY_ANCHORS.map((c, idx) => (
                        <option key={c.label} value={idx}>
                          To: {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(["jet", "stealth", "ship", "missile"] as VehicleKind[]).map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setArcVehicle(v)}
                        className={`rounded-md py-1 text-[10px] font-bold capitalize border cursor-pointer ${
                          arcVehicle === v
                            ? "border-sky-400 bg-sky-400/20 text-sky-200"
                            : "border-white/10 bg-white/[0.03] text-slate-300"
                        }`}
                      >
                        {v}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleAddArc}
                    className="w-full rounded-lg bg-sky-400 py-1.5 text-xs font-bold text-slate-950 hover:bg-sky-300 cursor-pointer"
                  >
                    + Add 3D Flight / Maritime Arc
                  </button>
                </div>

                <div className="space-y-1.5 border-t border-white/10 pt-3">
                  <div className="text-[11px] font-bold text-slate-300">
                    Active Routes on This Cue ({activeCue.arcs.length})
                  </div>
                  {activeCue.arcs.map((a) => (
                    <div
                      key={a.id}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-xs"
                    >
                      <span>
                        ✈️ {a.fromLabel} → {a.toLabel}{" "}
                        <span className="text-[10px] text-sky-300 uppercase">({a.vehicle})</span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateActiveCue((c) => ({
                            ...c,
                            arcs: c.arcs.filter((x) => x.id !== a.id),
                          }))
                        }
                        className="text-slate-400 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}

            {inspectorTab === "card" && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">
                    Dark Broadcast News PiP Card
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      updateActiveCue((c) => ({
                        ...c,
                        newsCard: { ...c.newsCard, enabled: !c.newsCard.enabled },
                      }))
                    }
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold cursor-pointer ${
                      activeCue.newsCard.enabled
                        ? "bg-emerald-500 text-slate-950"
                        : "bg-white/10 text-slate-300"
                    }`}
                  >
                    {activeCue.newsCard.enabled ? "ON" : "OFF"}
                  </button>
                </div>

                <div className="space-y-2">
                  <input
                    type="text"
                    value={activeCue.newsCard.tag}
                    onChange={(e) =>
                      updateActiveCue((c) => ({
                        ...c,
                        newsCard: { ...c.newsCard, tag: e.target.value },
                      }))
                    }
                    placeholder="Tag (e.g. CUBA'S FOREIGN MINISTER)"
                    className="w-full rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs text-white"
                  />
                  <input
                    type="text"
                    value={activeCue.newsCard.source}
                    onChange={(e) =>
                      updateActiveCue((c) => ({
                        ...c,
                        newsCard: { ...c.newsCard, source: e.target.value },
                      }))
                    }
                    placeholder="Source badge (e.g. WORLD DESK)"
                    className="w-full rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs text-white"
                  />
                  <textarea
                    rows={2}
                    value={activeCue.newsCard.headline}
                    onChange={(e) =>
                      updateActiveCue((c) => ({
                        ...c,
                        newsCard: { ...c.newsCard, headline: e.target.value },
                      }))
                    }
                    placeholder="Breaking news headline..."
                    className="w-full rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs text-white"
                  />
                  <div className="flex items-center gap-2">
                    <label className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-dashed border-sky-400/50 bg-sky-500/10 py-1.5 text-[11px] font-semibold text-sky-300 cursor-pointer hover:bg-sky-500/20">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>Upload Portrait Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleUploadCardPhoto}
                        className="hidden"
                      />
                    </label>
                    <select
                      value={activeCue.newsCard.position}
                      onChange={(e) =>
                        updateActiveCue((c) => ({
                          ...c,
                          newsCard: {
                            ...c.newsCard,
                            position: e.target.value as GlobeCue["newsCard"]["position"],
                          },
                        }))
                      }
                      className="rounded-lg bg-[#161e31] border border-white/15 px-2 py-1.5 text-[11px] text-white"
                    >
                      <option value="top-left">Top Left</option>
                      <option value="top-right">Top Right</option>
                      <option value="bottom-left">Bottom Left</option>
                      <option value="bottom-right">Bottom Right</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="text-[11px] font-bold text-slate-300">
                    Voiceover / Lower Caption Text
                  </div>
                  <textarea
                    rows={2}
                    value={activeCue.caption}
                    onChange={(e) =>
                      updateActiveCue((c) => ({ ...c, caption: e.target.value }))
                    }
                    placeholder="Lower broadcast caption..."
                    className="w-full rounded-lg border border-white/15 bg-black/30 px-2.5 py-1.5 text-xs text-white"
                  />
                </div>
              </>
            )}

            {inspectorTab === "camera" && (
              <>
                <div className="space-y-2">
                  <div className="text-[11px] font-bold text-slate-300">
                    Globe Camera Target for "{activeCue.title}"
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const cam = rendererRef.current?.getCurrentCamera();
                      if (!cam) return;
                      updateActiveCue((c) => ({
                        ...c,
                        lat: cam.lat,
                        lon: cam.lon,
                        distance: cam.distance,
                        tilt: cam.tilt,
                      }));
                      rendererRef.current?.releaseManualCamera();
                      setStatusMsg(`Saved camera view (${cam.lat}°, ${cam.lon}°) to cue!`);
                    }}
                    className="w-full rounded-lg bg-amber-400 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-300 cursor-pointer"
                  >
                    Lock Current Dragged Earth Angle to This Cue
                  </button>

                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <label className="text-[10px] text-slate-400">
                      Latitude ({activeCue.lat.toFixed(1)}°)
                      <input
                        type="range"
                        min={-75}
                        max={75}
                        step={0.5}
                        value={activeCue.lat}
                        onChange={(e) => {
                          rendererRef.current?.releaseManualCamera();
                          updateActiveCue((c) => ({ ...c, lat: Number(e.target.value) }));
                        }}
                        className="w-full accent-sky-400"
                      />
                    </label>
                    <label className="text-[10px] text-slate-400">
                      Longitude ({activeCue.lon.toFixed(1)}°)
                      <input
                        type="range"
                        min={-180}
                        max={180}
                        step={0.5}
                        value={activeCue.lon}
                        onChange={(e) => {
                          rendererRef.current?.releaseManualCamera();
                          updateActiveCue((c) => ({ ...c, lon: Number(e.target.value) }));
                        }}
                        className="w-full accent-sky-400"
                      />
                    </label>
                    <label className="text-[10px] text-slate-400">
                      Zoom Altitude ({activeCue.distance.toFixed(1)})
                      <input
                        type="range"
                        min={12.4}
                        max={30}
                        step={0.2}
                        value={activeCue.distance}
                        onChange={(e) => {
                          rendererRef.current?.releaseManualCamera();
                          updateActiveCue((c) => ({ ...c, distance: Number(e.target.value) }));
                        }}
                        className="w-full accent-sky-400"
                      />
                    </label>
                    <label className="text-[10px] text-slate-400">
                      Horizon Tilt ({activeCue.tilt.toFixed(2)})
                      <input
                        type="range"
                        min={-0.3}
                        max={0.45}
                        step={0.02}
                        value={activeCue.tilt}
                        onChange={(e) => {
                          rendererRef.current?.releaseManualCamera();
                          updateActiveCue((c) => ({ ...c, tilt: Number(e.target.value) }));
                        }}
                        className="w-full accent-sky-400"
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2 border-t border-white/10 pt-3">
                  <div className="text-[11px] font-bold text-slate-300">
                    3D Map Text Callouts (e.g. HOURS EARLIER)
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={newLabelText}
                      onChange={(e) => setNewLabelText(e.target.value)}
                      placeholder="HOURS EARLIER / WARSAW..."
                      className="flex-1 rounded-lg border border-white/15 bg-black/30 px-2.5 py-1 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={handleAddMapLabel}
                      className="rounded-lg bg-sky-400 px-2.5 py-1 text-xs font-bold text-slate-950 cursor-pointer"
                    >
                      Pin
                    </button>
                  </div>
                  <div className="space-y-1">
                    {activeCue.mapLabels.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between rounded border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px]"
                      >
                        <span style={{ color: m.color }} className="font-bold">
                          {m.text}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateActiveCue((c) => ({
                              ...c,
                              mapLabels: c.mapLabels.filter((x) => x.id !== m.id),
                            }))
                          }
                          className="text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </aside>
      </div>

      {newModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-global-video-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNewModalOpen(false);
          }}
        >
          <form
            onSubmit={handleCreateNewVideo}
            className="w-full max-w-md rounded-xl border border-white/15 bg-[#0e1424] p-5 text-slate-100 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <FilePlus2 className="h-4 w-4 text-emerald-400" />
                <h2 id="new-global-video-title" className="text-sm font-bold text-white">
                  Create New Global Video
                </h2>
              </div>
              <button
                type="button"
                aria-label="Close Create New Video dialog"
                onClick={() => setNewModalOpen(false)}
                className="rounded-md p-1 text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label htmlFor="gv-title" className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Video Title
                </label>
                <input
                  id="gv-title"
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="My World Story"
                  autoFocus
                  className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="mb-1 block text-[11px] font-semibold text-slate-300">Format</span>
                  <div className="grid grid-cols-2 gap-1 rounded-lg border border-white/10 bg-black/35 p-1">
                    {(["9:16", "16:9"] as const).map((fmt) => (
                      <button
                        key={fmt}
                        type="button"
                        onClick={() => setNewAspect(fmt)}
                        className={`rounded-md py-1.5 text-[11px] font-bold cursor-pointer transition ${
                          newAspect === fmt
                            ? "bg-sky-400 text-slate-950"
                            : "text-slate-300 hover:bg-white/10"
                        }`}
                      >
                        {fmt === "9:16" ? "9:16 Shorts" : "16:9 Wide"}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="gv-duration" className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Duration
                  </label>
                  <select
                    id="gv-duration"
                    value={newDuration}
                    onChange={(e) => setNewDuration(Number(e.target.value))}
                    className="w-full rounded-lg border border-white/15 bg-[#161e31] px-2.5 py-2 text-xs text-white cursor-pointer"
                  >
                    <option value={12}>12 seconds</option>
                    <option value={16}>16 seconds</option>
                    <option value={24}>24 seconds</option>
                    <option value={30}>30 seconds</option>
                    <option value={45}>45 seconds</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="gv-region" className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Starting Region
                  </label>
                  <select
                    id="gv-region"
                    value={newRegionId}
                    onChange={(e) => {
                      setNewRegionId(e.target.value);
                      setNewCountryIso("");
                    }}
                    className="w-full rounded-lg border border-white/15 bg-[#161e31] px-2.5 py-2 text-xs text-white cursor-pointer"
                  >
                    {GLOBAL_REGION_PRESETS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="gv-country" className="mb-1 block text-[11px] font-semibold text-slate-300">
                    Focus Country (Optional)
                  </label>
                  <select
                    id="gv-country"
                    value={newCountryIso}
                    onChange={(e) => setNewCountryIso(e.target.value)}
                    className="w-full rounded-lg border border-white/15 bg-[#161e31] px-2.5 py-2 text-xs text-white cursor-pointer"
                  >
                    <option value="">None (Clean Globe)</option>
                    {sortedCountryOptions.map((c) => (
                      <option key={`${c.c}-${c.n}`} value={c.c}>
                        {c.n}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {newCountryIso && (
                <label className="flex items-center gap-2 text-xs text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newHighlightCountry}
                    onChange={(e) => setNewHighlightCountry(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-400"
                  />
                  <span>Paint national flag on focus country</span>
                </label>
              )}

              <div>
                <label htmlFor="gv-headline" className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Opening Headline (Optional)
                </label>
                <input
                  id="gv-headline"
                  type="text"
                  value={newHeadline}
                  onChange={(e) => setNewHeadline(e.target.value)}
                  placeholder="Leave empty for clean globe, or add breaking headline..."
                  className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="gv-caption" className="mb-1 block text-[11px] font-semibold text-slate-300">
                  Opening Caption (Optional)
                </label>
                <input
                  id="gv-caption"
                  type="text"
                  value={newCaption}
                  onChange={(e) => setNewCaption(e.target.value)}
                  placeholder="Optional lower narration subtitle..."
                  className="w-full rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/10 pt-3">
              <button
                type="button"
                onClick={() => setNewModalOpen(false)}
                className="rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-400 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-300 cursor-pointer"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>Start New Video</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
