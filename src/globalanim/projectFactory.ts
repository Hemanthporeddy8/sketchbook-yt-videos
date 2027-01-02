import type { CountryData, CountryFillStyle, GlobalProject, GlobeCue } from "./types";

export interface RegionFocusOption {
  id: string;
  label: string;
  lat: number;
  lon: number;
  distance: number;
  tilt: number;
}

export const GLOBAL_REGION_PRESETS: RegionFocusOption[] = [
  { id: "world", label: "World Overview", lat: 20, lon: 15, distance: 26, tilt: 0.25 },
  { id: "india", label: "India & South Asia", lat: 21.5, lon: 79.0, distance: 22.5, tilt: 0.42 },
  { id: "usa", label: "North America", lat: 38.0, lon: -96.0, distance: 23.0, tilt: 0.4 },
  { id: "europe", label: "Europe", lat: 50.0, lon: 14.0, distance: 22.5, tilt: 0.45 },
  { id: "mideast", label: "Middle East", lat: 28.0, lon: 47.0, distance: 22.0, tilt: 0.42 },
  { id: "eastasia", label: "East Asia", lat: 35.0, lon: 114.0, distance: 23.0, tilt: 0.42 },
];

export interface NewGlobalVideoOptions {
  title: string;
  aspect: "9:16" | "16:9";
  duration: number;
  regionId: string;
  focusCountry?: CountryData | null;
  highlightCountry?: boolean;
  highlightStyle?: CountryFillStyle;
  headline?: string;
  caption?: string;
  idSeed?: number;
}

/**
 * Clears all country highlights, flight routes, news cards, labels, and extra cues
 * from an existing Global Animation project while keeping its format and camera view.
 */
export function createClearedGlobalProject(
  current: GlobalProject,
  camera?: { lat: number; lon: number; distance: number; tilt: number },
  idSeed = Date.now(),
): GlobalProject {
  const baseCue = current.cues[0];
  const lat = camera?.lat ?? baseCue?.lat ?? 20;
  const lon = camera?.lon ?? baseCue?.lon ?? 15;
  const distance = camera?.distance ?? baseCue?.distance ?? 24;
  const tilt = camera?.tilt ?? baseCue?.tilt ?? 0.3;

  const cleanCue: GlobeCue = {
    id: `cue-clean-${idSeed}`,
    t: 0,
    dur: Math.min(Math.max(4, current.duration || 12), 12),
    title: "1. Opening Scene",
    lat,
    lon,
    distance,
    tilt,
    highlights: [],
    arcs: [],
    newsCard: {
      enabled: false,
      tag: "",
      source: "",
      headline: "",
      speakerName: "Host",
      avatarEmoji: "🌍",
      customImageUrl: null,
      position: "top-left",
    },
    mapLabels: [],
    caption: "",
  };

  return {
    title: current.title || "Untitled Globe Video",
    aspect: current.aspect,
    duration: Math.max(8, current.duration || 12),
    cues: [cleanCue],
  };
}

/** Builds a brand-new blank Global Animation video project from user choices. */
export function createNewGlobalProject(opts: NewGlobalVideoOptions): GlobalProject {
  const seed = opts.idSeed ?? Date.now();
  const cleanTitle = opts.title.trim() || "New Globe Video";
  const duration = Math.max(6, Math.min(60, Math.round(opts.duration || 16)));
  const region = GLOBAL_REGION_PRESETS.find((r) => r.id === opts.regionId) ?? GLOBAL_REGION_PRESETS[0];

  const country = opts.focusCountry ?? null;
  const lat = country ? Number(country.p[1].toFixed(1)) : region.lat;
  const lon = country ? Number(country.p[0].toFixed(1)) : region.lon;
  const distance = country ? 22.4 : region.distance;
  const tilt = country ? 0.42 : region.tilt;

  const highlights =
    country && opts.highlightCountry !== false
      ? [
          {
            iso: country.c.toUpperCase(),
            name: country.n,
            style: opts.highlightStyle ?? ("flag" as CountryFillStyle),
          },
        ]
      : [];

  const headline = (opts.headline ?? "").trim();
  const caption = (opts.caption ?? "").trim();

  const openingCue: GlobeCue = {
    id: `cue-new-${seed}`,
    t: 0,
    dur: Math.min(duration, Math.max(4, Math.round(duration / 2))),
    title: country ? `1. ${country.n}` : `1. ${region.label}`,
    lat,
    lon,
    distance,
    tilt,
    highlights,
    arcs: [],
    newsCard: {
      enabled: headline.length > 0,
      tag: cleanTitle.toUpperCase().slice(0, 32),
      source: "WORLD DESK",
      headline,
      speakerName: "Host",
      avatarEmoji: "🌍",
      customImageUrl: null,
      position: "top-left",
    },
    mapLabels: country
      ? [{ id: `lbl-new-${seed}`, text: country.n.toUpperCase(), lat, lon, color: "#ffffff" }]
      : [],
    caption,
  };

  return {
    title: cleanTitle,
    aspect: opts.aspect,
    duration,
    cues: [openingCue],
  };
}
