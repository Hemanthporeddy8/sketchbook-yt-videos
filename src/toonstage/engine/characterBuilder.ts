import * as THREE from 'three';
import { CHARACTER_PRESETS, OUTFITS, SKIN_TONES } from './constants';
import { addPart, getCartoonMaterial } from './propBuilder';

export interface CharacterRig {
  hips: THREE.Group;
  head: THREE.Group;
  eyes: THREE.Mesh[];
  brow: THREE.Mesh[];
  mouth: THREE.Mesh;
  aL: THREE.Group;
  aR: THREE.Group;
  eL: THREE.Group;
  eR: THREE.Group;
  lL: THREE.Group;
  lR: THREE.Group;
  kL: THREE.Group;
  kR: THREE.Group;
}

const GOLD = '#ffca28';

const TORSO_LATHE_GEO = (() => {
  const pts = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(0.24, 0.04),
    new THREE.Vector2(0.26, 0.25),
    new THREE.Vector2(0.32, 0.56),
    new THREE.Vector2(0.28, 0.72),
    new THREE.Vector2(0.14, 0.8),
    new THREE.Vector2(0, 0.8),
  ];
  const g = new THREE.LatheGeometry(pts, 18);
  g.scale(1.06, 1, 0.72);
  return g;
})();

function makeGroup(parent: THREE.Object3D, x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function addRing(
  parent: THREE.Object3D,
  radius: number,
  y: number,
  color: string,
  z = 0,
  tube = 0.032,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.TorusGeometry(radius, tube, 10, 26),
    getCartoonMaterial(color),
  );
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(0, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

export function resolveCharacterSpec(typeName: string): {
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  scale: number;
  longDress: boolean;
  outfitName: string;
  jewelrySet: Set<number>;
  isRobo: boolean;
} {
  if (!typeName.includes('~')) {
    const preset = CHARACTER_PRESETS[typeName] ?? CHARACTER_PRESETS.Ravi;
    return {
      skin: preset.skin,
      shirt: preset.shirt,
      pants: preset.pants,
      hair: preset.hair,
      scale: preset.scale,
      longDress: Boolean(preset.longDress),
      outfitName: typeName,
      jewelrySet: new Set(),
      isRobo: typeName === 'Robo',
    };
  }

  const [, skinIdx, outfitIdx, c1, c2, jwStr, sizeStr] = typeName.split('~');
  const outfitName = OUTFITS[Number(outfitIdx)] ?? 'Shirt';
  const jewelrySet = new Set<number>(
    (jwStr || '')
      .split('.')
      .filter((s) => s !== '')
      .map((s) => Number(s)),
  );
  return {
    skin: SKIN_TONES[Number(skinIdx)] ?? SKIN_TONES[1],
    shirt: c1 || '#ff9933',
    pants: c2 || '#8e24aa',
    hair: '#181216',
    scale: Number(sizeStr) || 1,
    longDress: ['Saree', 'Lehenga', 'Hanbok'].includes(outfitName),
    outfitName,
    jewelrySet,
    isRobo: false,
  };
}

export function buildCharacterGroup(
  typeName: string,
  contactShadowTex: THREE.CanvasTexture,
): THREE.Group {
  const spec = resolveCharacterSpec(typeName);
  const { skin, shirt, pants, hair, scale, longDress, outfitName, jewelrySet, isRobo } = spec;

  const root = new THREE.Group();
  const hips = makeGroup(root, 0, 1.0, 0);
  const rig: Partial<CharacterRig> = { hips };

  const skinShade = '#' + new THREE.Color(skin).multiplyScalar(0.84).getHexString();
  const blushColor = '#f28b82';

  // Sculpted Anatomical Torso + Collar + Neck (cached LatheGeometry for zero rebuild overhead)
  if (!isRobo) {
    const torsoMesh = new THREE.Mesh(
      TORSO_LATHE_GEO,
      getCartoonMaterial(shirt, { roughness: 0.76, metalness: 0.02 }),
    );
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    hips.add(torsoMesh);
    addPart(hips, 'ball', 0.54, 0.22, 0.4, 0, 0.02, 0, pants, 0, { roughness: 0.82, metalness: 0.02 });
    // Neck connecting torso to head
    addPart(hips, 'tube', 0.21, 0.22, 0.21, 0, 0.84, 0.01, skinShade, 0, { roughness: 0.65 });
  } else {
    addPart(hips, 'tube', 0.64, 0.82, 0.46, 0, 0.42, 0, shirt, 0, { roughness: 0.76, metalness: 0.55 });
    addPart(hips, 'ball', 0.62, 0.22, 0.44, 0, 0.78, 0, shirt, 0, { roughness: 0.76, metalness: 0.55 });
    addPart(hips, 'ball', 0.62, 0.24, 0.46, 0, 0.03, 0, pants, 0, { roughness: 0.8, metalness: 0.55 });
  }

  if (isRobo) {
    // Glowing chest core & antenna
    addPart(hips, 'box', 0.28, 0.24, 0.08, 0, 0.52, 0.23, '#38bdf8', 0, {
      roughness: 0.15,
      metalness: 0.1,
      emissive: '#38bdf8',
      emissiveIntensity: 0.8,
    });
  }

  if (longDress) {
    addPart(hips, 'cone', 0.98, 0.76, 0.78, 0, -0.04, 0, pants, 0, { roughness: 0.82, metalness: 0.04 });
    addRing(hips, 0.44, -0.38, GOLD, 0, 0.025);
  }

  // Head (sculpted natural movie proportions instead of oversized toy sphere)
  const head = makeGroup(hips, 0, 0.9, 0);
  rig.head = head;
  addPart(
    head,
    isRobo ? 'box' : 'ball',
    isRobo ? 0.86 : 0.58,
    isRobo ? 0.84 : 0.68,
    isRobo ? 0.82 : 0.58,
    0,
    0.34,
    0,
    skin,
    0,
    isRobo ? { roughness: 0.28, metalness: 0.7 } : { roughness: 0.56, metalness: 0.02 },
  );

  // Ears + inner shade
  if (isRobo) {
    [-0.46, 0.46].forEach((x) => addPart(head, 'tube', 0.12, 0.22, 0.18, x, 0.44, 0, '#515b70'));
    // Antenna
    addPart(head, 'tube', 0.05, 0.34, 0.05, 0, 1.0, 0, '#6b7280');
    addPart(head, 'ball', 0.14, 0.14, 0.14, 0, 1.2, 0, '#ef4444', 0, {
      roughness: 0.2,
      metalness: 0.1,
      emissive: '#ef4444',
      emissiveIntensity: 0.8,
    });
  } else {
    [-0.29, 0.29].forEach((x) => {
      addPart(head, 'ball', 0.09, 0.16, 0.11, x, 0.33, -0.02, skin);
      addPart(head, 'ball', 0.04, 0.08, 0.06, x * 1.05, 0.33, 0.0, skinShade);
    });
  }

  // Hair / helmet / farmer turban
  if (isRobo) {
    addPart(head, 'box', 0.9, 0.16, 0.86, 0, 0.84, -0.01, '#515b70');
  } else {
    addPart(head, 'ball', 0.62, 0.34, 0.6, 0, 0.56, -0.04, hair, 0, { roughness: 0.85, metalness: 0.02 });
    addPart(head, 'ball', 0.34, 0.16, 0.22, -0.1, 0.59, 0.17, hair, 0, { roughness: 0.85, metalness: 0.02 });
    if (longDress) {
      addPart(head, 'ball', 0.58, 0.72, 0.32, 0, 0.22, -0.22, hair, 0, { roughness: 0.85, metalness: 0.02 });
    }
    if (typeName === 'Farmer') {
      addRing(head, 0.27, 0.54, '#b91c1c', 0, 0.085);
      addRing(head, 0.24, 0.61, '#f8fafc', 0, 0.055);
    }
  }

  // Sculpted Nose
  addPart(head, 'tube', 0.075, 0.13, 0.09, 0, 0.32, 0.29, isRobo ? '#7f8da8' : skinShade);

  // Subtle realistic cheek warmth
  if (!isRobo) {
    [-0.16, 0.16].forEach((x) => {
      addPart(head, 'ball', 0.09, 0.05, 0.03, x, 0.26, 0.25, blushColor, 0, {
        roughness: 0.9,
        metalness: 0,
      });
    });
  }

  // Expressive Realistic Eyes with iris & catchlight
  rig.eyes = [-0.11, 0.11].map((x) => {
    const zPos = isRobo ? 0.36 : 0.25;
    const yPos = isRobo ? 0.48 : 0.39;
    addPart(head, 'ball', 0.13, 0.14, 0.07, x, yPos, zPos, '#ffffff', 0, {
      roughness: 0.15,
      metalness: 0,
    });
    const pupil = addPart(
      head,
      'ball',
      0.075,
      0.085,
      0.055,
      x,
      yPos,
      zPos + 0.032,
      isRobo ? '#38bdf8' : '#14131a',
      0,
      isRobo
        ? { roughness: 0.1, emissive: '#38bdf8', emissiveIntensity: 0.75 }
        : { roughness: 0.08, metalness: 0.1 },
    );
    addPart(pupil, 'ball', 0.32, 0.32, 0.32, 0.22, 0.24, 0.42, '#ffffff', 0, {
      roughness: 0.05,
      emissive: '#ffffff',
      emissiveIntensity: 0.5,
    });
    return pupil;
  });

  // Eyebrows & Mustache
  rig.brow = [-0.11, 0.11].map((x) =>
    addPart(head, 'box', 0.13, 0.032, 0.04, x, isRobo ? 0.65 : 0.49, isRobo ? 0.39 : 0.27, isRobo ? '#334155' : hair),
  );
  if (typeName === 'Farmer' || typeName === 'Elder' || typeName === 'Uncle') {
    addPart(head, 'tube', 0.16, 0.045, 0.05, 0, 0.24, 0.28, hair);
  }

  // Mouth
  rig.mouth = addPart(head, 'ball', 0.14, 0.045, 0.06, 0, isRobo ? 0.21 : 0.16, isRobo ? 0.38 : 0.26, isRobo ? '#38bdf8' : '#7a1f2b');

  // Arms & Legs with tapered realistic limbs & palm hands
  for (const [k, dir] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    const arm = makeGroup(hips, dir * 0.35, 0.7, 0);
    rig[`a${k}`] = arm;
    addPart(arm, 'ball', 0.17, 0.17, 0.17, 0, 0, 0, shirt);
    addPart(arm, 'tube', 0.15, 0.36, 0.15, 0, -0.18, 0, shirt);
    const elbow = makeGroup(arm, 0, -0.36, 0);
    rig[`e${k}`] = elbow;
    addPart(elbow, 'ball', 0.13, 0.13, 0.13, 0, 0, 0, skin);
    addPart(elbow, 'tube', 0.125, 0.34, 0.125, 0, -0.17, 0, skin);
    addPart(elbow, 'box', 0.11, 0.14, 0.13, 0, -0.37, 0.01, skin);

    const leg = makeGroup(hips, dir * 0.15, 0, 0);
    rig[`l${k}`] = leg;
    addPart(leg, 'tube', 0.2, 0.46, 0.2, 0, -0.23, 0, pants);
    const knee = makeGroup(leg, 0, -0.46, 0);
    rig[`k${k}`] = knee;
    addPart(knee, 'tube', 0.165, 0.44, 0.165, 0, -0.22, 0, pants);
    addPart(knee, 'box', 0.2, 0.1, 0.34, 0, -0.44, 0.07, '#2b201b', 0, { roughness: 0.72 });
    addPart(knee, 'box', 0.22, 0.035, 0.36, 0, -0.49, 0.07, '#e5e7eb', 0, { roughness: 0.85 });
  }

  // Cultural outfits for custom characters
  if (typeName.includes('~')) {
    const a = (s: 'box' | 'ball' | 'tube' | 'cone', w: number, hh: number, d: number, y: number, c: string, x = 0, z = 0) =>
      addPart(hips, s, w, hh, d, x, y, z, c);
    if (outfitName === 'Kurta' || outfitName === 'Sherwani') {
      a('cone', 0.88, 0.92, 0.72, -0.05, shirt);
      if (outfitName === 'Sherwani') {
        [0.7, 0.5, 0.3, 0.1].forEach((y) => a('ball', 0.07, 0.07, 0.07, y, GOLD, 0, 0.25));
      }
    }
    if (outfitName === 'Saree' || outfitName === 'Lehenga') {
      a('cone', outfitName === 'Lehenga' ? 1.52 : 1.02, 1.06, outfitName === 'Lehenga' ? 1.32 : 0.92, -0.45, pants);
      addRing(hips, outfitName === 'Lehenga' ? 0.69 : 0.47, -0.94, GOLD);
      if (outfitName === 'Saree') {
        const pallu = a('box', 0.26, 1.12, 0.08, 0.4, pants, 0, 0.26);
        pallu.rotation.z = -0.6;
      }
    }
    if (outfitName === 'Hanbok') {
      a('cone', 1.42, 1.44, 1.22, -0.25, pants);
      a('box', 0.1, 0.5, 0.06, 0.45, '#e53935', 0.1, 0.28);
    }
    if (outfitName === 'Thobe') a('tube', 0.7, 1.72, 0.54, -0.05, shirt);
    if (outfitName === 'Kimono') {
      a('tube', 0.68, 1.2, 0.52, -0.25, shirt);
      a('tube', 0.7, 0.22, 0.54, 0.12, pants);
      [rig.eL!, rig.eR!].forEach((e) => addPart(e, 'box', 0.3, 0.42, 0.2, 0, -0.18, 0, shirt));
    }
    if (outfitName === 'Agbada') a('box', 1.42, 1.12, 0.56, 0.25, shirt);
    if (outfitName === 'Dhoti') {
      [rig.lL!, rig.lR!].forEach((l) => addPart(l, 'ball', 0.42, 0.66, 0.42, 0, -0.3, 0, '#fff8e1'));
    }
    if (outfitName === 'Kilt') a('cone', 0.96, 0.6, 0.82, -0.15, pants);
    if (outfitName === 'Suit') {
      a('box', 0.12, 0.5, 0.05, 0.5, '#c62828', 0, 0.24);
      a('tube', 0.68, 0.3, 0.52, 0.05, pants);
    }

    // Jewelry & accessories
    if (jewelrySet.has(0)) {
      [-0.47, 0.47].forEach((x) => addPart(head, 'cone', 0.14, 0.2, 0.14, x, 0.24, 0, GOLD));
    }
    if (jewelrySet.has(1)) {
      addRing(hips, 0.25, 0.83, GOLD, 0.08, 0.028);
      addPart(hips, 'ball', 0.11, 0.13, 0.07, 0, 0.66, 0.3, GOLD);
    }
    if (jewelrySet.has(2)) {
      [rig.eL!, rig.eR!].forEach((e) => {
        addRing(e, 0.11, -0.28, GOLD, 0, 0.022);
        addRing(e, 0.11, -0.32, '#e53935', 0, 0.022);
      });
    }
    if (jewelrySet.has(3)) {
      addPart(head, 'box', 0.03, 0.22, 0.03, 0, 0.78, 0.4, GOLD);
      addPart(head, 'ball', 0.1, 0.1, 0.06, 0, 0.68, 0.42, '#e53935');
    }
    if (jewelrySet.has(4)) addPart(head, 'ball', 0.05, 0.05, 0.05, 0.08, 0.34, 0.49, GOLD);
    if (jewelrySet.has(5)) addPart(head, 'ball', 0.07, 0.07, 0.04, 0, 0.67, 0.4, '#d50000');
    if (jewelrySet.has(6)) addPart(head, 'ball', 1.02, 0.52, 0.96, 0, 0.86, 0, pants);
    if (jewelrySet.has(7)) addPart(head, 'tube', 0.54, 0.3, 0.54, 0, 1.06, 0, GOLD);
    if (jewelrySet.has(8)) {
      [-0.17, 0.17].forEach((x) => {
        const g = makeGroup(head, x, 0.48, 0.46);
        const rim = new THREE.Mesh(
          new THREE.TorusGeometry(0.125, 0.022, 8, 20),
          getCartoonMaterial('#141418'),
        );
        g.add(rim);
      });
      addPart(head, 'box', 0.1, 0.025, 0.025, 0, 0.48, 0.46, '#141418');
    }
  }

  // Contact shadow disc under feet
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.014;
  shadow.userData.isHelper = true;
  root.add(shadow);

  root.scale.setScalar(scale);
  root.userData.r = rig as CharacterRig;
  return root;
}
