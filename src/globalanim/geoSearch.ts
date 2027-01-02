import type { CountryData, CountryFillStyle, CountryHighlight, GlobeCue, StateData } from "./types";

const TOP_COUNTRY_CODES = ["US", "CU", "PL", "UA", "RU", "IN", "BD", "CN", "IR", "GB", "FR", "IL", "PK"];
const TOP_STATE_IDS = [
  "US-CA",
  "US-TX",
  "US-NY",
  "US-FL",
  "IN-MH",
  "IN-DL",
  "IN-KA",
  "IN-TN",
  "GB-ENG",
  "DE-BY",
  "CA-ON",
  "AU-NSW",
];

export interface CountryStateSummary {
  iso: string;
  name: string;
  count: number;
}

export function filterCountries(countries: CountryData[], query: string, limit = 40): CountryData[] {
  const q = query.trim().toLowerCase();
  const valid = countries.filter((c) => c.c && c.c !== "-99");
  if (!q) {
    return valid
      .slice()
      .sort((a, b) => {
        const ai = TOP_COUNTRY_CODES.indexOf(a.c.toUpperCase());
        const bi = TOP_COUNTRY_CODES.indexOf(b.c.toUpperCase());
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        return a.n.localeCompare(b.n);
      })
      .slice(0, Math.min(limit, 32));
  }
  return valid
    .filter((c) => c.n.toLowerCase().includes(q) || c.c.toLowerCase().includes(q))
    .slice(0, limit);
}

export function summarizeCountriesWithStates(states: StateData[]): CountryStateSummary[] {
  const map = new Map<string, CountryStateSummary>();
  for (const s of states) {
    const iso = s.ci.toUpperCase();
    const existing = map.get(iso);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(iso, { iso, name: s.cn, count: 1 });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name));
}

export function filterStates(
  states: StateData[],
  query: string,
  countryIsoFilter: string,
  limit = 100,
): StateData[] {
  const isoFilter = countryIsoFilter.trim().toUpperCase();
  const q = query.trim().toLowerCase();
  const scoped = isoFilter ? states.filter((s) => s.ci.toUpperCase() === isoFilter) : states;

  if (!q) {
    if (isoFilter) {
      // Show every state of the selected country (even Russia's 83 or China's 32)
      return scoped;
    }
    return scoped
      .slice()
      .sort((a, b) => {
        const ai = TOP_STATE_IDS.indexOf(a.id.toUpperCase());
        const bi = TOP_STATE_IDS.indexOf(b.id.toUpperCase());
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        return a.n.localeCompare(b.n);
      })
      .slice(0, Math.min(limit, 48));
  }

  const matches = scoped.filter(
    (s) =>
      s.n.toLowerCase().includes(q) ||
      s.id.toLowerCase().includes(q) ||
      s.cn.toLowerCase().includes(q) ||
      s.t.toLowerCase().includes(q),
  );
  return isoFilter ? matches : matches.slice(0, limit);
}

export function toggleCountryHighlightOnCue(
  cue: GlobeCue,
  country: CountryData,
  style: CountryFillStyle,
): GlobeCue {
  const iso = country.c.toUpperCase();
  const exists = cue.highlights.some((h) => h.iso.toUpperCase() === iso);
  const nextHighlights: CountryHighlight[] = exists
    ? cue.highlights.filter((h) => h.iso.toUpperCase() !== iso)
    : [...cue.highlights, { iso, name: country.n, style, kind: "country", countryIso: iso }];

  if (exists) return { ...cue, highlights: nextHighlights };
  return {
    ...cue,
    lat: Number(country.p[1].toFixed(1)),
    lon: Number(country.p[0].toFixed(1)),
    highlights: nextHighlights,
  };
}

export function toggleStateHighlightOnCue(
  cue: GlobeCue,
  state: StateData,
  style: CountryFillStyle,
): GlobeCue {
  const id = state.id.toUpperCase();
  const countryIso = state.ci.toUpperCase();
  const exists = cue.highlights.some((h) => h.iso.toUpperCase() === id);
  const nextHighlights: CountryHighlight[] = exists
    ? cue.highlights.filter((h) => h.iso.toUpperCase() !== id)
    : [
        ...cue.highlights,
        {
          iso: id,
          name: `${state.n}, ${countryIso}`,
          style,
          kind: "state",
          countryIso,
        },
      ];

  if (exists) return { ...cue, highlights: nextHighlights };
  return {
    ...cue,
    lat: Number(state.p[1].toFixed(1)),
    lon: Number(state.p[0].toFixed(1)),
    distance: Math.min(cue.distance, 15.8),
    highlights: nextHighlights,
  };
}

export function resolveHighlightFlagIso(hl: CountryHighlight): string {
  if (hl.countryIso) return hl.countryIso.toUpperCase();
  const upper = hl.iso.toUpperCase();
  if (upper.includes("-")) return upper.split("-")[0];
  return upper;
}
