import * as THREE from "three";
import { buildSculptedActor, createToonGradientMap, type RenderStyleKind, type SculptedActorHandle } from "./sculptedRig";
import type { PerformanceFrame } from "./livePerformance";

/* -------------------------------------------------------------------------- */
/* Procedural 3D Props, Animals & Co-Star Cast Builders for Live Mocap Studio */
/* Supports both PBR Studio and Toon/Ink shading, with live idle animations.  */
/* -------------------------------------------------------------------------- */

export type ActionPreset =
  | "live"
  | "explain"
  | "talk"
  | "point"
  | "wave"
  | "namaste"
  | "salute"
  | "think"
  | "clap"
  | "thumbsup"
  | "laugh"
  | "shock"
  | "angry"
  | "sad"
  | "walk"
  | "run"
  | "dance"
  | "bhangra"
  | "march"
  | "jump"
  | "kick"
  | "punch"
  | "hero"
  | "sit";

export type StageSetId = "studio" | "palace" | "coconut" | "farm" | "temple" | "park" | "street" | "podcast";

export type PropKind =
  | "tree"
  | "coconut"
  | "carpet"
  | "basket"
  | "cutlery"
  | "hut"
  | "pot"
  | "sofa"
  | "desk"
  | "lamp"
  | "crate"
  | "brazier"
  | "phone"
  | "rock";

export type CastKind = "friend" | "warrior" | "dog" | "cat" | "horse" | "bird";

export interface StagePropItem {
  id: string;
  kind: PropKind;
  slot: "left" | "center" | "right";
}

export interface StageCastItem {
  id: string;
  kind: CastKind;
  slot: "left" | "right";
}

export interface AnimatedStageExtra {
  root: THREE.Group;
  update: (t: number, perf: PerformanceFrame, ex: number, dt: number) => void;
  dispose: () => void;
}

function makeSlotX(slot: "left" | "center" | "right", indexInSlot: number, spread = 0.65): number {
  const dir = slot === "left" ? -1 : slot === "right" ? 1 : 0;
  if (dir === 0) return (indexInSlot % 2 === 0 ? 1 : -1) * Math.floor((indexInSlot + 1) / 2) * 0.7;
  return dir * (1.22 + indexInSlot * spread);
}

function makeMatFactory(isToon: boolean, track: <T extends { dispose: () => void }>(r: T) => T) {
  const grad = isToon ? track(createToonGradientMap()) : null;
  const outlineMat = track(new THREE.MeshBasicMaterial({ color: "#0b0c12", side: THREE.BackSide }));

  const mat = (color: string, roughness = 0.65, metalness = 0.05) =>
    isToon && grad
      ? track(new THREE.MeshToonMaterial({ color, gradientMap: grad }))
      : track(new THREE.MeshStandardMaterial({ color, roughness, metalness }));

  const outline = (m: THREE.Mesh, thickness = 0.04) => {
    if (!isToon) return;
    const o = new THREE.Mesh(m.geometry, outlineMat);
    o.scale.setScalar(1 + thickness);
    m.add(o);
  };

  return { mat, outline };
}

/* -------------------------------------------------------------------------- */
/* Procedural Background Props                                                */
/* -------------------------------------------------------------------------- */

export function buildStageProp(
  item: StagePropItem,
  indexInSlot: number,
  isToon: boolean,
): AnimatedStageExtra {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };
  const { mat, outline } = makeMatFactory(isToon, track);
  const root = new THREE.Group();

  const x = makeSlotX(item.slot, indexInSlot, 0.72);
  const z = item.slot === "center" ? -1.45 - indexInSlot * 0.35 : -0.95 - (indexInSlot % 2) * 0.45;
  root.position.set(x, 0, z);

  let flameMesh: THREE.Mesh | null = null;
  let foliageGroup: THREE.Group | null = null;

  if (item.kind === "tree") {
    const trunkMat = mat("#5c3a21", 0.88, 0.02);
    const leafDark = mat("#245c36", 0.78, 0.02);
    const leafLight = mat("#3a8a4c", 0.72, 0.02);
    const trunkGeo = track(new THREE.CylinderGeometry(0.11, 0.19, 1.55, 10));
    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 0.775;
    trunk.castShadow = true;
    outline(trunk, 0.045);
    root.add(trunk);

    foliageGroup = new THREE.Group();
    foliageGroup.position.set(0, 1.85, 0);
    const crownSpecs: Array<[number, number, number, number, boolean]> = [
      [0, 0.15, 0, 0.62, false],
      [-0.36, -0.05, 0.18, 0.44, true],
      [0.36, -0.02, -0.14, 0.46, true],
      [0.05, 0.52, -0.05, 0.42, true],
    ];
    const sphGeo = track(new THREE.IcosahedronGeometry(1, 1));
    for (const [cx, cy, cz, r, bright] of crownSpecs) {
      const m = new THREE.Mesh(sphGeo, bright ? leafLight : leafDark);
      m.position.set(cx, cy, cz);
      m.scale.setScalar(r);
      m.castShadow = true;
      outline(m, 0.045);
      foliageGroup.add(m);
    }
    root.add(foliageGroup);
  } else if (item.kind === "sofa") {
    const fabric = mat("#3b4d71", 0.85, 0.02);
    const cushion = mat("#526b99", 0.82, 0.02);
    const legMat = mat("#2e1d12", 0.6, 0.1);
    const baseGeo = track(new THREE.BoxGeometry(1.45, 0.36, 0.68));
    const backGeo = track(new THREE.BoxGeometry(1.45, 0.56, 0.2));
    const armGeo = track(new THREE.BoxGeometry(0.18, 0.44, 0.68));
    const legGeo = track(new THREE.CylinderGeometry(0.035, 0.025, 0.14, 8));

    const base = new THREE.Mesh(baseGeo, fabric);
    base.position.y = 0.32;
    base.castShadow = true;
    outline(base, 0.03);
    root.add(base);

    const back = new THREE.Mesh(backGeo, cushion);
    back.position.set(0, 0.68, -0.24);
    back.castShadow = true;
    outline(back, 0.03);
    root.add(back);

    for (const side of [-0.66, 0.66]) {
      const arm = new THREE.Mesh(armGeo, fabric);
      arm.position.set(side, 0.5, 0);
      outline(arm, 0.035);
      root.add(arm);
    }
    for (const [lx, lz] of [[-0.6, -0.25], [0.6, -0.25], [-0.6, 0.25], [0.6, 0.25]]) {
      const l = new THREE.Mesh(legGeo, legMat);
      l.position.set(lx, 0.07, lz);
      root.add(l);
    }
    root.rotation.y = item.slot === "left" ? 0.35 : item.slot === "right" ? -0.35 : 0;
  } else if (item.kind === "desk") {
    const wood = mat("#6b4226", 0.65, 0.05);
    const metal = mat("#232836", 0.35, 0.8);
    const screenMat = track(new THREE.MeshBasicMaterial({ color: "#38bdf8" }));
    const topGeo = track(new THREE.BoxGeometry(1.25, 0.07, 0.64));
    const legGeo = track(new THREE.CylinderGeometry(0.03, 0.03, 0.82, 8));
    const lapBaseGeo = track(new THREE.BoxGeometry(0.38, 0.02, 0.26));
    const lapScreenGeo = track(new THREE.BoxGeometry(0.36, 0.24, 0.018));

    const top = new THREE.Mesh(topGeo, wood);
    top.position.y = 0.84;
    top.castShadow = true;
    outline(top, 0.03);
    root.add(top);

    for (const [lx, lz] of [[-0.54, -0.25], [0.54, -0.25], [-0.54, 0.25], [0.54, 0.25]]) {
      const l = new THREE.Mesh(legGeo, metal);
      l.position.set(lx, 0.41, lz);
      root.add(l);
    }
    const lapBase = new THREE.Mesh(lapBaseGeo, metal);
    lapBase.position.set(0, 0.89, 0.02);
    root.add(lapBase);

    const lapScreen = new THREE.Mesh(lapScreenGeo, screenMat);
    lapScreen.position.set(0, 1.0, -0.1);
    lapScreen.rotation.x = -0.22;
    root.add(lapScreen);
  } else if (item.kind === "lamp") {
    const metal = mat("#1f2433", 0.38, 0.82);
    const bulbMat = track(new THREE.MeshBasicMaterial({ color: "#fde68a" }));
    const poleGeo = track(new THREE.CylinderGeometry(0.035, 0.055, 2.75, 10));
    const capGeo = track(new THREE.ConeGeometry(0.22, 0.18, 12));
    const bulbGeo = track(new THREE.SphereGeometry(0.11, 12, 10));

    const pole = new THREE.Mesh(poleGeo, metal);
    pole.position.y = 1.375;
    outline(pole, 0.04);
    root.add(pole);

    const cap = new THREE.Mesh(capGeo, metal);
    cap.position.set(0, 2.75, 0);
    root.add(cap);

    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(0, 2.6, 0);
    root.add(bulb);

    const glow = new THREE.PointLight("#fde68a", 2.4, 5.5, 2);
    glow.position.set(0, 2.5, 0.1);
    root.add(glow);
  } else if (item.kind === "crate") {
    const wood = mat("#8a5a36", 0.82, 0.04);
    const trim = mat("#59371e", 0.85, 0.05);
    const boxGeo = track(new THREE.BoxGeometry(0.68, 0.68, 0.68));
    const barGeo = track(new THREE.BoxGeometry(0.72, 0.09, 0.72));
    const box = new THREE.Mesh(boxGeo, wood);
    box.position.y = 0.34;
    box.castShadow = true;
    outline(box, 0.035);
    root.add(box);
    for (const by of [0.1, 0.58]) {
      const bar = new THREE.Mesh(barGeo, trim);
      bar.position.y = by;
      root.add(bar);
    }
    root.rotation.y = 0.28;
  } else if (item.kind === "brazier") {
    const stone = mat("#3d3530", 0.88, 0.05);
    const gold = mat("#d49b38", 0.28, 0.82);
    const fireMat = track(new THREE.MeshBasicMaterial({ color: "#ff7a18" }));
    const standGeo = track(new THREE.CylinderGeometry(0.08, 0.16, 0.76, 10));
    const bowlGeo = track(new THREE.CylinderGeometry(0.28, 0.14, 0.24, 12));
    const flameGeo = track(new THREE.ConeGeometry(0.18, 0.46, 8));

    const stand = new THREE.Mesh(standGeo, gold);
    stand.position.y = 0.38;
    root.add(stand);

    const bowl = new THREE.Mesh(bowlGeo, stone);
    bowl.position.y = 0.86;
    outline(bowl, 0.04);
    root.add(bowl);

    flameMesh = new THREE.Mesh(flameGeo, fireMat);
    flameMesh.position.y = 1.15;
    root.add(flameMesh);

    const light = new THREE.PointLight("#ff7b24", 2.8, 5, 2);
    light.position.set(0, 1.35, 0);
    root.add(light);
  } else if (item.kind === "phone") {
    // Giant YouTube Shorts / Reaction studio smartphone stand prop!
    const bodyMat = mat("#151924", 0.25, 0.75);
    const screenMat = track(new THREE.MeshBasicMaterial({ color: "#1d4ed8" }));
    const accentMat = track(new THREE.MeshBasicMaterial({ color: "#f59e0b" }));
    const bodyGeo = track(new THREE.BoxGeometry(0.76, 1.42, 0.07));
    const scrGeo = track(new THREE.PlaneGeometry(0.66, 1.26));
    const playGeo = track(new THREE.ConeGeometry(0.14, 0.24, 3));

    const phone = new THREE.Mesh(bodyGeo, bodyMat);
    phone.position.y = 0.85;
    phone.castShadow = true;
    outline(phone, 0.03);
    root.add(phone);

    const scr = new THREE.Mesh(scrGeo, screenMat);
    scr.position.set(0, 0.85, 0.038);
    root.add(scr);

    const play = new THREE.Mesh(playGeo, accentMat);
    play.position.set(0.02, 0.85, 0.05);
    play.rotation.z = -Math.PI / 2;
    root.add(play);
    root.rotation.y = item.slot === "left" ? 0.32 : item.slot === "right" ? -0.32 : 0;
  } else if (item.kind === "coconut") {
    const trunkMat = mat("#b47a38", 0.85, 0.03);
    const frondMat = mat("#15803d", 0.72, 0.04);
    const nutMat = mat("#fef3c7", 0.5, 0.05);
    const trunkGeo = track(new THREE.CylinderGeometry(0.08, 0.14, 2.5, 8));
    const frondGeo = track(new THREE.BoxGeometry(0.95, 0.04, 0.22));
    const nutGeo = track(new THREE.SphereGeometry(0.11, 10, 8));
    const tr = new THREE.Mesh(trunkGeo, trunkMat);
    tr.position.y = 1.25;
    tr.rotation.z = item.slot === "left" ? -0.06 : 0.06;
    outline(tr, 0.04);
    root.add(tr);
    foliageGroup = new THREE.Group();
    foliageGroup.position.set(item.slot === "left" ? 0.08 : -0.08, 2.48, 0);
    for (let k = 0; k < 6; k++) {
      const ang = (k * Math.PI * 2) / 6;
      const fr = new THREE.Mesh(frondGeo, frondMat);
      fr.rotation.y = ang;
      fr.rotation.z = -0.32;
      fr.position.set(Math.cos(ang) * 0.42, -0.04, -Math.sin(ang) * 0.42);
      foliageGroup.add(fr);
    }
    for (const [nx, nz] of [[0.14, 0.1], [-0.12, 0.14], [0.02, -0.16]]) {
      const nut = new THREE.Mesh(nutGeo, nutMat);
      nut.position.set(nx, -0.14, nz);
      foliageGroup.add(nut);
    }
    root.add(foliageGroup);
  } else if (item.kind === "carpet") {
    const goldMat = mat("#facc15", 0.78, 0.08);
    const borderMat = mat("#b45309", 0.8, 0.05);
    const matGeo = track(new THREE.BoxGeometry(2.1, 0.04, 1.3));
    const trimGeo = track(new THREE.BoxGeometry(2.24, 0.025, 1.44));
    const base = new THREE.Mesh(trimGeo, borderMat);
    base.position.y = 0.015;
    root.add(base);
    const top = new THREE.Mesh(matGeo, goldMat);
    top.position.y = 0.03;
    root.add(top);
    root.position.z = -0.25;
  } else if (item.kind === "basket") {
    const wickerMat = mat("#ca8a04", 0.82, 0.03);
    const leafMat = mat("#16a34a", 0.75, 0.02);
    const riceMat = mat("#fefce8", 0.9, 0.01);
    const bowlGeo = track(new THREE.CylinderGeometry(0.36, 0.24, 0.22, 14));
    const rimGeo = track(new THREE.TorusGeometry(0.36, 0.045, 8, 18));
    const riceGeo = track(new THREE.SphereGeometry(0.31, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55));
    const bowl = new THREE.Mesh(bowlGeo, wickerMat);
    bowl.position.y = 0.12;
    outline(bowl, 0.04);
    root.add(bowl);
    const rim = new THREE.Mesh(rimGeo, leafMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.23;
    root.add(rim);
    const rice = new THREE.Mesh(riceGeo, riceMat);
    rice.position.y = 0.18;
    root.add(rice);
  } else if (item.kind === "cutlery") {
    const steelMat = mat("#cbd5e1", 0.25, 0.85);
    const handleGeo = track(new THREE.CylinderGeometry(0.03, 0.04, 0.95, 10));
    const bladeGeo = track(new THREE.BoxGeometry(0.11, 0.48, 0.02));
    const fork = new THREE.Group();
    fork.position.set(-0.14, 0.52, 0);
    fork.rotation.z = 0.18;
    fork.add(new THREE.Mesh(handleGeo, steelMat));
    const head = new THREE.Mesh(bladeGeo, steelMat);
    head.position.y = 0.58;
    fork.add(head);
    root.add(fork);
    const knife = new THREE.Group();
    knife.position.set(0.14, 0.52, 0);
    knife.rotation.z = -0.18;
    knife.add(new THREE.Mesh(handleGeo, steelMat));
    const blade = new THREE.Mesh(bladeGeo, steelMat);
    blade.position.y = 0.62;
    knife.add(blade);
    root.add(knife);
  } else if (item.kind === "hut") {
    const wallMat = mat("#9a4a24", 0.9, 0.02);
    const thatchMat = mat("#a16207", 0.92, 0.02);
    const bodyGeo = track(new THREE.BoxGeometry(1.3, 0.95, 1.0));
    const roofGeo = track(new THREE.ConeGeometry(1.05, 0.72, 4));
    const body = new THREE.Mesh(bodyGeo, wallMat);
    body.position.y = 0.475;
    outline(body, 0.03);
    root.add(body);
    const roof = new THREE.Mesh(roofGeo, thatchMat);
    roof.position.y = 1.28;
    roof.rotation.y = Math.PI / 4;
    outline(roof, 0.03);
    root.add(roof);
  } else if (item.kind === "pot") {
    const clayMat = mat("#b45309", 0.82, 0.04);
    const neckMat = mat("#78350f", 0.8, 0.04);
    const bellyGeo = track(new THREE.SphereGeometry(0.28, 14, 12));
    const neckGeo = track(new THREE.CylinderGeometry(0.13, 0.1, 0.16, 12));
    const belly = new THREE.Mesh(bellyGeo, clayMat);
    belly.position.y = 0.28;
    outline(belly, 0.04);
    root.add(belly);
    const neck = new THREE.Mesh(neckGeo, neckMat);
    neck.position.y = 0.56;
    root.add(neck);
  } else {
    // Stylized boulder / rock
    const rockMat = mat("#5a5d66", 0.9, 0.04);
    const rockGeo = track(new THREE.DodecahedronGeometry(0.45, 0));
    rockGeo.scale(1.3, 0.82, 1.0);
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.position.y = 0.28;
    rock.castShadow = true;
    outline(rock, 0.04);
    root.add(rock);
  }

  return {
    root,
    update: (t) => {
      if (flameMesh) {
        flameMesh.scale.set(
          0.92 + Math.sin(t * 14) * 0.1,
          0.9 + Math.cos(t * 18) * 0.16,
          0.92 + Math.sin(t * 14) * 0.1,
        );
      }
      if (foliageGroup) {
        foliageGroup.rotation.z = Math.sin(t * 1.4 + x) * 0.035;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Procedural Co-Star Characters & Animated 3D Animals                        */
/* -------------------------------------------------------------------------- */

export function buildStageCastMember(
  item: StageCastItem,
  indexInSlot: number,
  renderKind: RenderStyleKind,
  maxAniso: number,
): AnimatedStageExtra {
  const isToon = renderKind === "toon25d" || renderKind === "directorToon";
  const dir = item.slot === "left" ? -1 : 1;
  const x = dir * (0.98 + indexInSlot * 0.72);
  const z = -0.18 - indexInSlot * 0.28;

  // Human Co-Star (Friend or Mythic Warrior) reuses full sculpted 3D actor rig!
  if (item.kind === "friend" || item.kind === "warrior") {
    const actor: SculptedActorHandle = buildSculptedActor(
      renderKind,
      item.kind === "warrior"
        ? {
            skin: "#d59870",
            skinShadow: "#b77850",
            hair: "#12131c",
            iris: "#f59e0b",
            lip: "#a6544e",
            outfitMain: "#7f1d1d",
            outfitAccent: "#b91c1c",
            trimMetal: "#eab308",
            warriorArmor: true,
          }
        : {
            skin: "#eab996",
            skinShadow: "#d49c78",
            hair: "#3c2419",
            iris: "#10b981",
            lip: "#c46b68",
            outfitMain: "#1f4e5f",
            outfitAccent: "#f4a261",
            trimMetal: "#e2b857",
            glasses: true,
          },
      maxAniso,
    );
    actor.root.position.set(x, 0, z);
    actor.root.rotation.y = -dir * 0.38;
    return {
      root: actor.root,
      update: (_t, perf, ex, dt) => {
        actor.updateFromPerf(perf, ex, dt, true, "live");
      },
      dispose: () => actor.dispose(),
    };
  }

  // Stylized Animated 3D Animals (Dog, Cat, Horse, Bird)
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };
  const { mat, outline } = makeMatFactory(isToon, track);
  const root = new THREE.Group();
  root.position.set(x, 0, z);
  root.rotation.y = -dir * 0.42;

  const darkMat = mat("#14151c", 0.3, 0.1);
  const whiteMat = mat("#f8fafc", 0.25, 0.05);

  let headGroup: THREE.Group | null = null;
  let tailGroup: THREE.Group | null = null;
  let wingL: THREE.Group | null = null;
  let wingR: THREE.Group | null = null;
  let bodyGroup: THREE.Group | null = null;

  if (item.kind === "dog") {
    const fur = mat("#d49152", 0.78, 0.02);
    const belly = mat("#f2d5b1", 0.8, 0.02);
    const collarMat = mat("#ef4444", 0.45, 0.15);

    bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const bodyGeo = track(new THREE.CapsuleGeometry(0.18, 0.34, 10, 14));
    bodyGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(bodyGeo, fur);
    body.position.set(0, 0.42, 0);
    body.castShadow = true;
    outline(body, 0.04);
    bodyGroup.add(body);

    const chest = new THREE.Mesh(track(new THREE.SphereGeometry(0.16, 12, 10)), belly);
    chest.position.set(0, 0.42, 0.16);
    bodyGroup.add(chest);

    const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.145, 0.028, 8, 16)), collarMat);
    collar.position.set(0, 0.56, 0.18);
    collar.rotation.x = Math.PI * 0.35;
    bodyGroup.add(collar);

    const legGeo = track(new THREE.CapsuleGeometry(0.05, 0.22, 6, 10));
    for (const [lx, lz] of [[-0.1, 0.16], [0.1, 0.16], [-0.1, -0.16], [0.1, -0.16]]) {
      const leg = new THREE.Mesh(legGeo, fur);
      leg.position.set(lx, 0.18, lz);
      leg.castShadow = true;
      outline(leg, 0.05);
      bodyGroup.add(leg);
    }

    headGroup = new THREE.Group();
    headGroup.position.set(0, 0.68, 0.26);
    bodyGroup.add(headGroup);

    const skull = new THREE.Mesh(track(new THREE.SphereGeometry(0.18, 16, 14)), fur);
    skull.castShadow = true;
    outline(skull, 0.04);
    headGroup.add(skull);

    const snout = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.075, 0.1, 8, 10)), belly);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.04, 0.16);
    headGroup.add(snout);

    const nose = new THREE.Mesh(track(new THREE.SphereGeometry(0.045, 10, 8)), darkMat);
    nose.position.set(0, -0.01, 0.24);
    headGroup.add(nose);

    const earGeo = track(new THREE.CapsuleGeometry(0.045, 0.14, 6, 10));
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, mat("#8f5528", 0.8, 0.02));
      ear.position.set(side * 0.16, 0.04, -0.01);
      ear.rotation.z = side * 0.35;
      outline(ear, 0.05);
      headGroup.add(ear);

      const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 10, 8)), darkMat);
      eye.position.set(side * 0.075, 0.05, 0.15);
      headGroup.add(eye);

      const shine = new THREE.Mesh(track(new THREE.SphereGeometry(0.012, 8, 6)), whiteMat);
      shine.position.set(side * 0.068, 0.062, 0.175);
      headGroup.add(shine);
    }

    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.48, -0.26);
    bodyGroup.add(tailGroup);
    const tail = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.038, 0.2, 6, 10)), fur);
    tail.position.set(0, 0.12, -0.08);
    tail.rotation.x = -0.65;
    outline(tail, 0.05);
    tailGroup.add(tail);
  } else if (item.kind === "cat") {
    const fur = mat("#f1f5f9", 0.72, 0.02);
    const accent = mat("#f97316", 0.75, 0.02);
    const eyeGreen = mat("#22c55e", 0.2, 0.1);

    bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    // Sitting sleek cat body
    const body = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.15, 0.26, 10, 14)), fur);
    body.position.set(0, 0.28, 0);
    body.castShadow = true;
    outline(body, 0.04);
    bodyGroup.add(body);

    const pawGeo = track(new THREE.SphereGeometry(0.055, 10, 8));
    for (const sx of [-0.07, 0.07]) {
      const paw = new THREE.Mesh(pawGeo, fur);
      paw.position.set(sx, 0.055, 0.12);
      bodyGroup.add(paw);
    }

    headGroup = new THREE.Group();
    headGroup.position.set(0, 0.56, 0.04);
    bodyGroup.add(headGroup);

    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.155, 16, 14)), fur);
    head.scale.set(1.08, 0.95, 0.98);
    head.castShadow = true;
    outline(head, 0.04);
    headGroup.add(head);

    const earGeo = track(new THREE.ConeGeometry(0.058, 0.14, 4));
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, accent);
      ear.position.set(side * 0.1, 0.15, 0.0);
      ear.rotation.z = -side * 0.26;
      outline(ear, 0.05);
      headGroup.add(ear);

      const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 10, 8)), eyeGreen);
      eye.position.set(side * 0.064, 0.025, 0.13);
      headGroup.add(eye);

      const pupil = new THREE.Mesh(track(new THREE.SphereGeometry(0.016, 8, 6)), darkMat);
      pupil.scale.set(0.5, 1.2, 1);
      pupil.position.set(side * 0.064, 0.025, 0.154);
      headGroup.add(pupil);
    }

    const nose = new THREE.Mesh(track(new THREE.SphereGeometry(0.022, 8, 8)), mat("#fb7185", 0.4, 0.05));
    nose.position.set(0, -0.02, 0.15);
    headGroup.add(nose);

    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 0.14, -0.14);
    bodyGroup.add(tailGroup);
    const tail = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.028, 0.34, 6, 10)), accent);
    tail.position.set(0, 0.18, -0.08);
    tail.rotation.x = -0.35;
    outline(tail, 0.05);
    tailGroup.add(tail);
  } else if (item.kind === "horse") {
    // Stylized mythic steed / horse (great for Kurukshetra / outdoor stories!)
    const coat = mat("#6e4328", 0.72, 0.04);
    const maneMat = mat("#1c1512", 0.85, 0.02);
    const saddleMat = mat("#991b1b", 0.58, 0.1);

    bodyGroup = new THREE.Group();
    root.add(bodyGroup);

    const torsoGeo = track(new THREE.CapsuleGeometry(0.32, 0.78, 12, 16));
    torsoGeo.rotateX(Math.PI / 2);
    const torso = new THREE.Mesh(torsoGeo, coat);
    torso.position.set(0, 1.05, 0);
    torso.castShadow = true;
    outline(torso, 0.03);
    bodyGroup.add(torso);

    const saddle = new THREE.Mesh(track(new THREE.BoxGeometry(0.68, 0.16, 0.45)), saddleMat);
    saddle.position.set(0, 1.32, 0);
    bodyGroup.add(saddle);

    const legGeo = track(new THREE.CapsuleGeometry(0.075, 0.74, 8, 12));
    for (const [lx, lz] of [[-0.2, 0.38], [0.2, 0.38], [-0.2, -0.38], [0.2, -0.38]]) {
      const leg = new THREE.Mesh(legGeo, coat);
      leg.position.set(lx, 0.46, lz);
      leg.castShadow = true;
      outline(leg, 0.04);
      bodyGroup.add(leg);
    }

    headGroup = new THREE.Group();
    headGroup.position.set(0, 1.25, 0.48);
    bodyGroup.add(headGroup);

    const neck = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.16, 0.46, 10, 12)), coat);
    neck.position.set(0, 0.22, 0.08);
    neck.rotation.x = 0.45;
    outline(neck, 0.035);
    headGroup.add(neck);

    const head = new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.24, 0.48)), coat);
    head.position.set(0, 0.48, 0.3);
    head.rotation.x = 0.25;
    outline(head, 0.04);
    headGroup.add(head);

    const mane = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.56, 0.18)), maneMat);
    mane.position.set(0, 0.3, -0.02);
    mane.rotation.x = 0.42;
    headGroup.add(mane);

    const earGeo = track(new THREE.ConeGeometry(0.045, 0.14, 6));
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, coat);
      ear.position.set(side * 0.09, 0.65, 0.16);
      headGroup.add(ear);
      const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 10, 8)), darkMat);
      eye.position.set(side * 0.125, 0.52, 0.28);
      headGroup.add(eye);
    }

    tailGroup = new THREE.Group();
    tailGroup.position.set(0, 1.12, -0.56);
    bodyGroup.add(tailGroup);
    const tail = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.06, 0.52, 8, 10)), maneMat);
    tail.position.set(0, -0.25, -0.12);
    tail.rotation.x = 0.32;
    tailGroup.add(tail);
  } else {
    // Hovering / flying stylized companion Bird / Eagle!
    const feather = mat("#0ea5e9", 0.62, 0.08);
    const wingMat = mat("#0369a1", 0.68, 0.08);
    const beakMat = mat("#f59e0b", 0.35, 0.1);

    bodyGroup = new THREE.Group();
    bodyGroup.position.set(0, 1.85, 0);
    root.add(bodyGroup);

    const body = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 14, 12)), feather);
    body.scale.set(0.95, 0.9, 1.35);
    outline(body, 0.045);
    bodyGroup.add(body);

    headGroup = new THREE.Group();
    headGroup.position.set(0, 0.1, 0.16);
    bodyGroup.add(headGroup);

    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.095, 12, 10)), feather);
    outline(head, 0.045);
    headGroup.add(head);

    const beak = new THREE.Mesh(track(new THREE.ConeGeometry(0.036, 0.11, 6)), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, -0.01, 0.12);
    headGroup.add(beak);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(track(new THREE.SphereGeometry(0.02, 8, 8)), darkMat);
      eye.position.set(side * 0.06, 0.02, 0.06);
      headGroup.add(eye);
    }

    const wingGeo = track(new THREE.BoxGeometry(0.32, 0.028, 0.16));
    wingL = new THREE.Group();
    wingL.position.set(-0.11, 0.04, 0);
    const wlm = new THREE.Mesh(wingGeo, wingMat);
    wlm.position.set(-0.15, 0, 0);
    outline(wlm, 0.05);
    wingL.add(wlm);
    bodyGroup.add(wingL);

    wingR = new THREE.Group();
    wingR.position.set(0.11, 0.04, 0);
    const wrm = new THREE.Mesh(wingGeo, wingMat);
    wrm.position.set(0.15, 0, 0);
    outline(wrm, 0.05);
    wingR.add(wrm);
    bodyGroup.add(wingR);
  }

  return {
    root,
    update: (t, perf) => {
      const talking = perf.lipOpen;
      if (tailGroup) {
        const wagFreq = item.kind === "dog" ? 9.5 + talking * 6 : item.kind === "cat" ? 2.8 : 2.2;
        tailGroup.rotation.z = Math.sin(t * wagFreq) * (item.kind === "dog" ? 0.45 : 0.25);
      }
      if (headGroup) {
        headGroup.rotation.z = Math.sin(t * 1.6) * 0.12 + talking * 0.14;
        headGroup.rotation.x = Math.sin(t * 2.1) * 0.08;
      }
      if (wingL && wingR && bodyGroup) {
        const flap = Math.sin(t * 9.5) * 0.65;
        wingL.rotation.z = flap;
        wingR.rotation.z = -flap;
        bodyGroup.position.y = 1.88 + Math.sin(t * 4.2) * 0.08;
      } else if (bodyGroup && item.kind === "dog") {
        bodyGroup.position.y = Math.abs(Math.sin(t * 5.0)) * talking * 0.06;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
