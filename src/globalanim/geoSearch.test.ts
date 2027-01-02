import test from "node:test";
import assert from "node:assert/strict";
import {
  filterCountries,
  filterStates,
  resolveHighlightFlagIso,
  summarizeCountriesWithStates,
  toggleStateHighlightOnCue,
} from "./geoSearch";
import type { CountryData, GlobeCue, StateData } from "./types";

const SAMPLE_COUNTRIES: CountryData[] = [
  { n: "India", c: "IN", p: [79, 22], r: [] },
  { n: "United States of America", c: "US", p: [-98, 39], r: [] },
  { n: "Invalid Region", c: "-99", p: [0, 0], r: [] },
];

const SAMPLE_STATES: StateData[] = [
  { id: "IN-MH", n: "Maharashtra", cn: "India", ci: "IN", t: "State", p: [75.7, 19.7], r: [] },
  { id: "IN-KA", n: "Karnataka", cn: "India", ci: "IN", t: "State", p: [75.7, 15.3], r: [] },
  { id: "US-TX", n: "Texas", cn: "United States of America", ci: "US", t: "State", p: [-99.9, 31.9], r: [] },
  { id: "US-CA", n: "California", cn: "United States of America", ci: "US", t: "State", p: [-119.4, 36.7], r: [] },
];

const BASE_CUE: GlobeCue = {
  id: "c1",
  t: 0,
  dur: 10,
  title: "Scene 1",
  lat: 20,
  lon: 0,
  distance: 23,
  tilt: 0.4,
  highlights: [],
  arcs: [],
  newsCard: {
    enabled: false,
    tag: "",
    source: "",
    headline: "",
    speakerName: "",
    avatarEmoji: "🌐",
    position: "top-left",
  },
  mapLabels: [],
  caption: "",
};

test("filterCountries excludes -99 and matches name or ISO code", () => {
  assert.equal(filterCountries(SAMPLE_COUNTRIES, "").length, 2);
  assert.equal(filterCountries(SAMPLE_COUNTRIES, "ind")[0].c, "IN");
  assert.equal(filterCountries(SAMPLE_COUNTRIES, "us")[0].c, "US");
});

test("summarizeCountriesWithStates groups counts per country alphabetically", () => {
  const summary = summarizeCountriesWithStates(SAMPLE_STATES);
  assert.deepEqual(summary, [
    { iso: "IN", name: "India", count: 2 },
    { iso: "US", name: "United States of America", count: 2 },
  ]);
});

test("filterStates filters by country ISO and search query", () => {
  assert.equal(filterStates(SAMPLE_STATES, "", "IN").length, 2);
  const tx = filterStates(SAMPLE_STATES, "texas", "");
  assert.equal(tx.length, 1);
  assert.equal(tx[0].id, "US-TX");

  const byCode = filterStates(SAMPLE_STATES, "in-ka", "");
  assert.equal(byCode.length, 1);
  assert.equal(byCode[0].n, "Karnataka");
});

test("toggleStateHighlightOnCue adds state, zooms in closer, and resolves parent flag ISO", () => {
  const added = toggleStateHighlightOnCue(BASE_CUE, SAMPLE_STATES[0], "red");
  assert.equal(added.highlights.length, 1);
  assert.equal(added.highlights[0].iso, "IN-MH");
  assert.equal(added.highlights[0].kind, "state");
  assert.equal(added.highlights[0].countryIso, "IN");
  assert.equal(added.distance, 15.8);
  assert.equal(added.lat, 19.7);
  assert.equal(resolveHighlightFlagIso(added.highlights[0]), "IN");

  const removed = toggleStateHighlightOnCue(added, SAMPLE_STATES[0], "red");
  assert.equal(removed.highlights.length, 0);
});
