import * as THREE from "three";
import type { Actor2D, Appearance, Species } from "../twod/types2d";
import type { ActorFrame } from "../twod/anim2d";
import { isAnimal } from "../twod/gen2d";

export interface Rig3DFlatHandle {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  lUpperArm: THREE.Group;
  lLowerArm: THREE.Group;
  rUpperArm: THREE.Group;
  rLowerArm: THREE.Group;
  lUpperLeg: THREE.Group;
  lLowerLeg: THREE.Group;
  rUpperLeg: THREE.Group;
  rLowerLeg: THREE.Group;
  lidL?: THREE.Mesh;
  lidR?: THREE.Mesh;
  pupilL?: THREE.Group;
  pupilR?: THREE.Group;
  browL?: THREE.Mesh;
  browR?: THREE.Mesh;
  mouth?: THREE.Mesh;
  teeth?: THREE.Mesh;
  // Animal joints
  body?: THREE.Group;
  tail?: THREE.Group;
  bLeg?: THREE.Group;
  bLeg2?: THREE.Group;
  fLeg?: THREE.Group;
  fLeg2?: THREE.Group;
  headTopOffset: number;
  dispose: () => void;
}

function makeMat(
  color: string,
  track: <T extends { dispose: () => void }>(r: T) => T,
  roughness = 0.65,
  metalness = 0.05,
): THREE.MeshStandardMaterial {
  return track(new THREE.MeshStandardMaterial({ color, roughness, metalness }));
}

function makePlaidTexture(baseHex: string, accentHex: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  for (let i = 0; i < 128; i += 32) {
    ctx.fillRect(i, 0, 4, 128);
    ctx.fillRect(0, i, 128, 4);
  }
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.28;
  for (let i = 16; i < 128; i += 32) {
    ctx.fillRect(i, 0, 6, 128);
    ctx.fillRect(0, i, 128, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function addHairMesh(
  head: THREE.Group,
  a: Appearance,
  hairMat: THREE.Material,
  accentMat: THREE.Material,
  track: <T extends { dispose: () => void }>(r: T) => T,
) {
  if (a.hairStyle === 0) return;
  const capGeo = track(new THREE.SphereGeometry(0.192, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.56));
  const cap = new THREE.Mesh(capGeo, hairMat);
  cap.position.set(0, 0.04, -0.015);
  cap.rotation.x = -0.35;
  cap.castShadow = true;
  head.add(cap);

  if (a.hairStyle === 2 || a.hairStyle === 9) {
    // Long / Bob back hair drape
    const backGeo = track(
      new THREE.CylinderGeometry(0.18, a.hairStyle === 2 ? 0.21 : 0.19, a.hairStyle === 2 ? 0.42 : 0.24, 16, 1, false, Math.PI * 0.55, Math.PI * 0.9),
    );
    const back = new THREE.Mesh(backGeo, hairMat);
    back.position.set(0, a.hairStyle === 2 ? -0.14 : -0.04, -0.03);
    back.castShadow = true;
    head.add(back);
  } else if (a.hairStyle === 3 || a.hairStyle === 10) {
    // Spiky / Mohawk
    const spikeGeo = track(new THREE.ConeGeometry(0.055, 0.16, 6));
    const xs = a.hairStyle === 10 ? [0] : [-0.09, 0, 0.09];
    for (const sx of xs) {
      const sp = new THREE.Mesh(spikeGeo, hairMat);
      sp.position.set(sx, 0.25, 0.02);
      sp.rotation.z = -sx * 2.2;
      head.add(sp);
    }
  } else if (a.hairStyle === 4 || a.hairStyle === 6) {
    // Bun or Ponytail
    const bunGeo = track(new THREE.SphereGeometry(0.088, 12, 10));
    const bun = new THREE.Mesh(bunGeo, hairMat);
    bun.position.set(0, a.hairStyle === 4 ? 0.24 : 0.06, a.hairStyle === 4 ? -0.05 : -0.2);
    head.add(bun);
    if (a.hairStyle === 6) {
      const tailGeo = track(new THREE.ConeGeometry(0.075, 0.26, 10));
      const tail = new THREE.Mesh(tailGeo, hairMat);
      tail.position.set(0, -0.08, -0.22);
      tail.rotation.x = Math.PI + 0.25;
      head.add(tail);
    }
  } else if (a.hairStyle === 5 || a.hairStyle === 7) {
    // Afro / Curly crown
    const puffGeo = track(new THREE.SphereGeometry(a.hairStyle === 5 ? 0.25 : 0.22, 16, 14));
    const puff = new THREE.Mesh(puffGeo, hairMat);
    puff.position.set(0, 0.08, -0.04);
    head.add(puff);
  }
  void accentMat;
}

function addHatMesh(
  head: THREE.Group,
  a: Appearance,
  accentMat: THREE.Material,
  track: <T extends { dispose: () => void }>(r: T) => T,
) {
  if (!a.hat) return;
  const hatMat = makeMat(a.hatColor || "#b91c1c", track, 0.78);
  const darkMat = makeMat("#111827", track, 0.65);
  const goldMat = makeMat("#facc15", track, 0.3, 0.7);

  if (a.hat === 1) {
    // Cap
    const dome = new THREE.Mesh(track(new THREE.SphereGeometry(0.198, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)), hatMat);
    dome.position.set(0, 0.05, 0);
    head.add(dome);
    const brim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.18, 0.18, 0.018, 14, 1, false, -0.9, 1.8)), hatMat);
    brim.position.set(0, 0.06, 0.14);
    head.add(brim);
  } else if (a.hat === 2) {
    const brim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.26, 0.26, 0.025, 20)), darkMat);
    brim.position.set(0, 0.17, 0);
    head.add(brim);
    const top = new THREE.Mesh(track(new THREE.CylinderGeometry(0.15, 0.16, 0.25, 20)), darkMat);
    top.position.set(0, 0.3, 0);
    head.add(top);
  } else if (a.hat === 3) {
    const crown = new THREE.Mesh(track(new THREE.CylinderGeometry(0.16, 0.14, 0.11, 8)), goldMat);
    crown.position.set(0, 0.22, 0);
    head.add(crown);
  } else if (a.hat === 4) {
    const beanie = new THREE.Mesh(track(new THREE.SphereGeometry(0.205, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55)), hatMat);
    beanie.position.set(0, 0.05, 0);
    head.add(beanie);
    const pom = new THREE.Mesh(track(new THREE.SphereGeometry(0.05, 10, 8)), accentMat);
    pom.position.set(0, 0.27, 0);
    head.add(pom);
  } else if (a.hat === 5) {
    const brim = new THREE.Mesh(track(new THREE.CylinderGeometry(0.32, 0.32, 0.025, 20)), hatMat);
    brim.position.set(0, 0.16, 0);
    head.add(brim);
    const crown = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.17, 0.18, 16)), hatMat);
    crown.position.set(0, 0.25, 0);
    head.add(crown);
  } else if (a.hat === 8) {
    // Village Farmer Wrapped Turban (Pagdi) with plaid cloth look!
    const turbTex = track(makePlaidTexture(a.hatColor || "#b91c1c", a.accentColor || "#ffffff"));
    const turbMat = track(new THREE.MeshStandardMaterial({ map: turbTex, roughness: 0.85 }));
    const ring1 = new THREE.Mesh(track(new THREE.TorusGeometry(0.17, 0.06, 12, 24)), turbMat);
    ring1.position.set(0, 0.13, 0);
    ring1.rotation.x = Math.PI * 0.45;
    ring1.castShadow = true;
    head.add(ring1);
    const ring2 = new THREE.Mesh(track(new THREE.TorusGeometry(0.145, 0.05, 10, 20)), turbMat);
    ring2.position.set(0, 0.175, -0.01);
    ring2.rotation.set(Math.PI * 0.44, 0.18, 0.2);
    head.add(ring2);
  } else {
    const wiz = new THREE.Mesh(track(new THREE.ConeGeometry(0.19, 0.36, 16)), hatMat);
    wiz.position.set(0, 0.28, 0);
    head.add(wiz);
  }
}

export function buildActor3DFlat(actor: Actor2D): Rig3DFlatHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };

  const root = new THREE.Group();
  const a = actor.app;

  if (isAnimal(actor.species)) {
    const sp: Species = actor.species;
    const bodyCol = a.skin || "#d97706";
    const bellyCol = a.hair || "#fef3c7";
    const bodyMat = makeMat(bodyCol, track, 0.78);
    const bellyMat = makeMat(bellyCol, track, 0.85);
    const darkMat = makeMat("#111827", track, 0.4);
    const whiteMat = makeMat("#ffffff", track, 0.25);
    const irisMat = makeMat(a.eyes || "#16a34a", track, 0.25);
    const collarMat = makeMat("#dc2626", track, 0.4);

    const body = new THREE.Group();
    body.position.set(0, 0.42, 0);
    root.add(body);

    const torsoGeo = track(new THREE.CapsuleGeometry(0.18, 0.4, 10, 14));
    torsoGeo.rotateZ(Math.PI / 2);
    const torsoMesh = new THREE.Mesh(torsoGeo, bodyMat);
    torsoMesh.castShadow = true;
    body.add(torsoMesh);

    const chest = new THREE.Mesh(track(new THREE.SphereGeometry(0.14, 12, 10)), bellyMat);
    chest.position.set(0.16, -0.04, 0);
    body.add(chest);

    if (sp === "dog" || sp === "cat") {
      const collar = new THREE.Mesh(track(new THREE.TorusGeometry(0.135, 0.025, 8, 18)), collarMat);
      collar.position.set(0.22, 0.06, 0);
      collar.rotation.y = Math.PI / 2;
      body.add(collar);
    }

    const head = new THREE.Group();
    head.position.set(0.3, 0.22, 0);
    body.add(head);

    const hMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.17, 16, 14)), bodyMat);
    hMesh.castShadow = true;
    head.add(hMesh);

    const snout = new THREE.Mesh(track(new THREE.SphereGeometry(0.085, 12, 10)), sp === "pig" ? makeMat("#f472b6", track) : bellyMat);
    snout.position.set(0.14, -0.03, 0);
    snout.scale.set(1.1, 0.85, 1.0);
    head.add(snout);

    const nose = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 8, 8)), sp === "cat" ? makeMat("#f472b6", track) : darkMat);
    nose.position.set(0.21, -0.01, 0);
    head.add(nose);

    const earGeo = sp === "rabbit" ? track(new THREE.CapsuleGeometry(0.032, 0.18, 6, 8)) : track(new THREE.ConeGeometry(0.055, 0.13, 6));
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, bodyMat);
      ear.position.set(-0.02, 0.16, s * 0.095);
      if (sp === "dog") ear.rotation.x = s * 2.5;
      head.add(ear);
    }

    const pupilL = new THREE.Group();
    const pupilR = new THREE.Group();
    const eyeWGeo = track(new THREE.SphereGeometry(0.042, 10, 10));
    const eyePGeo = track(new THREE.SphereGeometry(0.024, 8, 8));
    for (const [side, pg] of [[-1, pupilL], [1, pupilR]] as Array<[number, THREE.Group]>) {
      const ew = new THREE.Mesh(eyeWGeo, whiteMat);
      ew.position.set(0.125, 0.045, side * 0.072);
      head.add(ew);
      pg.position.set(0.155, 0.045, side * 0.072);
      pg.add(new THREE.Mesh(eyePGeo, irisMat));
      head.add(pg);
    }

    const tail = new THREE.Group();
    tail.position.set(-0.28, 0.06, 0);
    body.add(tail);
    const tMesh = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.03, 0.24, 6, 8)), bodyMat);
    tMesh.position.set(-0.08, 0.12, 0);
    tMesh.rotation.z = 0.7;
    tail.add(tMesh);

    const legGeo = track(new THREE.CapsuleGeometry(0.045, 0.24, 6, 10));
    const makeAnLeg = (lx: number, lz: number) => {
      const g = new THREE.Group();
      g.position.set(lx, 0.34, lz);
      const m = new THREE.Mesh(legGeo, bodyMat);
      m.position.set(0, -0.15, 0);
      m.castShadow = true;
      g.add(m);
      root.add(g);
      return g;
    };

    const bLeg = makeAnLeg(-0.2, 0.1);
    const bLeg2 = makeAnLeg(-0.2, -0.1);
    const fLeg = makeAnLeg(0.2, 0.1);
    const fLeg2 = makeAnLeg(0.2, -0.1);

    const dummy = new THREE.Group();
    return {
      root,
      hips: body,
      spine: body,
      head,
      body,
      tail,
      bLeg,
      bLeg2,
      fLeg,
      fLeg2,
      pupilL,
      pupilR,
      lUpperArm: dummy,
      lLowerArm: dummy,
      rUpperArm: dummy,
      rLowerArm: dummy,
      lUpperLeg: dummy,
      lLowerLeg: dummy,
      rUpperLeg: dummy,
      rLowerLeg: dummy,
      headTopOffset: 0.92,
      dispose: () => {
        for (const d of disposables) d.dispose();
      },
    };
  }

  /* ------------------ Realistic Stylized 3D Human Figure ------------------ */
  const bw = a.build || 1;
  const outfit = a.outfit ?? (a.dress ? 1 : 0);
  const isDress = [1, 2, 3, 6].includes(outfit);
  const primaryCol = a.outfitColor || a.dressColor || a.shirt || "#2563eb";
  const accentCol = a.accentColor || "#facc15";

  const skinMat = makeMat(a.skin || "#e3ab82", track, 0.52);
  const shirtMat = makeMat(isDress ? primaryCol : a.shirt || "#e05a3a", track, 0.72);
  const accentMat = makeMat(accentCol, track, 0.65);
  const hairMat = makeMat(a.hair || "#1b1b1f", track, 0.75);
  const shoeMat = makeMat(a.shoes || "#111827", track, 0.45);
  const soleMat = makeMat("#f8fafc", track, 0.5);
  const eyeWhiteMat = makeMat("#ffffff", track, 0.2);
  const irisMat = makeMat(a.eyes || "#2563eb", track, 0.22);
  const darkMat = makeMat("#09090b", track, 0.3);
  const mouthMat = makeMat("#68131a", track, 0.4);
  const teethMat = makeMat("#f8fafc", track, 0.25);

  // Lungi / Kurta / Dress patterned cloth or standard pants
  const usePlaid = outfit === 7 || a.bottomCut === 2;
  const pantsMat = usePlaid
    ? track(new THREE.MeshStandardMaterial({ map: track(makePlaidTexture(a.pants || "#0f766e", "#ffffff")), roughness: 0.85 }))
    : makeMat(isDress ? a.skin : a.pants || "#1f2937", track, 0.75);

  const hips = new THREE.Group();
  hips.position.set(0, 0.92, 0);
  root.add(hips);

  // Pelvis / Waist / Dress skirt / Lungi wrap
  if (isDress || outfit === 7) {
    const skirtGeo = track(new THREE.CylinderGeometry(0.18 * bw, outfit === 2 ? 0.42 * bw : 0.28 * bw, outfit === 2 || outfit === 6 || outfit === 7 ? 0.78 : 0.44, 18));
    const skirtMat = outfit === 7 ? pantsMat : shirtMat;
    const skirt = new THREE.Mesh(skirtGeo, skirtMat);
    skirt.position.set(0, outfit === 2 || outfit === 6 || outfit === 7 ? -0.36 : -0.18, 0);
    skirt.castShadow = true;
    hips.add(skirt);
  } else {
    const pelGeo = track(new THREE.CylinderGeometry(0.185 * bw, 0.175 * bw, 0.18, 16));
    pelGeo.scale(1.15, 1, 0.78);
    const pel = new THREE.Mesh(pelGeo, pantsMat);
    pel.position.set(0, -0.02, 0);
    pel.castShadow = true;
    hips.add(pel);
  }

  const buildLeg = (side: -1 | 1) => {
    const upper = new THREE.Group();
    upper.position.set(side * 0.11 * bw, -0.08, 0);
    hips.add(upper);

    const thighGeo = track(new THREE.CapsuleGeometry(0.072 * bw, 0.28, 8, 12));
    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.position.set(0, -0.2, 0);
    thigh.castShadow = true;
    upper.add(thigh);

    const lower = new THREE.Group();
    lower.position.set(0, -0.42, 0);
    upper.add(lower);

    const calfGeo = track(new THREE.CapsuleGeometry(0.058 * bw, 0.28, 8, 12));
    const calf = new THREE.Mesh(calfGeo, pantsMat);
    calf.position.set(0, -0.2, 0);
    calf.castShadow = true;
    lower.add(calf);

    // Detailed 3D Sneaker/Shoe + Sole grounded cleanly at Y = -0.42
    const shoeGeo = track(new THREE.CapsuleGeometry(0.056, 0.11, 8, 10));
    shoeGeo.rotateX(Math.PI / 2);
    const shoe = new THREE.Mesh(shoeGeo, shoeMat);
    shoe.position.set(0, -0.37, 0.04);
    shoe.castShadow = true;
    lower.add(shoe);

    const sole = new THREE.Mesh(track(new THREE.BoxGeometry(0.105, 0.025, 0.21)), soleMat);
    sole.position.set(0, -0.41, 0.04);
    lower.add(sole);

    return { upper, lower };
  };

  const lLeg = buildLeg(-1);
  const rLeg = buildLeg(1);

  const spine = new THREE.Group();
  spine.position.set(0, 0.04, 0);
  hips.add(spine);

  // Sculpted Anatomical Torso
  const torsoPts = [
    new THREE.Vector2(0.0, -0.04),
    new THREE.Vector2(0.18 * bw, -0.02),
    new THREE.Vector2(0.21 * bw, 0.16),
    new THREE.Vector2(0.255 * bw, 0.36),
    new THREE.Vector2(0.21 * bw, 0.45),
    new THREE.Vector2(0.09, 0.48),
    new THREE.Vector2(0.0, 0.48),
  ];
  const torsoGeo = track(new THREE.LatheGeometry(torsoPts, 20));
  torsoGeo.scale(1.08, 1, 0.72);
  const torsoMesh = new THREE.Mesh(torsoGeo, shirtMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  spine.add(torsoMesh);

  // Suit Tie / Neckwear on chest
  if (outfit === 4 || a.neckwear === 1) {
    const tie = new THREE.Mesh(track(new THREE.BoxGeometry(0.055, 0.3, 0.025)), accentMat);
    tie.position.set(0, 0.28, 0.165);
    spine.add(tie);
  } else if (a.neckwear === 3) {
    const scarf = new THREE.Mesh(track(new THREE.TorusGeometry(0.11, 0.036, 8, 16)), accentMat);
    scarf.position.set(0, 0.46, 0.01);
    scarf.rotation.x = Math.PI / 2;
    spine.add(scarf);
  }

  // Neck
  const neck = new THREE.Mesh(track(new THREE.CylinderGeometry(0.068, 0.076, 0.14, 12)), skinMat);
  neck.position.set(0, 0.52, 0.01);
  spine.add(neck);

  // Arms & Sculpted Hands
  const buildArm = (side: -1 | 1) => {
    const upper = new THREE.Group();
    upper.position.set(side * 0.275 * bw, 0.41, 0);
    spine.add(upper);

    const upGeo = track(new THREE.CapsuleGeometry(0.054 * bw, 0.2, 8, 10));
    const upMesh = new THREE.Mesh(upGeo, outfit === 2 ? skinMat : shirtMat);
    upMesh.position.set(0, -0.14, 0);
    upMesh.castShadow = true;
    upper.add(upMesh);

    const lower = new THREE.Group();
    lower.position.set(0, -0.29, 0);
    upper.add(lower);

    const loGeo = track(new THREE.CapsuleGeometry(0.044 * bw, 0.2, 8, 10));
    const loMesh = new THREE.Mesh(loGeo, skinMat);
    loMesh.position.set(0, -0.13, 0);
    loMesh.castShadow = true;
    lower.add(loMesh);

    const hand = new THREE.Mesh(track(new THREE.SphereGeometry(0.054, 10, 10)), skinMat);
    hand.position.set(0, -0.27, 0.01);
    hand.scale.set(0.85, 1.15, 0.95);
    lower.add(hand);

    return { upper, lower };
  };

  const lArm = buildArm(-1);
  const rArm = buildArm(1);

  // Head + Expressive 3D Face
  const head = new THREE.Group();
  head.position.set(0, 0.72, 0.02);
  spine.add(head);

  const craniumGeo = track(new THREE.SphereGeometry(0.185, 22, 18));
  craniumGeo.scale(0.94, 1.1, 0.98);
  const cranium = new THREE.Mesh(craniumGeo, skinMat);
  cranium.castShadow = true;
  head.add(cranium);

  // Ears
  const earGeo = track(new THREE.SphereGeometry(0.04, 10, 8));
  earGeo.scale(0.5, 1.0, 0.7);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(earGeo, skinMat);
    ear.position.set(side * 0.175, 0.0, -0.01);
    head.add(ear);
  }

  // Sculpted Nose
  const nose = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.02, 0.045, 6, 8)), skinMat);
  nose.position.set(0, -0.005, 0.18);
  nose.rotation.x = -0.28;
  head.add(nose);

  // Expressive Eyes with Iris + Catchlight + Blink Lids
  const pupilL = new THREE.Group();
  const pupilR = new THREE.Group();
  const lidGeo = track(new THREE.SphereGeometry(0.044, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52));
  const createEye = (side: -1 | 1, pGroup: THREE.Group) => {
    const sock = new THREE.Group();
    sock.position.set(side * 0.068, 0.042, 0.148);
    head.add(sock);

    const sclera = new THREE.Mesh(track(new THREE.SphereGeometry(0.04, 14, 12)), eyeWhiteMat);
    sock.add(sclera);

    pGroup.position.set(0, 0, 0.024);
    const iris = new THREE.Mesh(track(new THREE.SphereGeometry(0.022, 10, 10)), irisMat);
    pGroup.add(iris);
    const pup = new THREE.Mesh(track(new THREE.SphereGeometry(0.013, 8, 8)), darkMat);
    pup.position.set(0, 0, 0.012);
    pGroup.add(pup);
    const shine = new THREE.Mesh(track(new THREE.SphereGeometry(0.006, 6, 6)), eyeWhiteMat);
    shine.position.set(0.008, 0.008, 0.02);
    pGroup.add(shine);
    sock.add(pGroup);

    const lid = new THREE.Mesh(lidGeo, skinMat);
    lid.rotation.x = -0.7;
    sock.add(lid);
    return lid;
  };
  const lidL = createEye(-1, pupilL);
  const lidR = createEye(1, pupilR);

  // Brows
  const browGeo = track(new THREE.CapsuleGeometry(0.011, 0.052, 6, 8));
  browGeo.rotateZ(Math.PI / 2);
  const browL = new THREE.Mesh(browGeo, hairMat);
  browL.position.set(-0.068, 0.095, 0.165);
  head.add(browL);
  const browR = new THREE.Mesh(browGeo, hairMat);
  browR.position.set(0.068, 0.095, 0.165);
  head.add(browR);

  // Mustache / Beard
  if (a.beard) {
    const beardMat = makeMat(a.beardColor || a.hair || "#1b1b1f", track, 0.8);
    const beardMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.162, 14, 12, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44)), beardMat);
    beardMesh.position.set(0, -0.04, 0.028);
    head.add(beardMesh);
  }
  if (a.beard || a.hat === 8 || actor.name === "Ben" || actor.name === "Ramesh") {
    // Crisp expressive mustache
    const musMat = makeMat(a.beardColor || a.hair || "#1b1b1f", track, 0.8);
    const mus = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.013, 0.068, 6, 8)), musMat);
    mus.rotation.z = Math.PI / 2;
    mus.position.set(0, -0.045, 0.174);
    head.add(mus);
  }

  // Mouth + Teeth
  const mouth = new THREE.Mesh(track(new THREE.BoxGeometry(0.072, 0.018, 0.024)), mouthMat);
  mouth.position.set(0, -0.088, 0.165);
  head.add(mouth);

  const teeth = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.014, 0.018)), teethMat);
  teeth.position.set(0, -0.082, 0.17);
  teeth.visible = false;
  head.add(teeth);

  // Glasses
  if (a.glasses) {
    const frameMat = makeMat(a.glassesColor || "#111827", track, 0.35, 0.5);
    const ringGeo = track(new THREE.TorusGeometry(0.048, 0.007, 8, 18));
    for (const sx of [-0.068, 0.068]) {
      const f = new THREE.Mesh(ringGeo, frameMat);
      f.position.set(sx, 0.042, 0.185);
      head.add(f);
    }
    const br = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.008, 0.008)), frameMat);
    br.position.set(0, 0.045, 0.186);
    head.add(br);
  }

  addHairMesh(head, a, hairMat, accentMat, track);
  addHatMesh(head, a, accentMat, track);

  return {
    root,
    hips,
    spine,
    head,
    lUpperArm: lArm.upper,
    lLowerArm: lArm.lower,
    rUpperArm: rArm.upper,
    rLowerArm: rArm.lower,
    lUpperLeg: lLeg.upper,
    lLowerLeg: lLeg.lower,
    rUpperLeg: rLeg.upper,
    rLowerLeg: rLeg.lower,
    lidL,
    lidR,
    pupilL,
    pupilR,
    browL,
    browR,
    mouth,
    teeth,
    headTopOffset: 1.92,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function applyRig3DFlat(
  h: Rig3DFlatHandle,
  f: ActorFrame,
  worldX: number,
  worldY: number,
  scale: number,
  species: Species,
  actorRotDeg = 0,
) {
  h.root.visible = !f.hidden;
  if (f.hidden) return;

  h.root.position.set(worldX, worldY, 0);
  h.root.scale.setScalar(scale);

  if (isAnimal(species)) {
    h.root.rotation.set(0, f.facing === 1 ? 0.35 : Math.PI - 0.35, 0);
    const g = f.gait;
    const speed = f.speedMs;
    const ph = g * Math.PI * 2;
    const swing = speed > 0.18 ? Math.min(1, speed / 3.6) : 0;
    const s1 = Math.sin(ph) * 0.45 * swing;
    const s2 = Math.sin(ph + Math.PI) * 0.45 * swing;

    if (h.bLeg) h.bLeg.rotation.z = s2;
    if (h.bLeg2) h.bLeg2.rotation.z = s2 * 0.85;
    if (h.fLeg) h.fLeg.rotation.z = s1;
    if (h.fLeg2) h.fLeg2.rotation.z = s1 * 0.85;
    if (h.tail) h.tail.rotation.z = Math.sin(f.t * 4.5) * 0.32;
    if (h.body) h.body.position.y = 0.42 + (speed > 0.18 ? Math.abs(Math.sin(ph * 2)) * 0.02 : Math.sin(f.t * 1.5) * 0.008);
    return;
  }

  // Face slightly toward +Z camera for cinematic 3/4 depth!
  const targetYaw = f.facing === 1 ? 0.32 : -0.32;
  h.root.rotation.set(0, targetYaw, ((actorRotDeg + (f.rotation ?? 0)) * Math.PI) / 180);

  // Drive hips height bounce
  h.hips.position.y = 0.92 - (f.py / 170) * 0.9;

  // Map 2D bone angles into 3D rotation
  const a = f.angles;
  h.spine.rotation.z = -(a.spine ?? 0) * 0.65;
  h.head.rotation.z = -(a.head ?? 0) * 0.65;
  h.head.rotation.y = (f.face.lookX ?? 0) * 0.18;
  h.head.rotation.x = -(f.face.lookY ?? 0) * 0.14;

  // Legs swing in X (walk forward/back) + slight Z when posing sideways
  h.lUpperLeg.rotation.z = (a.lUpperLeg ?? 0) * 0.72 * f.facing;
  h.lLowerLeg.rotation.z = (a.lLowerLeg ?? 0) * 0.72 * f.facing;
  h.rUpperLeg.rotation.z = (a.rUpperLeg ?? 0) * 0.72 * f.facing;
  h.rLowerLeg.rotation.z = (a.rLowerLeg ?? 0) * 0.72 * f.facing;

  // Arms swing gracefully
  h.lUpperArm.rotation.z = -(a.lUpperArm ?? 0) * 0.8 - 0.08;
  h.lLowerArm.rotation.z = -(a.lLowerArm ?? 0) * 0.8;
  h.rUpperArm.rotation.z = (a.rUpperArm ?? 0) * 0.8 + 0.08;
  h.rLowerArm.rotation.z = (a.rLowerArm ?? 0) * 0.8;

  // Facial animation: blink, look, brows, talk jaw!
  const fc = f.face;
  if (h.lidL) h.lidL.rotation.x = -0.7 + (fc.blinkL ?? 0) * 1.15;
  if (h.lidR) h.lidR.rotation.x = -0.7 + (fc.blinkR ?? 0) * 1.15;
  const lkX = (fc.lookX ?? 0) * 0.012;
  const lkY = (fc.lookY ?? 0) * 0.012;
  if (h.pupilL) h.pupilL.position.set(lkX, lkY, 0.024);
  if (h.pupilR) h.pupilR.position.set(lkX, lkY, 0.024);

  const browLift = (fc.browUp ?? 0) * 0.018;
  const browTilt = (fc.angry ?? 0) * 0.35 - (fc.frown ?? 0) * 0.25;
  if (h.browL) {
    h.browL.position.y = 0.095 + browLift;
    h.browL.rotation.z = -browTilt;
  }
  if (h.browR) {
    h.browR.position.y = 0.095 + browLift;
    h.browR.rotation.z = browTilt;
  }

  const jaw = fc.talk ? Math.max(0.2, fc.jaw ?? 0) : fc.jaw ?? 0;
  if (h.mouth) {
    h.mouth.scale.y = 1 + jaw * 3.8 + (fc.wide ?? 0) * 1.2;
    h.mouth.scale.x = 1 + (fc.smile ?? 0) * 0.35 - (jaw > 0.4 ? 0.15 : 0);
  }
  if (h.teeth) {
    h.teeth.visible = jaw > 0.15 || (fc.smile ?? 0) > 0.4;
  }
}
