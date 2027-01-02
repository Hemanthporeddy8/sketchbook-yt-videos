import test from "node:test";
import assert from "node:assert/strict";
import { GLOBAL_PRESETS } from "./presets";
import { createClearedGlobalProject, createNewGlobalProject } from "./projectFactory";

test("createClearedGlobalProject strips highlights, arcs, news card, labels, captions and extra cues", () => {
  const sample = GLOBAL_PRESETS[0].project;
  const cleared = createClearedGlobalProject(sample, { lat: 12.5, lon: 77.5, distance: 21, tilt: 0.35 }, 1001);

  assert.equal(cleared.aspect, sample.aspect);
  assert.equal(cleared.cues.length, 1);
  assert.equal(cleared.cues[0].highlights.length, 0);
  assert.equal(cleared.cues[0].arcs.length, 0);
  assert.equal(cleared.cues[0].mapLabels.length, 0);
  assert.equal(cleared.cues[0].newsCard.enabled, false);
  assert.equal(cleared.cues[0].caption, "");
  assert.equal(cleared.cues[0].lat, 12.5);
  assert.equal(cleared.cues[0].lon, 77.5);
});

test("createNewGlobalProject creates a clean custom video with region defaults", () => {
  const proj = createNewGlobalProject({
    title: "  Ocean Trade Routes ",
    aspect: "16:9",
    duration: 24,
    regionId: "europe",
    idSeed: 42,
  });

  assert.equal(proj.title, "Ocean Trade Routes");
  assert.equal(proj.aspect, "16:9");
  assert.equal(proj.duration, 24);
  assert.equal(proj.cues.length, 1);
  assert.equal(proj.cues[0].lat, 50);
  assert.equal(proj.cues[0].lon, 14);
  assert.equal(proj.cues[0].highlights.length, 0);
  assert.equal(proj.cues[0].newsCard.enabled, false);
});

test("createNewGlobalProject focuses and highlights a selected country with optional headline", () => {
  const proj = createNewGlobalProject({
    title: "India Spotlight",
    aspect: "9:16",
    duration: 16,
    regionId: "world",
    focusCountry: { n: "India", c: "in", p: [78.96, 20.59], r: [] },
    highlightCountry: true,
    highlightStyle: "flag",
    headline: "New maritime corridor announced",
    caption: "Ships depart Chennai port at dawn.",
    idSeed: 99,
  });

  assert.equal(proj.cues[0].highlights.length, 1);
  assert.equal(proj.cues[0].highlights[0].iso, "IN");
  assert.equal(proj.cues[0].highlights[0].style, "flag");
  assert.equal(proj.cues[0].newsCard.enabled, true);
  assert.equal(proj.cues[0].newsCard.headline, "New maritime corridor announced");
  assert.equal(proj.cues[0].caption, "Ships depart Chennai port at dawn.");
  assert.equal(proj.cues[0].mapLabels[0].text, "INDIA");
});
