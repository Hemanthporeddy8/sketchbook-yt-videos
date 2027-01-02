import * as THREE from "three";
import { bsVal, type PerformanceFrame } from "./livePerformance";
import type { ActionPreset } from "./stageExtras";

/* -------------------------------------------------------------------------- */
/* High-Craft Sculpted 3D Character Rig (Supports PBR Studio & Cel/Toon Ink)  */
/* Driven by all 52 ARKit facial blendshapes + head + upper-body gestures.    */
/* -------------------------------------------------------------------------- */

export type RenderStyleKind = "comedy3d" | "toon25d" | "directorPbr" | "directorToon";

export type ActorForm =
  | "human"
  | "blob"
  | "coffee"
  | "apple"
  | "phone"
  | "planet"
  | "robot"
  | "cat"
  | "frog"
  | "duck"
  | "custom_png";

export type FolkArchetype2D = "standard" | "rakshas" | "king" | "rani" | "villager";

export interface SculptedActorPalette {
  skin: string;
  skinShadow: string;
  hair: string;
  iris: string;
  lip: string;
  outfitMain: string;
  outfitAccent: string;
  trimMetal: string;
  warriorArmor?: boolean;
  glasses?: boolean;
  turban?: boolean;
  mustache?: boolean;
  actorForm?: ActorForm;
  customObjectUrl?: string | null;
  modelHint?: "male" | "female" | "hero" | "robot";
  folkArchetype?: FolkArchetype2D;
}

export interface SculptedActorHandle {
  root: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  // Articulated 52-blendshape facial controls
  eyeL: THREE.Group;
  eyeR: THREE.Group;
  upperLidL: THREE.Mesh;
  upperLidR: THREE.Mesh;
  lowerLidL: THREE.Mesh;
  lowerLidR: THREE.Mesh;
  browInnerL: THREE.Group;
  browOuterL: THREE.Group;
  browInnerR: THREE.Group;
  browOuterR: THREE.Group;
  cheekL: THREE.Mesh;
  cheekR: THREE.Mesh;
  noseTip: THREE.Group;
  jawGroup: THREE.Group;
  mouthCavity: THREE.Mesh;
  upperLipCenter: THREE.Mesh;
  upperLipL: THREE.Mesh;
  upperLipR: THREE.Mesh;
  lowerLipCenter: THREE.Mesh;
  lowerLipL: THREE.Mesh;
  lowerLipR: THREE.Mesh;
  teethUpper: THREE.Mesh;
  teethLower: THREE.Mesh;
  tongue: THREE.Mesh;
  // Upper body limbs
  lShoulder: THREE.Group;
  lElbow: THREE.Group;
  rShoulder: THREE.Group;
  rElbow: THREE.Group;
  cape?: THREE.Mesh;
  updateFromPerf: (
    perf: PerformanceFrame,
    exaggeration: number,
    dt: number,
    partnerMode?: boolean,
    actionPreset?: ActionPreset,
  ) => void;
  dispose: () => void;
}

/** Shared crisp 4-step cel-shading gradient map for MeshToonMaterial. */
export function createToonGradientMap(): THREE.DataTexture {
  const data = new Uint8Array([
    55, 55, 65, 255,
    125, 125, 138, 255,
    205, 205, 212, 255,
    255, 255, 255, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural stylized iris texture with radial fibers and specular depth. */
export function createIrisTexture(irisHex: string, maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  const cx = size / 2;
  const cy = size / 2;

  // Sclera base
  ctx.fillStyle = "#f7f5f2";
  ctx.fillRect(0, 0, size, size);

  // Subtle sclera shading ring
  const scleraGrad = ctx.createRadialGradient(cx, cy, size * 0.2, cx, cy, size * 0.5);
  scleraGrad.addColorStop(0, "rgba(255,255,255,0)");
  scleraGrad.addColorStop(1, "rgba(180,175,195,0.28)");
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  // Outer limbal ring
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.23, 0, Math.PI * 2);
  ctx.fillStyle = "#11131a";
  ctx.fill();

  // Main iris gradient
  const irisGrad = ctx.createRadialGradient(cx, cy + 6, size * 0.04, cx, cy, size * 0.215);
  irisGrad.addColorStop(0, "#ffffff");
  irisGrad.addColorStop(0.25, irisHex);
  irisGrad.addColorStop(0.85, irisHex);
  irisGrad.addColorStop(1, "#0f1117");
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.215, 0, Math.PI * 2);
  ctx.fillStyle = irisGrad;
  ctx.fill();

  // Radial iris fibers
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 42; i++) {
    const ang = (i / 42) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.2)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * size * 0.09, Math.sin(ang) * size * 0.09);
    ctx.lineTo(Math.cos(ang) * size * 0.205, Math.sin(ang) * size * 0.205);
    ctx.stroke();
  }
  ctx.restore();

  // Deep pupil
  ctx.beginPath();
  ctx.arc(cx, cy, size * 0.1, 0, Math.PI * 2);
  ctx.fillStyle = "#08090d";
  ctx.fill();

  // Crisp studio catchlights
  ctx.beginPath();
  ctx.arc(cx - size * 0.06, cy - size * 0.065, size * 0.042, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx + size * 0.055, cy + size * 0.05, size * 0.018, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/** Adds an inverted-hull crisp black ink outline mesh as a child when in toon mode. */
function addInkOutline(
  mesh: THREE.Mesh,
  thickness: number,
  outlineMat: THREE.MeshBasicMaterial,
) {
  const outline = new THREE.Mesh(mesh.geometry, outlineMat);
  outline.scale.setScalar(1 + thickness);
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
}

export function buildSculptedActor(
  style: RenderStyleKind,
  palette: SculptedActorPalette,
  maxAnisotropy = 4,
): SculptedActorHandle {
  const isToon = style === "toon25d" || style === "directorToon";
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  const gradientMap = isToon ? track(createToonGradientMap()) : null;
  const outlineMat = track(new THREE.MeshBasicMaterial({ color: "#0b0c12", side: THREE.BackSide }));

  const makeMat = (color: string, roughness = 0.55, metalness = 0.04, clearcoat = 0) => {
    if (isToon && gradientMap) {
      return track(new THREE.MeshToonMaterial({ color, gradientMap }));
    }
    if (clearcoat > 0) {
      return track(
        new THREE.MeshPhysicalMaterial({
          color,
          roughness,
          metalness,
          clearcoat,
          clearcoatRoughness: 0.14,
        }),
      );
    }
    return track(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
  };

  const skinMat = makeMat(palette.skin, 0.52, 0.02, isToon ? 0 : 0.12);
  const skinCheekMat = makeMat(palette.skinShadow, 0.58, 0.02);
  const hairMat = makeMat(palette.hair, 0.42, 0.08, isToon ? 0 : 0.2);
  const lipMat = makeMat(palette.lip, 0.32, 0.02, isToon ? 0 : 0.35);
  const outfitMainMat = makeMat(palette.outfitMain, 0.72, 0.06);
  const outfitAccentMat = makeMat(palette.outfitAccent, 0.48, 0.12);
  const metalMat = makeMat(palette.trimMetal, 0.22, 0.88, isToon ? 0 : 0.4);
  const mouthDarkMat = track(new THREE.MeshBasicMaterial({ color: "#210c12" }));
  const teethMat = makeMat("#f5f3ef", 0.22, 0.0, isToon ? 0 : 0.5);
  const tongueMat = makeMat("#d86674", 0.35, 0.0, isToon ? 0 : 0.3);

  const irisTex = track(createIrisTexture(palette.iris, maxAnisotropy));
  const eyeMat = isToon
    ? track(new THREE.MeshToonMaterial({ map: irisTex, gradientMap: gradientMap! }))
    : track(
        new THREE.MeshPhysicalMaterial({
          map: irisTex,
          roughness: 0.08,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.05,
        }),
      );

  const maybeOutline = (m: THREE.Mesh, t = 0.036) => {
    if (isToon) addInkOutline(m, t, outlineMat);
  };

  const root = new THREE.Group();

  /* ------------------ HIPS, ARTICULATED LEGS & TORSO (Grounded at Y = 0) ------------------ */
  const hips = new THREE.Group();
  hips.position.set(0, 0.96, 0);
  root.add(hips);

  const pelvisGeo = track(new THREE.CylinderGeometry(0.215, 0.195, 0.19, 20));
  pelvisGeo.scale(1.04, 1, 0.76);
  const pelvisMesh = new THREE.Mesh(pelvisGeo, outfitAccentMat);
  pelvisMesh.position.set(0, -0.095, 0);
  pelvisMesh.castShadow = true;
  pelvisMesh.receiveShadow = true;
  maybeOutline(pelvisMesh, 0.032);
  hips.add(pelvisMesh);

  const buildLeg = (side: -1 | 1) => {
    const hipJoint = new THREE.Group();
    hipJoint.position.set(side * 0.135, -0.12, 0);
    hips.add(hipJoint);

    const thighGeo = track(new THREE.CapsuleGeometry(0.088, 0.28, 10, 14));
    const thigh = new THREE.Mesh(thighGeo, outfitAccentMat);
    thigh.position.set(0, -0.2, 0);
    thigh.castShadow = true;
    maybeOutline(thigh, 0.042);
    hipJoint.add(thigh);

    const kneeJoint = new THREE.Group();
    kneeJoint.position.set(0, -0.42, 0);
    hipJoint.add(kneeJoint);

    const calfGeo = track(new THREE.CapsuleGeometry(0.072, 0.28, 10, 14));
    const calf = new THREE.Mesh(calfGeo, outfitAccentMat);
    calf.position.set(0, -0.19, 0);
    calf.castShadow = true;
    maybeOutline(calf, 0.042);
    kneeJoint.add(calf);

    // Stylized boot / sneaker grounded flush at Y = 0
    const shoeGeo = track(new THREE.CapsuleGeometry(0.068, 0.12, 8, 12));
    shoeGeo.rotateX(Math.PI / 2);
    const shoe = new THREE.Mesh(shoeGeo, hairMat);
    shoe.position.set(0, -0.37, 0.045);
    shoe.castShadow = true;
    maybeOutline(shoe, 0.048);
    kneeJoint.add(shoe);

    return { hipJoint, kneeJoint };
  };

  const lLeg = buildLeg(-1);
  const rLeg = buildLeg(1);

  const torso = new THREE.Group();
  torso.position.set(0, 0.0, 0);
  hips.add(torso);

  // Sculpted upper torso lathe silhouette (broad shoulders tapering smoothly OVER pelvis hem to prevent z-fighting)
  const torsoPts = [
    new THREE.Vector2(0.0, -0.055),
    new THREE.Vector2(0.265, -0.045),
    new THREE.Vector2(0.28, 0.08),
    new THREE.Vector2(0.365, 0.26),
    new THREE.Vector2(0.32, 0.36),
    new THREE.Vector2(0.16, 0.42),
    new THREE.Vector2(0.0, 0.42),
  ];
  const torsoGeo = track(new THREE.LatheGeometry(torsoPts, 28));
  torsoGeo.scale(1.06, 1.0, 0.74);
  const torsoMesh = new THREE.Mesh(torsoGeo, outfitMainMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  maybeOutline(torsoMesh, 0.035);
  torso.add(torsoMesh);

  // Clean belt / hoodie lower hem band over waist seam
  const hemGeo = track(new THREE.TorusGeometry(0.252, 0.028, 10, 24));
  hemGeo.scale(1.08, 1.0, 0.78);
  hemGeo.rotateX(Math.PI / 2);
  const hemMesh = new THREE.Mesh(hemGeo, outfitAccentMat);
  hemMesh.position.set(0, -0.038, 0);
  torso.add(hemMesh);

  // Collar / hoodie rim or mythic armor chestplate
  let capeMesh: THREE.Mesh | undefined;
  if (palette.warriorArmor) {
    // Mythic warrior gold chest medallion & diagonal sash (Kurukshetra vibe)
    const chestPlateGeo = track(new THREE.CylinderGeometry(0.31, 0.27, 0.24, 16, 1, false, -Math.PI * 0.45, Math.PI * 0.9));
    chestPlateGeo.scale(1.12, 1, 0.8);
    const chestPlate = new THREE.Mesh(chestPlateGeo, metalMat);
    chestPlate.position.set(0, 0.16, 0.02);
    chestPlate.castShadow = true;
    maybeOutline(chestPlate, 0.04);
    torso.add(chestPlate);

    const crestGeo = track(new THREE.OctahedronGeometry(0.075, 0));
    crestGeo.scale(1, 1.35, 0.45);
    const crest = new THREE.Mesh(crestGeo, metalMat);
    crest.position.set(0, 0.2, 0.27);
    torso.add(crest);

    // Sculpted layered shoulder pauldrons
    const pauldronGeo = track(new THREE.SphereGeometry(0.17, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58));
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(pauldronGeo, metalMat);
      p.position.set(side * 0.41, 0.28, 0.0);
      p.rotation.z = -side * 0.35;
      p.castShadow = true;
      maybeOutline(p, 0.05);
      torso.add(p);
    }

    // Flowing dramatic cape behind shoulders
    const capeGeo = track(new THREE.PlaneGeometry(0.78, 1.05, 8, 10));
    const pos = capeGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const x = pos.getX(i);
      const t = (0.525 - y) / 1.05;
      pos.setZ(i, -0.06 - t * 0.24 + Math.cos(x * 5) * 0.03 * t);
      pos.setX(i, x * (0.72 + t * 0.48));
    }
    capeGeo.computeVertexNormals();
    const capeMat = isToon && gradientMap
      ? track(new THREE.MeshToonMaterial({ color: palette.outfitAccent, gradientMap, side: THREE.DoubleSide }))
      : track(new THREE.MeshStandardMaterial({ color: palette.outfitAccent, roughness: 0.78, side: THREE.DoubleSide }));
    capeMesh = new THREE.Mesh(capeGeo, capeMat);
    capeMesh.position.set(0, -0.1, -0.22);
    capeMesh.castShadow = true;
    torso.add(capeMesh);
  } else {
    // Stylized hoodie / jacket collar & drawstrings (FilmyMoji / Studio comedy vibe)
    const collarGeo = track(new THREE.TorusGeometry(0.185, 0.058, 14, 28));
    collarGeo.scale(1.06, 1.0, 0.92);
    const collar = new THREE.Mesh(collarGeo, outfitAccentMat);
    collar.position.set(0, 0.37, 0.01);
    collar.rotation.x = Math.PI * 0.46;
    collar.castShadow = true;
    maybeOutline(collar, 0.04);
    torso.add(collar);

    // Subtle lapel stripe / zipper accent (stopped above hoodie hem)
    const zipGeo = track(new THREE.BoxGeometry(0.032, 0.42, 0.028));
    const zip = new THREE.Mesh(zipGeo, metalMat);
    zip.position.set(0, 0.145, 0.246);
    torso.add(zip);
  }

  /* ------------------ ARTICULATED UPPER ARMS, FOREARMS & HANDS ------------------ */
  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.435, 0.245, 0.01);
    torso.add(shoulder);

    const upperGeo = track(new THREE.CapsuleGeometry(0.095, 0.28, 10, 16));
    const upper = new THREE.Mesh(upperGeo, outfitMainMat);
    upper.position.set(0, -0.16, 0);
    upper.castShadow = true;
    maybeOutline(upper, 0.045);
    shoulder.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -0.34, 0);
    shoulder.add(elbow);

    const foreGeo = track(new THREE.CapsuleGeometry(0.078, 0.24, 10, 16));
    const fore = new THREE.Mesh(foreGeo, palette.warriorArmor ? outfitAccentMat : skinMat);
    fore.position.set(0, -0.14, 0);
    fore.castShadow = true;
    maybeOutline(fore, 0.045);
    elbow.add(fore);

    // Wrist cuff
    const cuffGeo = track(new THREE.TorusGeometry(0.082, 0.022, 10, 18));
    const cuff = new THREE.Mesh(cuffGeo, palette.warriorArmor ? metalMat : outfitAccentMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, -0.24, 0);
    elbow.add(cuff);

    // Stylized expressive hand (palm + thumb + fingers block)
    const hand = new THREE.Group();
    hand.position.set(0, -0.32, 0);
    elbow.add(hand);

    const palmGeo = track(new THREE.SphereGeometry(0.082, 14, 12));
    palmGeo.scale(0.95, 1.15, 0.65);
    const palm = new THREE.Mesh(palmGeo, skinMat);
    palm.castShadow = true;
    maybeOutline(palm, 0.05);
    hand.add(palm);

    const thumbGeo = track(new THREE.CapsuleGeometry(0.024, 0.055, 6, 10));
    const thumb = new THREE.Mesh(thumbGeo, skinMat);
    thumb.position.set(-side * 0.068, -0.01, 0.03);
    thumb.rotation.z = side * 0.65;
    hand.add(thumb);

    return { shoulder, elbow };
  };

  const lArm = buildArm(-1);
  const rArm = buildArm(1);

  /* ------------------ NECK & SCULPTED EXPRESSIVE HEAD ------------------ */
  const neck = new THREE.Group();
  neck.position.set(0, 0.42, 0.01);
  torso.add(neck);

  const neckGeo = track(new THREE.CylinderGeometry(0.105, 0.125, 0.18, 18));
  const neckMesh = new THREE.Mesh(neckGeo, skinMat);
  neckMesh.position.set(0, 0.07, 0);
  neckMesh.castShadow = true;
  maybeOutline(neckMesh, 0.04);
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.set(0, 0.36, 0.02);
  neck.add(head);

  // Sculpted stylized cranium + tapered Pixar/FilmyMoji jawline via LatheGeometry
  const headPts = [
    new THREE.Vector2(0.0, -0.3),
    new THREE.Vector2(0.11, -0.29),
    new THREE.Vector2(0.21, -0.22),
    new THREE.Vector2(0.275, -0.09),
    new THREE.Vector2(0.305, 0.05),
    new THREE.Vector2(0.315, 0.19),
    new THREE.Vector2(0.27, 0.32),
    new THREE.Vector2(0.16, 0.39),
    new THREE.Vector2(0.0, 0.41),
  ];
  const headGeo = track(new THREE.LatheGeometry(headPts, 32));
  headGeo.scale(0.98, 1.0, 1.04);
  const headMesh = new THREE.Mesh(headGeo, skinMat);
  headMesh.castShadow = true;
  headMesh.receiveShadow = true;
  maybeOutline(headMesh, 0.032);
  head.add(headMesh);

  // Sculpted ears
  const earGeo = track(new THREE.SphereGeometry(0.068, 14, 12));
  earGeo.scale(0.45, 1.15, 0.72);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.3, 0.03, -0.02);
    ear.rotation.z = -side * 0.14;
    ear.castShadow = true;
    maybeOutline(ear, 0.06);
    head.add(ear);
  }

  // Sculpted puffable cheeks (react to cheekPuff & cheekSquintLeft/Right!)
  const cheekGeo = track(new THREE.SphereGeometry(0.088, 16, 12));
  cheekGeo.scale(1.1, 0.85, 0.72);
  const cheekL = new THREE.Mesh(cheekGeo, skinCheekMat);
  cheekL.position.set(-0.145, -0.055, 0.235);
  head.add(cheekL);

  const cheekR = new THREE.Mesh(cheekGeo, skinCheekMat);
  cheekR.position.set(0.145, -0.055, 0.235);
  head.add(cheekR);

  // Sculpted expressive nose (bridge + tip + nostrils reacting to noseSneer!)
  const noseTip = new THREE.Group();
  noseTip.position.set(0, 0.0, 0.305);
  head.add(noseTip);

  const noseBridgeGeo = track(new THREE.CapsuleGeometry(0.028, 0.065, 8, 12));
  const noseBridge = new THREE.Mesh(noseBridgeGeo, skinMat);
  noseBridge.position.set(0, 0.032, -0.012);
  noseBridge.rotation.x = -0.22;
  noseTip.add(noseBridge);

  const noseBulbGeo = track(new THREE.SphereGeometry(0.044, 14, 12));
  noseBulbGeo.scale(1.1, 0.82, 0.95);
  const noseBulb = new THREE.Mesh(noseBulbGeo, skinCheekMat);
  noseBulb.position.set(0, -0.012, 0.014);
  noseBulb.castShadow = true;
  maybeOutline(noseBulb, 0.055);
  noseTip.add(noseBulb);

  /* ------------------ EYES WITH ARTICULATED UPPER & LOWER EYELIDS ------------------ */
  const buildEye = (side: -1 | 1) => {
    const socket = new THREE.Group();
    socket.position.set(side * 0.112, 0.085, 0.248);
    head.add(socket);

    const eyeballGeo = track(new THREE.SphereGeometry(0.066, 22, 18));
    // Rotate sphere so UV center faces +Z directly toward camera
    eyeballGeo.rotateY(-Math.PI / 2);
    const eyeball = new THREE.Mesh(eyeballGeo, eyeMat);
    socket.add(eyeball);

    // Articulated upper eyelid dome (rotates down over eyeball on blink/squint)
    const upperLidGeo = track(new THREE.SphereGeometry(0.0725, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.54));
    const upperLid = new THREE.Mesh(upperLidGeo, skinMat);
    upperLid.rotation.x = -0.58; // open resting angle
    socket.add(upperLid);

    // Lash / liner rim on upper eyelid for crisp animated definition
    const lashGeo = track(new THREE.TorusGeometry(0.073, 0.008, 8, 20, Math.PI));
    const lash = new THREE.Mesh(lashGeo, hairMat);
    lash.rotation.x = Math.PI / 2;
    upperLid.add(lash);

    // Articulated lower eyelid dome (lifts up on squint/smile!)
    const lowerLidGeo = track(new THREE.SphereGeometry(0.071, 18, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48));
    const lowerLid = new THREE.Mesh(lowerLidGeo, skinMat);
    lowerLid.rotation.x = 0.46; // resting open
    socket.add(lowerLid);

    return { socket, eyeball, upperLid, lowerLid };
  };

  const leftEye = buildEye(-1);
  const rightEye = buildEye(1);

  /* ------------------ ASYMMETRIC TWO-SEGMENT ARTICULATED EYEBROWS ------------------ */
  const buildBrow = (side: -1 | 1) => {
    const inner = new THREE.Group();
    inner.position.set(side * 0.068, 0.178, 0.304);
    head.add(inner);

    const innerGeo = track(new THREE.CapsuleGeometry(0.017, 0.062, 6, 10));
    innerGeo.rotateZ(Math.PI / 2);
    const innerMesh = new THREE.Mesh(innerGeo, hairMat);
    innerMesh.position.set(side * 0.02, 0, 0);
    maybeOutline(innerMesh, 0.05);
    inner.add(innerMesh);

    const outer = new THREE.Group();
    outer.position.set(side * 0.148, 0.174, 0.282);
    head.add(outer);

    const outerGeo = track(new THREE.CapsuleGeometry(0.014, 0.058, 6, 10));
    outerGeo.rotateZ(Math.PI / 2);
    const outerMesh = new THREE.Mesh(outerGeo, hairMat);
    outerMesh.position.set(side * 0.015, 0, 0);
    outerMesh.rotation.y = -side * 0.34;
    maybeOutline(outerMesh, 0.05);
    outer.add(outerMesh);

    return { inner, outer };
  };

  const browL = buildBrow(-1);
  const browR = buildBrow(1);

  /* ------------------ ARTICULATED 3D MOUTH, LIPS, TEETH & TONGUE ------------------ */
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.132, 0.268);
  head.add(jawGroup);

  // Dark inner mouth cavity
  const cavityGeo = track(new THREE.SphereGeometry(0.072, 16, 12));
  cavityGeo.scale(1.15, 0.52, 0.48);
  const mouthCavity = new THREE.Mesh(cavityGeo, mouthDarkMat);
  mouthCavity.position.set(0, -0.005, -0.012);
  jawGroup.add(mouthCavity);

  // Upper teeth arch
  const teethGeo = track(new THREE.BoxGeometry(0.105, 0.028, 0.022));
  const teethUpper = new THREE.Mesh(teethGeo, teethMat);
  teethUpper.position.set(0, 0.016, 0.004);
  jawGroup.add(teethUpper);

  // Lower teeth arch
  const teethLower = new THREE.Mesh(teethGeo, teethMat);
  teethLower.position.set(0, -0.024, 0.002);
  jawGroup.add(teethLower);

  // Expressive tongue inside mouth
  const tongueGeo = track(new THREE.SphereGeometry(0.044, 12, 10));
  tongueGeo.scale(1.05, 0.48, 1.25);
  const tongue = new THREE.Mesh(tongueGeo, tongueMat);
  tongue.position.set(0, -0.022, -0.004);
  jawGroup.add(tongue);

  // 6 articulated 3D lip cushions (upper L/C/R, lower L/C/R) for real asymmetric smirks, puckers, funnels!
  const lipCenterGeo = track(new THREE.CapsuleGeometry(0.018, 0.058, 8, 12));
  lipCenterGeo.rotateZ(Math.PI / 2);
  const lipCornerGeo = track(new THREE.CapsuleGeometry(0.014, 0.048, 8, 10));
  lipCornerGeo.rotateZ(Math.PI / 2);

  const upperLipCenter = new THREE.Mesh(lipCenterGeo, lipMat);
  upperLipCenter.position.set(0, 0.022, 0.025);
  jawGroup.add(upperLipCenter);

  const upperLipL = new THREE.Mesh(lipCornerGeo, lipMat);
  upperLipL.position.set(-0.056, 0.014, 0.014);
  upperLipL.rotation.y = 0.34;
  jawGroup.add(upperLipL);

  const upperLipR = new THREE.Mesh(lipCornerGeo, lipMat);
  upperLipR.position.set(0.056, 0.014, 0.014);
  upperLipR.rotation.y = -0.34;
  jawGroup.add(upperLipR);

  const lowerLipCenter = new THREE.Mesh(lipCenterGeo, lipMat);
  lowerLipCenter.position.set(0, -0.018, 0.024);
  jawGroup.add(lowerLipCenter);

  const lowerLipL = new THREE.Mesh(lipCornerGeo, lipMat);
  lowerLipL.position.set(-0.054, -0.01, 0.013);
  lowerLipL.rotation.y = 0.34;
  jawGroup.add(lowerLipL);

  const lowerLipR = new THREE.Mesh(lipCornerGeo, lipMat);
  lowerLipR.position.set(0.054, -0.01, 0.013);
  lowerLipR.rotation.y = -0.34;
  jawGroup.add(lowerLipR);

  /* ------------------ SCULPTED HAIR & HEROIC HEADPIECE ------------------ */
  const hairGroup = new THREE.Group();
  head.add(hairGroup);

  // Back & crown hair cap (seated cleanly above forehead to eliminate z-fighting speckles)
  const hairCapGeo = track(new THREE.SphereGeometry(0.328, 26, 20, 0, Math.PI * 2, 0, Math.PI * 0.56));
  hairCapGeo.scale(1.01, 1.04, 1.07);
  const hairCap = new THREE.Mesh(hairCapGeo, hairMat);
  hairCap.position.set(0, 0.132, -0.048);
  hairCap.rotation.x = -0.48;
  hairCap.castShadow = true;
  maybeOutline(hairCap, 0.032);
  hairGroup.add(hairCap);

  // Sculpted hero front hair swoops (3 layered locks for silhouette craft)
  const lockSpecs: Array<[number, number, number, number, number, number, number]> = [
    [-0.12, 0.33, 0.19, 0.11, 0.08, 0.16, 0.35],
    [0.04, 0.37, 0.21, 0.13, 0.09, 0.18, -0.18],
    [0.19, 0.29, 0.15, 0.095, 0.085, 0.15, -0.45],
    [-0.25, 0.19, 0.06, 0.08, 0.16, 0.1, 0.15],
    [0.25, 0.19, 0.06, 0.08, 0.16, 0.1, -0.15],
  ];
  const lockGeo = track(new THREE.SphereGeometry(1, 14, 12));
  for (const [x, y, z, sx, sy, sz, rz] of lockSpecs) {
    const lock = new THREE.Mesh(lockGeo, hairMat);
    lock.position.set(x, y, z);
    lock.scale.set(sx, sy, sz);
    lock.rotation.z = rz;
    lock.castShadow = true;
    maybeOutline(lock, 0.05);
    hairGroup.add(lock);
  }

  // Mythic warrior headband & golden crown crest for Toon / Kurukshetra hero
  if (palette.warriorArmor) {
    const bandGeo = track(new THREE.TorusGeometry(0.308, 0.026, 10, 28));
    bandGeo.scale(1.0, 1.03, 1.04);
    const band = new THREE.Mesh(bandGeo, metalMat);
    band.position.set(0, 0.23, 0.01);
    band.rotation.x = Math.PI * 0.46;
    maybeOutline(band, 0.06);
    head.add(band);

    const crownGemGeo = track(new THREE.ConeGeometry(0.052, 0.13, 4));
    const crownGem = new THREE.Mesh(crownGemGeo, metalMat);
    crownGem.position.set(0, 0.28, 0.31);
    crownGem.rotation.x = 0.2;
    maybeOutline(crownGem, 0.07);
    head.add(crownGem);
  }

  // Optional farmer / village mustache under nose
  if (palette.mustache) {
    const musGeo = track(new THREE.CapsuleGeometry(0.016, 0.075, 6, 10));
    musGeo.rotateZ(Math.PI / 2);
    for (const side of [-1, 1]) {
      const m = new THREE.Mesh(musGeo, hairMat);
      m.position.set(side * 0.042, -0.056, 0.298);
      m.rotation.z = -side * 0.24;
      m.rotation.y = -side * 0.2;
      maybeOutline(m, 0.07);
      head.add(m);
    }
  }

  // Optional farmer / village wrapped turban (pagdi)
  if (palette.turban) {
    const turbMat = makeMat("#b91c1c", 0.85, 0.02);
    const turbBaseGeo = track(new THREE.TorusGeometry(0.285, 0.095, 14, 28));
    turbBaseGeo.scale(1.06, 1.0, 1.12);
    const turbBase = new THREE.Mesh(turbBaseGeo, turbMat);
    turbBase.position.set(0, 0.27, -0.01);
    turbBase.rotation.x = Math.PI * 0.44;
    turbBase.castShadow = true;
    maybeOutline(turbBase, 0.04);
    head.add(turbBase);

    const turbBandGeo = track(new THREE.TorusGeometry(0.25, 0.068, 12, 24));
    const turbBand = new THREE.Mesh(turbBandGeo, outfitMainMat);
    turbBand.position.set(0, 0.34, -0.01);
    turbBand.rotation.set(Math.PI * 0.42, 0.12, 0.16);
    maybeOutline(turbBand, 0.04);
    head.add(turbBand);
  }

  // Optional stylish comedy glasses (for Director Lot partner or comedy host)
  if (palette.glasses) {
    const frameGeo = track(new THREE.TorusGeometry(0.086, 0.011, 10, 22));
    const frameL = new THREE.Mesh(frameGeo, metalMat);
    frameL.position.set(-0.114, 0.088, 0.328);
    head.add(frameL);

    const frameR = new THREE.Mesh(frameGeo, metalMat);
    frameR.position.set(0.114, 0.088, 0.328);
    head.add(frameR);

    const bridgeGeo = track(new THREE.BoxGeometry(0.06, 0.014, 0.014));
    const bridge = new THREE.Mesh(bridgeGeo, metalMat);
    bridge.position.set(0, 0.092, 0.33);
    head.add(bridge);
  }

  /* ------------------ NON-HUMAN TALKING CHARACTERS (OBJECTS, CLAY BLOBS, ANIMALS) ------------------ */
  const actorForm: ActorForm = palette.actorForm ?? "human";
  if (actorForm !== "human") {
    // Hide human torso/pelvis/head/hair/ears/nose while keeping 100% of articulated 52-blendshape eyes, brows, jaw & lips!
    pelvisMesh.visible = false;
    torsoMesh.visible = false;
    neckMesh.visible = false;
    headMesh.visible = false;
    hairGroup.visible = false;
    noseTip.visible = false;
    // Hide human side ears & human jacket/armor accessories on torso
    head.children.forEach((child) => {
      if (child !== leftEye.socket && child !== rightEye.socket && child !== browL.inner && child !== browL.outer && child !== browR.inner && child !== browR.outer && child !== jawGroup && child !== cheekL && child !== cheekR && child !== noseTip && child !== hairGroup && child !== headMesh) {
        if (!palette.glasses) child.visible = false;
      }
    });
    torso.children.forEach((child) => {
      if (child !== neck && child !== lArm.shoulder && child !== rArm.shoulder) {
        child.visible = false;
      }
    });

    // Bring non-human character center down slightly into an appealing Pixar-mascot proportion
    head.position.set(0, 0.05, 0.02);
    lArm.shoulder.position.set(-0.34, 0.32, 0.02);
    rArm.shoulder.position.set(0.34, 0.32, 0.02);
    lArm.shoulder.scale.setScalar(0.72);
    rArm.shoulder.scale.setScalar(0.72);
    lLeg.hipJoint.position.set(-0.14, -0.06, 0);
    rLeg.hipJoint.position.set(0.14, -0.06, 0);
    lLeg.hipJoint.scale.set(0.78, 0.85, 0.78);
    rLeg.hipJoint.scale.set(0.78, 0.85, 0.78);

    // Push eyelids/cheeks slightly outward & tint lids to match object/creature body color
    const bodyMat = makeMat(palette.outfitMain, 0.36, 0.04, isToon ? 0 : 0.35);
    const accentMat = makeMat(palette.outfitAccent, 0.42, 0.06, isToon ? 0 : 0.25);
    const whiteGlossMat = makeMat("#f8fafc", 0.24, 0.02, isToon ? 0 : 0.45);
    const leafGreenMat = makeMat("#22c55e", 0.42, 0.04);
    const stemMat = makeMat("#713f12", 0.72, 0.02);
    const pinkMat = makeMat("#f472b6", 0.48, 0.02);

    // Match eyelids to creature/object color so blinks blend cleanly!
    leftEye.upperLid.material = bodyMat;
    rightEye.upperLid.material = bodyMat;
    leftEye.lowerLid.material = bodyMat;
    rightEye.lowerLid.material = bodyMat;
    cheekL.material = pinkMat;
    cheekR.material = pinkMat;
    cheekL.scale.set(0.72, 0.46, 0.38);
    cheekR.scale.set(0.72, 0.46, 0.38);

    // Shift face plane slightly forward so eyes & mouth never clip into sculpted object bodies
    let faceZBoost = 0.05;
    let faceYShift = 0.0;

    const nonHumanGroup = new THREE.Group();
    head.add(nonHumanGroup);

    if (actorForm === "blob") {
      // Plump Pixar clay jelly blob mascot
      const blobPts = [
        new THREE.Vector2(0.0, -0.42),
        new THREE.Vector2(0.28, -0.4),
        new THREE.Vector2(0.39, -0.24),
        new THREE.Vector2(0.41, -0.02),
        new THREE.Vector2(0.36, 0.2),
        new THREE.Vector2(0.24, 0.37),
        new THREE.Vector2(0.09, 0.44),
        new THREE.Vector2(0.0, 0.45),
      ];
      const blobGeo = track(new THREE.LatheGeometry(blobPts, 32));
      blobGeo.scale(1.04, 1.02, 0.94);
      const blobMesh = new THREE.Mesh(blobGeo, bodyMat);
      blobMesh.castShadow = true;
      blobMesh.receiveShadow = true;
      maybeOutline(blobMesh, 0.032);
      nonHumanGroup.add(blobMesh);

      // Cute glossy hair/jelly curl on crown
      const curlGeo = track(new THREE.SphereGeometry(0.095, 16, 12));
      curlGeo.scale(1.2, 0.85, 0.8);
      const curl = new THREE.Mesh(curlGeo, accentMat);
      curl.position.set(0.04, 0.46, 0.02);
      curl.rotation.z = -0.35;
      maybeOutline(curl, 0.05);
      nonHumanGroup.add(curl);
      faceZBoost = 0.11;
    } else if (actorForm === "coffee") {
      // Talking Takeaway Coffee Cup!
      const cupGeo = track(new THREE.CylinderGeometry(0.36, 0.25, 0.78, 28));
      const cup = new THREE.Mesh(cupGeo, whiteGlossMat);
      cup.position.set(0, -0.02, 0);
      cup.castShadow = true;
      maybeOutline(cup, 0.032);
      nonHumanGroup.add(cup);

      // Ribbed color sleeve around middle where face sits
      const sleeveGeo = track(new THREE.CylinderGeometry(0.345, 0.295, 0.38, 28));
      const sleeve = new THREE.Mesh(sleeveGeo, bodyMat);
      sleeve.position.set(0, 0.01, 0);
      sleeve.castShadow = true;
      maybeOutline(sleeve, 0.03);
      nonHumanGroup.add(sleeve);

      // Classic white dome takeaway lid
      const lidRimGeo = track(new THREE.CylinderGeometry(0.395, 0.395, 0.08, 28));
      const lidRim = new THREE.Mesh(lidRimGeo, accentMat);
      lidRim.position.set(0, 0.39, 0);
      maybeOutline(lidRim, 0.032);
      nonHumanGroup.add(lidRim);

      const lidTopGeo = track(new THREE.CylinderGeometry(0.32, 0.37, 0.11, 28));
      const lidTop = new THREE.Mesh(lidTopGeo, whiteGlossMat);
      lidTop.position.set(0, 0.47, 0);
      maybeOutline(lidTop, 0.035);
      nonHumanGroup.add(lidTop);

      faceZBoost = 0.085;
      faceYShift = 0.02;
    } else if (actorForm === "apple") {
      // Plump Glossy Talking Apple / Fruit
      const applePts = [
        new THREE.Vector2(0.0, -0.35),
        new THREE.Vector2(0.22, -0.38),
        new THREE.Vector2(0.37, -0.22),
        new THREE.Vector2(0.42, 0.04),
        new THREE.Vector2(0.37, 0.27),
        new THREE.Vector2(0.22, 0.38),
        new THREE.Vector2(0.06, 0.32),
        new THREE.Vector2(0.0, 0.28),
      ];
      const appleGeo = track(new THREE.LatheGeometry(applePts, 32));
      const apple = new THREE.Mesh(appleGeo, bodyMat);
      apple.castShadow = true;
      maybeOutline(apple, 0.032);
      nonHumanGroup.add(apple);

      const stemGeo = track(new THREE.CylinderGeometry(0.024, 0.034, 0.22, 10));
      const stem = new THREE.Mesh(stemGeo, stemMat);
      stem.position.set(0, 0.4, 0);
      stem.rotation.z = -0.18;
      maybeOutline(stem, 0.06);
      nonHumanGroup.add(stem);

      const leafGeo = track(new THREE.SphereGeometry(0.12, 14, 10));
      leafGeo.scale(1.45, 0.38, 0.72);
      const leaf = new THREE.Mesh(leafGeo, leafGreenMat);
      leaf.position.set(0.14, 0.44, 0.02);
      leaf.rotation.z = 0.45;
      maybeOutline(leaf, 0.05);
      nonHumanGroup.add(leaf);
      faceZBoost = 0.13;
    } else if (actorForm === "phone") {
      // Talking Smartphone!
      const chassisGeo = track(new THREE.BoxGeometry(0.56, 0.92, 0.14));
      const chassis = new THREE.Mesh(chassisGeo, bodyMat);
      chassis.castShadow = true;
      maybeOutline(chassis, 0.032);
      nonHumanGroup.add(chassis);

      const screenGeo = track(new THREE.BoxGeometry(0.49, 0.82, 0.03));
      const screenMat = makeMat(palette.outfitAccent, 0.16, 0.05, isToon ? 0 : 0.8);
      const screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.set(0, 0, 0.065);
      nonHumanGroup.add(screen);

      // Top dynamic-island notch
      const notchGeo = track(new THREE.CapsuleGeometry(0.024, 0.12, 6, 10));
      notchGeo.rotateZ(Math.PI / 2);
      const notch = new THREE.Mesh(notchGeo, hairMat);
      notch.position.set(0, 0.36, 0.085);
      nonHumanGroup.add(notch);

      leftEye.upperLid.material = screenMat;
      rightEye.upperLid.material = screenMat;
      leftEye.lowerLid.material = screenMat;
      rightEye.lowerLid.material = screenMat;
      faceZBoost = -0.15;
    } else if (actorForm === "planet") {
      // Talking Earth / Planet with orbiting ring!
      const globeGeo = track(new THREE.SphereGeometry(0.42, 32, 24));
      const globe = new THREE.Mesh(globeGeo, bodyMat);
      globe.castShadow = true;
      maybeOutline(globe, 0.03);
      nonHumanGroup.add(globe);

      // Continents / crater blobs on sides
      const contGeo = track(new THREE.SphereGeometry(0.16, 14, 12));
      contGeo.scale(1.2, 0.85, 0.4);
      const c1 = new THREE.Mesh(contGeo, leafGreenMat);
      c1.position.set(-0.34, 0.18, 0.12);
      c1.rotation.y = -0.9;
      nonHumanGroup.add(c1);
      const c2 = new THREE.Mesh(contGeo, leafGreenMat);
      c2.position.set(0.35, -0.12, 0.14);
      c2.rotation.y = 0.9;
      nonHumanGroup.add(c2);

      // Orbiting planetary ring
      const ringGeo = track(new THREE.TorusGeometry(0.62, 0.045, 10, 40));
      ringGeo.scale(1.0, 1.0, 0.25);
      const ring = new THREE.Mesh(ringGeo, accentMat);
      ring.rotation.x = Math.PI * 0.42;
      ring.rotation.y = 0.22;
      maybeOutline(ring, 0.04);
      nonHumanGroup.add(ring);

      // Floating planet hides legs nicely
      lLeg.hipJoint.visible = false;
      rLeg.hipJoint.visible = false;
      faceZBoost = 0.15;
    } else if (actorForm === "robot") {
      // Cute Retro Robot Box
      const boxGeo = track(new THREE.BoxGeometry(0.68, 0.64, 0.52));
      const box = new THREE.Mesh(boxGeo, bodyMat);
      box.castShadow = true;
      maybeOutline(box, 0.032);
      nonHumanGroup.add(box);

      const visorGeo = track(new THREE.BoxGeometry(0.56, 0.46, 0.06));
      const visorMat = makeMat("#161b29", 0.18, 0.2, isToon ? 0 : 0.7);
      const visor = new THREE.Mesh(visorGeo, visorMat);
      visor.position.set(0, 0.02, 0.245);
      nonHumanGroup.add(visor);

      const antStemGeo = track(new THREE.CylinderGeometry(0.018, 0.024, 0.22, 10));
      const antStem = new THREE.Mesh(antStemGeo, metalMat);
      antStem.position.set(0, 0.42, 0);
      nonHumanGroup.add(antStem);

      const antBulbGeo = track(new THREE.SphereGeometry(0.065, 14, 12));
      const antBulb = new THREE.Mesh(antBulbGeo, accentMat);
      antBulb.position.set(0, 0.55, 0);
      maybeOutline(antBulb, 0.05);
      nonHumanGroup.add(antBulb);

      leftEye.upperLid.material = visorMat;
      rightEye.upperLid.material = visorMat;
      leftEye.lowerLid.material = visorMat;
      rightEye.lowerLid.material = visorMat;
      faceZBoost = 0.04;
    } else if (actorForm === "cat") {
      // Cute Talking Cat Mascot
      const catGeo = track(new THREE.SphereGeometry(0.4, 28, 22));
      catGeo.scale(1.08, 0.96, 0.92);
      const cat = new THREE.Mesh(catGeo, bodyMat);
      cat.castShadow = true;
      maybeOutline(cat, 0.032);
      nonHumanGroup.add(cat);

      const earConeGeo = track(new THREE.ConeGeometry(0.15, 0.3, 4));
      const innerEarGeo = track(new THREE.ConeGeometry(0.09, 0.2, 4));
      for (const side of [-1, 1]) {
        const ear = new THREE.Mesh(earConeGeo, bodyMat);
        ear.position.set(side * 0.26, 0.35, 0.0);
        ear.rotation.z = -side * 0.32;
        ear.rotation.y = Math.PI * 0.25;
        maybeOutline(ear, 0.045);
        nonHumanGroup.add(ear);

        const inner = new THREE.Mesh(innerEarGeo, pinkMat);
        inner.position.set(side * 0.255, 0.33, 0.045);
        inner.rotation.z = -side * 0.32;
        inner.rotation.y = Math.PI * 0.25;
        nonHumanGroup.add(inner);

        // Whiskers
        for (let w = -1; w <= 1; w++) {
          const wGeo = track(new THREE.CylinderGeometry(0.006, 0.006, 0.2, 6));
          wGeo.rotateZ(Math.PI / 2);
          const wh = new THREE.Mesh(wGeo, hairMat);
          wh.position.set(side * 0.34, -0.02 + w * 0.042, 0.28);
          wh.rotation.z = side * w * 0.14;
          nonHumanGroup.add(wh);
        }
      }
      // Cute pink cat nose
      const cNoseGeo = track(new THREE.SphereGeometry(0.04, 12, 10));
      cNoseGeo.scale(1.25, 0.82, 0.8);
      const cNose = new THREE.Mesh(cNoseGeo, pinkMat);
      cNose.position.set(0, -0.01, 0.39);
      nonHumanGroup.add(cNose);

      // Curled cat tail behind
      const tailGeo = track(new THREE.TorusGeometry(0.22, 0.048, 10, 22, Math.PI * 1.15));
      const tail = new THREE.Mesh(tailGeo, accentMat);
      tail.position.set(0.24, -0.18, -0.34);
      tail.rotation.y = 0.6;
      maybeOutline(tail, 0.045);
      nonHumanGroup.add(tail);

      faceZBoost = 0.11;
    } else if (actorForm === "frog") {
      // Cute Talking Frog Mascot
      const frogGeo = track(new THREE.SphereGeometry(0.41, 28, 22));
      frogGeo.scale(1.16, 0.88, 0.94);
      const frog = new THREE.Mesh(frogGeo, bodyMat);
      frog.castShadow = true;
      maybeOutline(frog, 0.032);
      nonHumanGroup.add(frog);

      // Creamy frog belly patch
      const bellyGeo = track(new THREE.SphereGeometry(0.3, 20, 16));
      bellyGeo.scale(1.05, 0.82, 0.55);
      const belly = new THREE.Mesh(bellyGeo, accentMat);
      belly.position.set(0, -0.16, 0.24);
      nonHumanGroup.add(belly);

      // Iconic twin frog eye domes on crown
      const domeGeo = track(new THREE.SphereGeometry(0.15, 18, 14));
      for (const side of [-1, 1]) {
        const dome = new THREE.Mesh(domeGeo, bodyMat);
        dome.position.set(side * 0.2, 0.32, 0.15);
        maybeOutline(dome, 0.042);
        nonHumanGroup.add(dome);
      }
      faceZBoost = 0.11;
    } else if (actorForm === "duck") {
      // Cute Talking Duck / Chick Mascot
      const duckGeo = track(new THREE.SphereGeometry(0.4, 28, 22));
      duckGeo.scale(1.04, 1.0, 0.95);
      const duck = new THREE.Mesh(duckGeo, bodyMat);
      duck.castShadow = true;
      maybeOutline(duck, 0.032);
      nonHumanGroup.add(duck);

      // Feather tuft on crown
      const tuftGeo = track(new THREE.ConeGeometry(0.065, 0.19, 10));
      const t1 = new THREE.Mesh(tuftGeo, bodyMat);
      t1.position.set(-0.04, 0.45, 0);
      t1.rotation.z = 0.28;
      maybeOutline(t1, 0.05);
      nonHumanGroup.add(t1);
      const t2 = new THREE.Mesh(tuftGeo, accentMat);
      t2.position.set(0.05, 0.44, 0.02);
      t2.rotation.z = -0.35;
      maybeOutline(t2, 0.05);
      nonHumanGroup.add(t2);

      // Cute side wings
      const wingGeo = track(new THREE.SphereGeometry(0.16, 14, 12));
      wingGeo.scale(0.42, 0.9, 1.15);
      for (const side of [-1, 1]) {
        const wing = new THREE.Mesh(wingGeo, accentMat);
        wing.position.set(side * 0.42, -0.02, -0.02);
        wing.rotation.z = -side * 0.24;
        maybeOutline(wing, 0.045);
        nonHumanGroup.add(wing);
      }
      faceZBoost = 0.115;
    } else if (actorForm === "custom_png") {
      // Custom Uploaded Object Image Card with Live 3D Eyes & Mouth!
      const planeGeo = track(new THREE.PlaneGeometry(0.95, 0.95));
      const cardMat = track(
        new THREE.MeshBasicMaterial({
          color: palette.customObjectUrl ? "#ffffff" : palette.outfitMain,
          transparent: true,
          alphaTest: 0.08,
          side: THREE.DoubleSide,
        }),
      );
      if (palette.customObjectUrl) {
        const loader = new THREE.TextureLoader();
        loader.load(palette.customObjectUrl, (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace;
          cardMat.map = tex;
          cardMat.needsUpdate = true;
          disposables.push(tex);
        });
      }
      const card = new THREE.Mesh(planeGeo, cardMat);
      card.position.set(0, 0.02, 0.12);
      nonHumanGroup.add(card);
      faceZBoost = -0.04;
    }

    // Apply uniform faceZBoost / faceYShift to all facial assemblies so they sit crisply on front of the non-human character
    const faceNodes: THREE.Object3D[] = [
      leftEye.socket,
      rightEye.socket,
      browL.inner,
      browL.outer,
      browR.inner,
      browR.outer,
      jawGroup,
      cheekL,
      cheekR,
    ];
    for (const node of faceNodes) {
      node.position.z += faceZBoost;
      node.position.y += faceYShift;
    }
    // Enlarge eyes & mouth slightly for irresistible viral non-human expressiveness!
    leftEye.socket.scale.setScalar(1.24);
    rightEye.socket.scale.setScalar(1.24);
    jawGroup.scale.setScalar(1.18);
  }

  /* ------------------ PER-FRAME 52-BLENDSHAPE + BODY SOLVER ------------------ */
  const upperLidL = leftEye.upperLid;
  const upperLidR = rightEye.upperLid;
  const lowerLidL = leftEye.lowerLid;
  const lowerLidR = rightEye.lowerLid;
  const browInnerL = browL.inner;
  const browOuterL = browL.outer;
  const browInnerR = browR.inner;
  const browOuterR = browR.outer;

  const damp = (cur: number, target: number, lambda: number, dt: number) =>
    THREE.MathUtils.damp(cur, target, lambda, dt);

  const updateFromPerf = (
    perf: PerformanceFrame,
    ex: number,
    dt: number,
    partnerMode = false,
    actionPreset: ActionPreset = "live",
  ) => {
    const t = perf.time;
    const speed = 18;

    if (partnerMode) {
      // Reactive scene partner in Director Lot: mirrors mood gently, nods when user talks, blinks naturally
      const userSmile = (bsVal("mouthSmileLeft", 1) + bsVal("mouthSmileRight", 1)) * 0.5;
      const userShock = (bsVal("eyeWideLeft", 1) + bsVal("eyeWideRight", 1)) * 0.5;
      const userTalking = bsVal("jawOpen", 1);

      const pBlinkCycle = (t + 1.4) % 3.9;
      const pBlink = pBlinkCycle < 0.13 ? Math.sin((pBlinkCycle / 0.13) * Math.PI) : 0;

      head.rotation.y = damp(head.rotation.y, -0.35 + Math.sin(t * 0.8) * 0.08, 6, dt);
      head.rotation.x = damp(head.rotation.x, Math.sin(t * 3.8) * 0.08 * userTalking - userShock * 0.12, 8, dt);
      head.rotation.z = damp(head.rotation.z, Math.sin(t * 0.9) * 0.06, 6, dt);
      torso.rotation.y = damp(torso.rotation.y, -0.22 + Math.sin(t * 0.5) * 0.05, 5, dt);

      upperLidL.rotation.x = damp(upperLidL.rotation.x, -0.58 + pBlink * 0.92 - userShock * 0.25, 16, dt);
      upperLidR.rotation.x = damp(upperLidR.rotation.x, -0.58 + pBlink * 0.92 - userShock * 0.25, 16, dt);
      browInnerL.position.y = damp(browInnerL.position.y, 0.175 + userShock * 0.035 + userSmile * 0.012, 12, dt);
      browInnerR.position.y = damp(browInnerR.position.y, 0.175 + userShock * 0.035 + userSmile * 0.012, 12, dt);

      // Gentle smile/surprise reaction
      upperLipL.position.y = damp(upperLipL.position.y, 0.014 + userSmile * 0.025, 12, dt);
      upperLipR.position.y = damp(upperLipR.position.y, 0.014 + userSmile * 0.025, 12, dt);
      lowerLipCenter.position.y = damp(lowerLipCenter.position.y, -0.018 - userShock * 0.045, 12, dt);
      mouthCavity.scale.set(1.0 + userSmile * 0.2, 0.15 + userShock * 0.85, 0.45);
      teethUpper.visible = userSmile > 0.35 || userShock > 0.3;
      teethLower.visible = userShock > 0.35;
      tongue.visible = userShock > 0.45;

      // Relaxed listening arms
      lArm.shoulder.rotation.set(0.18, 0, 0.18);
      lArm.elbow.rotation.set(-0.55, 0, 0.15);
      rArm.shoulder.rotation.set(0.22 + userShock * 0.45, 0, -0.2);
      rArm.elbow.rotation.set(-0.6 - userShock * 0.4, 0, -0.15);
      return;
    }

    // Read full 52-blendshape signals
    const blinkL = bsVal("eyeBlinkLeft", 1.15);
    const blinkR = bsVal("eyeBlinkRight", 1.15);
    const wideL = bsVal("eyeWideLeft", ex);
    const wideR = bsVal("eyeWideRight", ex);
    const squintL = Math.max(bsVal("eyeSquintLeft", ex), bsVal("cheekSquintLeft", ex) * 0.8);
    const squintR = Math.max(bsVal("eyeSquintRight", ex), bsVal("cheekSquintRight", ex) * 0.8);

    const lookX = THREE.MathUtils.clamp(
      (bsVal("eyeLookOutLeft", 1) - bsVal("eyeLookInLeft", 1) + bsVal("eyeLookInRight", 1) - bsVal("eyeLookOutRight", 1)) * 0.65,
      -0.45,
      0.45,
    );
    const lookY = THREE.MathUtils.clamp(
      (bsVal("eyeLookUpLeft", 1) + bsVal("eyeLookUpRight", 1) - bsVal("eyeLookDownLeft", 1) - bsVal("eyeLookDownRight", 1)) * 0.5,
      -0.35,
      0.35,
    );

    const browInnerUp = bsVal("browInnerUp", ex);
    const browOuterUpL = bsVal("browOuterUpLeft", ex);
    const browOuterUpR = bsVal("browOuterUpRight", ex);
    const browDownL = bsVal("browDownLeft", ex);
    const browDownR = bsVal("browDownRight", ex);

    const jawOpen = bsVal("jawOpen", ex);
    const jawShift = (bsVal("jawRight", ex) - bsVal("jawLeft", ex)) * 0.038;
    const smileL = bsVal("mouthSmileLeft", ex);
    const smileR = bsVal("mouthSmileRight", ex);
    const frownL = bsVal("mouthFrownLeft", ex);
    const frownR = bsVal("mouthFrownRight", ex);
    const pucker = bsVal("mouthPucker", ex);
    const funnel = bsVal("mouthFunnel", ex);
    const stretchL = bsVal("mouthStretchLeft", ex);
    const stretchR = bsVal("mouthStretchRight", ex);
    const upperUpL = bsVal("mouthUpperUpLeft", ex);
    const upperUpR = bsVal("mouthUpperUpRight", ex);
    const cheekPuff = bsVal("cheekPuff", ex);
    const sneerL = bsVal("noseSneerLeft", ex);
    const sneerR = bsVal("noseSneerRight", ex);
    const tongueOut = bsVal("tongueOut", ex);

    // 1. Head & torso rotation with silky damping
    head.rotation.x = damp(head.rotation.x, perf.headPitch * 0.95, 14, dt);
    head.rotation.y = damp(head.rotation.y, perf.headYaw * 0.95, 14, dt);
    head.rotation.z = damp(head.rotation.z, perf.headRoll * 0.95, 14, dt);
    head.position.x = damp(head.position.x, perf.headX * 0.12, 10, dt);
    head.position.y = damp(head.position.y, 0.36 + perf.headY * 0.08, 10, dt);

    torso.rotation.z = damp(torso.rotation.z, perf.torsoRoll * 0.7, 10, dt);
    torso.rotation.y = damp(torso.rotation.y, perf.torsoYaw * 0.75, 10, dt);

    // 2. Eye gaze + articulated upper/lower lids
    leftEye.eyeball.rotation.y = damp(leftEye.eyeball.rotation.y, lookX, speed, dt);
    leftEye.eyeball.rotation.x = damp(leftEye.eyeball.rotation.x, -lookY, speed, dt);
    rightEye.eyeball.rotation.y = damp(rightEye.eyeball.rotation.y, lookX, speed, dt);
    rightEye.eyeball.rotation.x = damp(rightEye.eyeball.rotation.x, -lookY, speed, dt);

    upperLidL.rotation.x = damp(upperLidL.rotation.x, -0.58 + blinkL * 0.95 + squintL * 0.28 - wideL * 0.32, 24, dt);
    upperLidR.rotation.x = damp(upperLidR.rotation.x, -0.58 + blinkR * 0.95 + squintR * 0.28 - wideR * 0.32, 24, dt);
    lowerLidL.rotation.x = damp(lowerLidL.rotation.x, 0.46 - squintL * 0.32 - blinkL * 0.16 + wideL * 0.14, 22, dt);
    lowerLidR.rotation.x = damp(lowerLidR.rotation.x, 0.46 - squintR * 0.32 - blinkR * 0.16 + wideR * 0.14, 22, dt);

    // 3. Asymmetric 2-segment eyebrows (lets user do The Rock / FilmyMoji single eyebrow raise!)
    browInnerL.position.y = damp(browInnerL.position.y, 0.175 + browInnerUp * 0.042 - browDownL * 0.036, speed, dt);
    browInnerL.rotation.z = damp(browInnerL.rotation.z, browInnerUp * 0.28 - browDownL * 0.42, speed, dt);
    browOuterL.position.y = damp(browOuterL.position.y, 0.172 + browOuterUpL * 0.052 - browDownL * 0.025, speed, dt);
    browOuterL.rotation.z = damp(browOuterL.rotation.z, -browOuterUpL * 0.32 + browDownL * 0.22, speed, dt);

    browInnerR.position.y = damp(browInnerR.position.y, 0.175 + browInnerUp * 0.042 - browDownR * 0.036, speed, dt);
    browInnerR.rotation.z = damp(browInnerR.rotation.z, -browInnerUp * 0.28 + browDownR * 0.42, speed, dt);
    browOuterR.position.y = damp(browOuterR.position.y, 0.172 + browOuterUpR * 0.052 - browDownR * 0.025, speed, dt);
    browOuterR.rotation.z = damp(browOuterR.rotation.z, browOuterUpR * 0.32 - browDownR * 0.22, speed, dt);

    // 4. Puffable cheeks & sneering nose
    const cheekScaleL = 1 + cheekPuff * 0.42 + smileL * 0.12;
    const cheekScaleR = 1 + cheekPuff * 0.42 + smileR * 0.12;
    cheekL.scale.set(1.1 * cheekScaleL, 0.85 * (1 + cheekPuff * 0.3), 0.72 * (1 + cheekPuff * 0.55));
    cheekR.scale.set(1.1 * cheekScaleR, 0.85 * (1 + cheekPuff * 0.3), 0.72 * (1 + cheekPuff * 0.55));
    cheekL.position.y = damp(cheekL.position.y, -0.055 + squintL * 0.025 + smileL * 0.015, speed, dt);
    cheekR.position.y = damp(cheekR.position.y, -0.055 + squintR * 0.025 + smileR * 0.015, speed, dt);

    const sneer = (sneerL + sneerR) * 0.5;
    noseTip.position.y = damp(noseTip.position.y, sneer * 0.022, speed, dt);
    noseTip.scale.set(1 + sneer * 0.18, 1, 1);

    // 5. Crisp 1:1 Articulated 3D Lips, Jaw, Teeth & Tongue (fused with direct lipOpen & lipWidth)
    const lipSpeed = 34; // Ultra-snappy response for spoken syllables
    const mouthClose = bsVal("mouthClose", 1);
    const effectiveOpen = mouthClose > 0.5 && perf.lipOpen < 0.08
      ? 0
      : Math.min(1, Math.max(jawOpen, perf.lipOpen * Math.min(1.35, ex)));
    const widthScale = THREE.MathUtils.clamp(
      (perf.lipWidth || 1) * (1 - pucker * 0.32 - funnel * 0.18) + (smileL + smileR) * 0.15 + (stretchL + stretchR) * 0.1,
      0.55,
      1.42,
    );
    const openY = effectiveOpen * 0.105 + funnel * 0.02;

    jawGroup.position.x = damp(jawGroup.position.x, jawShift, lipSpeed, dt);

    upperLipCenter.position.y = damp(upperLipCenter.position.y, 0.02 + effectiveOpen * 0.016 + (upperUpL + upperUpR) * 0.02 + funnel * 0.014, lipSpeed, dt);
    upperLipCenter.position.z = damp(upperLipCenter.position.z, 0.025 + pucker * 0.036 + funnel * 0.024, lipSpeed, dt);
    upperLipCenter.scale.set(widthScale, 1 + pucker * 0.3, 1 + pucker * 0.25);

    upperLipL.position.set(
      damp(upperLipL.position.x, -0.056 * widthScale - smileL * 0.018, lipSpeed, dt),
      damp(upperLipL.position.y, 0.013 + smileL * 0.038 - frownL * 0.028 + upperUpL * 0.015, lipSpeed, dt),
      damp(upperLipL.position.z, 0.014 + pucker * 0.026, lipSpeed, dt),
    );
    upperLipL.rotation.z = damp(upperLipL.rotation.z, -smileL * 0.55 + frownL * 0.45, lipSpeed, dt);

    upperLipR.position.set(
      damp(upperLipR.position.x, 0.056 * widthScale + smileR * 0.018, lipSpeed, dt),
      damp(upperLipR.position.y, 0.013 + smileR * 0.038 - frownR * 0.028 + upperUpR * 0.015, lipSpeed, dt),
      damp(upperLipR.position.z, 0.014 + pucker * 0.026, lipSpeed, dt),
    );
    upperLipR.rotation.z = damp(upperLipR.rotation.z, smileR * 0.55 - frownR * 0.45, lipSpeed, dt);

    lowerLipCenter.position.y = damp(lowerLipCenter.position.y, -0.016 - openY, lipSpeed, dt);
    lowerLipCenter.position.z = damp(lowerLipCenter.position.z, 0.024 + pucker * 0.036 + funnel * 0.024, lipSpeed, dt);
    lowerLipCenter.scale.set(widthScale, 1 + pucker * 0.28, 1 + pucker * 0.25);

    lowerLipL.position.set(
      damp(lowerLipL.position.x, -0.054 * widthScale - smileL * 0.016, lipSpeed, dt),
      damp(lowerLipL.position.y, -0.01 - openY * 0.52 + smileL * 0.03 - frownL * 0.028, lipSpeed, dt),
      damp(lowerLipL.position.z, 0.013 + pucker * 0.024, lipSpeed, dt),
    );
    lowerLipL.rotation.z = damp(lowerLipL.rotation.z, -smileL * 0.4 + frownL * 0.35, lipSpeed, dt);

    lowerLipR.position.set(
      damp(lowerLipR.position.x, 0.054 * widthScale + smileR * 0.016, lipSpeed, dt),
      damp(lowerLipR.position.y, -0.01 - openY * 0.52 + smileR * 0.03 - frownR * 0.028, lipSpeed, dt),
      damp(lowerLipR.position.z, 0.013 + pucker * 0.024, lipSpeed, dt),
    );
    lowerLipR.rotation.z = damp(lowerLipR.rotation.z, smileR * 0.4 - frownR * 0.35, lipSpeed, dt);

    // Mouth cavity, teeth & tongue visibility/scale
    const mouthShow = Math.max(effectiveOpen, funnel * 0.55, (smileL + smileR) * 0.35);
    mouthCavity.visible = mouthShow > 0.045;
    mouthCavity.scale.set(
      Math.max(0.42, widthScale * 1.04),
      Math.max(0.12, 0.14 + openY * 11.8),
      0.48,
    );
    mouthCavity.position.y = -openY * 0.42;

    teethUpper.visible = mouthShow > 0.08;
    teethUpper.position.y = 0.014;
    teethUpper.scale.set(Math.max(0.6, widthScale), 1, 1);

    teethLower.visible = effectiveOpen > 0.12;
    teethLower.position.y = -0.012 - openY * 0.8;
    teethLower.scale.set(Math.max(0.58, widthScale), 1, 1);

    tongue.visible = effectiveOpen > 0.14 || tongueOut > 0.15;
    tongue.position.y = -0.016 - openY * 0.65;
    tongue.position.z = -0.004 + tongueOut * 0.065;

    // 6. Upper-body arm gestures + Full-body hips & legs + Action Presets (keeps live face/lips 100% intact!)
    let targetHipX = perf.hipX * 0.45;
    let targetHipY = 0.96 + perf.hipY * 0.35;
    let targetTorsoX = 0;
    let targetTorsoZ = perf.torsoRoll * 0.7;
    let targetTorsoY = perf.torsoYaw * 0.75;
    let targetLHipX = -perf.lHipPitch * 0.75;
    let targetLKneeX = perf.lKneeBend * 0.85;
    let targetRHipX = -perf.rHipPitch * 0.75;
    let targetRKneeX = perf.rKneeBend * 0.85;
    let targetLShX = -perf.lArmPitch * 0.85;
    let targetLShZ = -0.18 - Math.max(0, perf.lArmRoll) * 0.75;
    let targetLElX = -perf.lElbowBend * 0.95;
    let targetRShX = -perf.rArmPitch * 0.85;
    let targetRShZ = 0.18 - Math.min(0, perf.rArmRoll) * 0.75;
    let targetRElX = -perf.rElbowBend * 0.95;

    if (actionPreset === "walk") {
      const cyc = t * 5.4;
      const s = Math.sin(cyc);
      const c = Math.cos(cyc);
      targetHipX = s * 0.055;
      targetHipY = 0.95 + Math.abs(c) * 0.055;
      targetTorsoX = 0.07;
      targetTorsoY = -s * 0.14;
      targetTorsoZ = s * 0.04;
      targetLHipX = -s * 0.56;
      targetLKneeX = Math.max(0.06, c * 0.65 + 0.2);
      targetRHipX = s * 0.56;
      targetRKneeX = Math.max(0.06, -c * 0.65 + 0.2);
      targetLShX = s * 0.46;
      targetLShZ = -0.16;
      targetLElX = -0.45 - Math.max(0, -s) * 0.35;
      targetRShX = -s * 0.46;
      targetRShZ = 0.16;
      targetRElX = -0.45 - Math.max(0, s) * 0.35;
    } else if (actionPreset === "run") {
      const cyc = t * 9.8;
      const s = Math.sin(cyc);
      const c = Math.cos(cyc);
      targetHipX = s * 0.06;
      targetHipY = 0.92 + Math.abs(c) * 0.12;
      targetTorsoX = 0.22;
      targetTorsoY = -s * 0.24;
      targetLHipX = -s * 0.92;
      targetLKneeX = Math.max(0.14, c * 1.15 + 0.45);
      targetRHipX = s * 0.92;
      targetRKneeX = Math.max(0.14, -c * 1.15 + 0.45);
      targetLShX = s * 0.85;
      targetLShZ = -0.22;
      targetLElX = -1.25;
      targetRShX = -s * 0.85;
      targetRShZ = 0.22;
      targetRElX = -1.25;
    } else if (actionPreset === "wave") {
      targetHipY = 0.96 + Math.sin(t * 2.8) * 0.02;
      targetTorsoZ = -0.06 + Math.sin(t * 6.5) * 0.03;
      targetRShX = -2.15;
      targetRShZ = 0.55 + Math.sin(t * 8.5) * 0.26;
      targetRElX = -0.85 - Math.sin(t * 8.5) * 0.22;
      targetLShX = -0.12;
      targetLShZ = -0.2;
      targetLElX = -0.35;
    } else if (actionPreset === "dance") {
      const beat = t * 6.6;
      const groove = Math.sin(beat);
      const bounce = Math.abs(Math.sin(beat));
      targetHipX = groove * 0.14;
      targetHipY = 0.91 + bounce * 0.08;
      targetTorsoZ = -groove * 0.14;
      targetTorsoY = Math.cos(beat * 0.5) * 0.22;
      targetLHipX = -0.18 - Math.max(0, groove) * 0.25;
      targetLKneeX = 0.25 + (1 - bounce) * 0.35;
      targetRHipX = -0.18 - Math.max(0, -groove) * 0.25;
      targetRKneeX = 0.25 + (1 - bounce) * 0.35;
      targetLShX = -0.75 + Math.sin(beat) * 0.55;
      targetLShZ = -0.55 - Math.cos(beat) * 0.28;
      targetLElX = -1.15 + Math.cos(beat) * 0.3;
      targetRShX = -0.75 - Math.sin(beat) * 0.55;
      targetRShZ = 0.55 - Math.cos(beat) * 0.28;
      targetRElX = -1.15 - Math.cos(beat) * 0.3;
    } else if (actionPreset === "jump") {
      const cyc = (t * 1.45) % 1;
      const air = cyc > 0.25 && cyc < 0.82 ? Math.sin(((cyc - 0.25) / 0.57) * Math.PI) : 0;
      const crouch = cyc <= 0.25 ? Math.sin((cyc / 0.25) * Math.PI) : 0;
      targetHipY = 0.96 + air * 0.44 - crouch * 0.16;
      targetLHipX = -air * 0.52 - crouch * 0.45;
      targetLKneeX = air * 0.85 + crouch * 0.75;
      targetRHipX = -air * 0.42 - crouch * 0.45;
      targetRKneeX = air * 0.75 + crouch * 0.75;
      targetLShX = -air * 2.1 + crouch * 0.45;
      targetLShZ = -0.25 - air * 0.45;
      targetLElX = -0.45 - air * 0.35;
      targetRShX = -air * 2.1 + crouch * 0.45;
      targetRShZ = 0.25 + air * 0.45;
      targetRElX = -0.45 - air * 0.35;
    } else if (actionPreset === "hero") {
      const breath = Math.sin(t * 2.2) * 0.025;
      targetHipY = 0.92 + breath;
      targetTorsoY = -0.22;
      targetTorsoX = -0.05;
      targetLHipX = -0.22;
      targetLKneeX = 0.24;
      targetRHipX = 0.24;
      targetRKneeX = 0.16;
      targetRShX = -1.65 + breath * 2;
      targetRShZ = 0.45;
      targetRElX = -0.45;
      targetLShX = -0.35;
      targetLShZ = -0.38;
      targetLElX = -0.95;
    } else if (actionPreset === "sit") {
      targetHipY = 0.66;
      targetLHipX = -1.38;
      targetLKneeX = 1.38;
      targetRHipX = -1.38;
      targetRKneeX = 1.38;
    } else if (actionPreset === "explain") {
      const g1 = Math.sin(t * 4.2);
      const g2 = Math.cos(t * 3.1);
      targetTorsoY = g2 * 0.14;
      targetTorsoZ = g1 * 0.04;
      targetLShX = -0.58 + g1 * 0.26;
      targetLShZ = -0.32 - Math.max(0, g1) * 0.22;
      targetLElX = -1.05 + g2 * 0.22;
      targetRShX = -0.68 - g2 * 0.28;
      targetRShZ = 0.36 + Math.max(0, -g1) * 0.22;
      targetRElX = -1.12 - g1 * 0.2;
    } else if (actionPreset === "talk") {
      const s = Math.sin(t * 5.2);
      targetTorsoY = Math.sin(t * 2.1) * 0.1;
      targetRShX = -0.55 + s * 0.24;
      targetRShZ = 0.26;
      targetRElX = -1.02 + s * 0.18;
      targetLShX = -0.25 + Math.cos(t * 3.4) * 0.12;
      targetLShZ = -0.22;
      targetLElX = -0.62;
    } else if (actionPreset === "point") {
      targetTorsoY = 0.18;
      targetRShX = -1.48 + Math.sin(t * 3.5) * 0.06;
      targetRShZ = 0.22;
      targetRElX = -0.14;
      targetLShX = -0.18;
      targetLShZ = -0.22;
      targetLElX = -0.45;
    } else if (actionPreset === "namaste") {
      targetTorsoX = 0.14;
      targetLShX = -0.65;
      targetLShZ = 0.28;
      targetLElX = -1.45;
      targetRShX = -0.65;
      targetRShZ = -0.28;
      targetRElX = -1.45;
    } else if (actionPreset === "salute") {
      targetTorsoX = -0.04;
      targetRShX = -1.05;
      targetRShZ = 0.65;
      targetRElX = -1.78;
      targetLShX = -0.1;
      targetLShZ = -0.18;
      targetLElX = -0.18;
    } else if (actionPreset === "think") {
      targetTorsoX = 0.06;
      targetTorsoZ = -0.06;
      targetRShX = -0.95;
      targetRShZ = 0.24;
      targetRElX = -1.72;
      targetLShX = -0.22;
      targetLShZ = -0.28;
      targetLElX = -0.92;
    } else if (actionPreset === "clap") {
      const c = Math.sin(t * 11.5);
      targetHipY = 0.95 + Math.abs(c) * 0.025;
      targetLShX = -0.85;
      targetLShZ = 0.22 + c * 0.26;
      targetLElX = -1.05;
      targetRShX = -0.85;
      targetRShZ = -0.22 - c * 0.26;
      targetRElX = -1.05;
    } else if (actionPreset === "thumbsup") {
      targetTorsoZ = -0.06;
      targetRShX = -1.18 + Math.sin(t * 3.5) * 0.08;
      targetRShZ = 0.34;
      targetRElX = -0.88;
      targetLShX = -0.24;
      targetLShZ = -0.24;
      targetLElX = -0.52;
    } else if (actionPreset === "laugh") {
      const b = Math.sin(t * 12);
      targetHipY = 0.94 + Math.abs(b) * 0.04;
      targetTorsoX = -0.14 + b * 0.05;
      targetLShX = -0.45;
      targetLShZ = -0.32;
      targetLElX = -1.28;
      targetRShX = -0.45;
      targetRShZ = 0.32;
      targetRElX = -1.28;
    } else if (actionPreset === "shock") {
      targetHipY = 0.98 + Math.sin(t * 8) * 0.015;
      targetTorsoX = -0.12;
      targetLShX = -1.25;
      targetLShZ = -0.55;
      targetLElX = -1.45;
      targetRShX = -1.25;
      targetRShZ = 0.55;
      targetRElX = -1.45;
    } else if (actionPreset === "angry") {
      targetTorsoX = 0.16;
      targetTorsoY = Math.sin(t * 14) * 0.09;
      targetLShX = -0.32;
      targetLShZ = -0.58;
      targetLElX = -1.22;
      targetRShX = -0.32;
      targetRShZ = 0.58;
      targetRElX = -1.22;
    } else if (actionPreset === "sad") {
      targetHipY = 0.92;
      targetTorsoX = 0.22;
      targetLShX = 0.08;
      targetLShZ = -0.14;
      targetLElX = -0.24;
      targetRShX = 0.08;
      targetRShZ = 0.14;
      targetRElX = -0.24;
    } else if (actionPreset === "bhangra") {
      const b = t * 7.2;
      const s = Math.sin(b);
      targetHipY = 0.92 + Math.abs(s) * 0.12;
      targetTorsoZ = -s * 0.16;
      targetTorsoY = s * 0.24;
      targetLHipX = -Math.max(0, s) * 0.95;
      targetLKneeX = 0.35 + Math.max(0, s) * 0.85;
      targetRHipX = -Math.max(0, -s) * 0.95;
      targetRKneeX = 0.35 + Math.max(0, -s) * 0.85;
      targetLShX = -2.25 + s * 0.35;
      targetLShZ = -0.62;
      targetLElX = -0.55;
      targetRShX = -2.25 - s * 0.35;
      targetRShZ = 0.62;
      targetRElX = -0.55;
    } else if (actionPreset === "march") {
      const s = Math.sin(t * 6.2);
      targetHipY = 0.95 + Math.abs(s) * 0.05;
      targetLHipX = -Math.max(0, s) * 0.95;
      targetLKneeX = Math.max(0.1, s * 1.15);
      targetRHipX = -Math.max(0, -s) * 0.95;
      targetRKneeX = Math.max(0.1, -s * 1.15);
      targetLShX = s * 0.85;
      targetLElX = -0.65;
      targetRShX = -s * 0.85;
      targetRElX = -0.65;
    } else if (actionPreset === "kick") {
      const k = Math.max(0.15, Math.abs(Math.sin(t * 4.2)));
      targetHipY = 0.94;
      targetTorsoX = -k * 0.14;
      targetRHipX = -k * 1.38;
      targetRKneeX = 0.18;
      targetLHipX = 0.12;
      targetLKneeX = 0.15;
      targetLShX = -0.55;
      targetLShZ = -0.52;
      targetLElX = -1.1;
      targetRShX = -0.55;
      targetRShZ = 0.52;
      targetRElX = -1.1;
    } else if (actionPreset === "punch") {
      const p = Math.sin(t * 8.2);
      targetTorsoY = -p * 0.32;
      targetLShX = -0.45 - Math.max(0, p) * 1.15;
      targetLShZ = -0.22;
      targetLElX = -1.35 + Math.max(0, p) * 1.2;
      targetRShX = -0.45 - Math.max(0, -p) * 1.15;
      targetRShZ = 0.22;
      targetRElX = -1.35 + Math.max(0, -p) * 1.2;
      targetLHipX = -0.35;
      targetLKneeX = 0.45;
      targetRHipX = 0.38;
      targetRKneeX = 0.25;
    }

    torso.rotation.x = damp(torso.rotation.x, targetTorsoX, 10, dt);
    torso.rotation.z = damp(torso.rotation.z, targetTorsoZ, 10, dt);
    torso.rotation.y = damp(torso.rotation.y, targetTorsoY, 10, dt);

    hips.position.x = damp(hips.position.x, targetHipX, 10, dt);
    hips.position.y = damp(hips.position.y, targetHipY, 12, dt);

    lLeg.hipJoint.rotation.x = damp(lLeg.hipJoint.rotation.x, targetLHipX, 12, dt);
    lLeg.kneeJoint.rotation.x = damp(lLeg.kneeJoint.rotation.x, targetLKneeX, 12, dt);
    rLeg.hipJoint.rotation.x = damp(rLeg.hipJoint.rotation.x, targetRHipX, 12, dt);
    rLeg.kneeJoint.rotation.x = damp(rLeg.kneeJoint.rotation.x, targetRKneeX, 12, dt);

    lArm.shoulder.position.y = damp(lArm.shoulder.position.y, 0.24 + perf.shoulderLiftL * 0.08, 12, dt);
    rArm.shoulder.position.y = damp(rArm.shoulder.position.y, 0.24 + perf.shoulderLiftR * 0.08, 12, dt);

    lArm.shoulder.rotation.x = damp(lArm.shoulder.rotation.x, targetLShX, 12, dt);
    lArm.shoulder.rotation.z = damp(lArm.shoulder.rotation.z, targetLShZ, 12, dt);
    lArm.elbow.rotation.x = damp(lArm.elbow.rotation.x, targetLElX, 12, dt);
    lArm.elbow.rotation.z = damp(lArm.elbow.rotation.z, 0.22, 12, dt);

    rArm.shoulder.rotation.x = damp(rArm.shoulder.rotation.x, targetRShX, 12, dt);
    rArm.shoulder.rotation.z = damp(rArm.shoulder.rotation.z, targetRShZ, 12, dt);
    rArm.elbow.rotation.x = damp(rArm.elbow.rotation.x, targetRElX, 12, dt);
    rArm.elbow.rotation.z = damp(rArm.elbow.rotation.z, -0.22, 12, dt);

    if (capeMesh) {
      const moveBoost = actionPreset === "run" ? 0.45 : actionPreset === "walk" ? 0.22 : 0;
      capeMesh.rotation.x = 0.08 + moveBoost + Math.sin(t * (2.6 + moveBoost * 10)) * 0.08 + Math.abs(perf.torsoYaw) * 0.15;
      capeMesh.rotation.z = Math.sin(t * 1.9) * 0.04 - perf.torsoRoll * 0.6;
    }
  };

  return {
    root,
    torso,
    neck,
    head,
    eyeL: leftEye.socket,
    eyeR: rightEye.socket,
    upperLidL: leftEye.upperLid,
    upperLidR: rightEye.upperLid,
    lowerLidL: leftEye.lowerLid,
    lowerLidR: rightEye.lowerLid,
    browInnerL: browL.inner,
    browOuterL: browL.outer,
    browInnerR: browR.inner,
    browOuterR: browR.outer,
    cheekL,
    cheekR,
    noseTip,
    jawGroup,
    mouthCavity,
    upperLipCenter,
    upperLipL,
    upperLipR,
    lowerLipCenter,
    lowerLipL,
    lowerLipR,
    teethUpper,
    teethLower,
    tongue,
    lShoulder: lArm.shoulder,
    lElbow: lArm.elbow,
    rShoulder: rArm.shoulder,
    rElbow: rArm.elbow,
    cape: capeMesh,
    updateFromPerf,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
