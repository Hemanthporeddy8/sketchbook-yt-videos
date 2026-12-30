import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import {
  ANIMAL_PRESETS,
  BODY_BASES,
  CHARACTER_PRESETS,
  JEWELRY,
  OUTFITS,
  SKIN_TONES,
} from './constants';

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

export interface GlbBoneSlot {
  bone: THREE.Object3D;
  neutralLocalQuat: THREE.Quaternion;
  restLocalPos: THREE.Vector3;
}

export interface GlbMorphTargetBinding {
  mesh: THREE.Mesh;
  mouthOpenIdx?: number;
  mouthSmileIdx?: number;
  blinkLIdx?: number;
  blinkRIdx?: number;
}

export interface GlbSkeletonRig {
  modelRoot: THREE.Group;
  unitPerMeter: number;
  hips?: GlbBoneSlot;
  spine?: GlbBoneSlot;
  head?: GlbBoneSlot;
  aL?: GlbBoneSlot;
  aR?: GlbBoneSlot;
  eL?: GlbBoneSlot;
  eR?: GlbBoneSlot;
  lL?: GlbBoneSlot;
  lR?: GlbBoneSlot;
  kL?: GlbBoneSlot;
  kR?: GlbBoneSlot;
  morphs: GlbMorphTargetBinding[];
}

export interface AnimalClipRig {
  modelRoot: THREE.Group;
  mixer: THREE.AnimationMixer;
  idleAction?: THREE.AnimationAction;
  walkAction?: THREE.AnimationAction;
  runAction?: THREE.AnimationAction;
  hoverY: number;
  isBird: boolean;
}

export interface CharacterColorConfig {
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  accent?: string;
  scale: number;
  outfitName: string;
  patternIdx: number;
  jewelrySet: Set<string>;
  longDress?: boolean;
  turban?: boolean;
  mustache?: boolean;
  glasses?: boolean;
  modelUrl: string;
  tintCloth: boolean;
}

const DEFAULT_MODEL_BASE = '/models/';

const PRESET_TO_MODEL: Record<string, string> = {
  Ravi: `${DEFAULT_MODEL_BASE}readyplayer.me.glb`,
  Farmer: `${DEFAULT_MODEL_BASE}readyplayer.me.glb`,
  Elder: `${DEFAULT_MODEL_BASE}readyplayer.me.glb`,
  Uncle: `${DEFAULT_MODEL_BASE}readyplayer.me.glb`,
  Chintu: `${DEFAULT_MODEL_BASE}readyplayer.me.glb`,
  Priya: `${DEFAULT_MODEL_BASE}Michelle.glb`,
  Aunty: `${DEFAULT_MODEL_BASE}Michelle.glb`,
  Robo: `${DEFAULT_MODEL_BASE}Xbot.glb`,
  Soldier: `${DEFAULT_MODEL_BASE}Soldier.glb`,
};

const BODY_BASE_MODELS: Record<string, string> = {
  Male: `${DEFAULT_MODEL_BASE}readyplayer.me.glb`,
  Female: `${DEFAULT_MODEL_BASE}Michelle.glb`,
  Hero: `${DEFAULT_MODEL_BASE}Soldier.glb`,
  Cyber: `${DEFAULT_MODEL_BASE}Xbot.glb`,
};

const CUSTOM_GLB_URLS = new Map<string, string>();
const GLTF_PROMISES = new Map<string, Promise<GLTF>>();
const FABRIC_TEX_CACHE = new Map<string, THREE.CanvasTexture>();
const loader = new GLTFLoader();

export function registerCustomGlbModel(label: string, objectUrl: string): string {
  const safe = label.replace(/[~|]/g, '').trim() || 'CustomGLB';
  const typeKey = `GLB:${safe}`;
  CUSTOM_GLB_URLS.set(typeKey, objectUrl);
  return typeKey;
}

function loadGlb(url: string): Promise<GLTF> {
  let p = GLTF_PROMISES.get(url);
  if (!p) {
    p = loader.loadAsync(url);
    GLTF_PROMISES.set(url, p);
  }
  return p;
}

export function preloadDefaultModels(): void {
  const urls = new Set([
    ...Object.values(PRESET_TO_MODEL),
    ...Object.values(ANIMAL_PRESETS).map((a) => `${DEFAULT_MODEL_BASE}${a.model}`),
  ]);
  urls.forEach((u) => {
    void loadGlb(u).catch(() => undefined);
  });
}

function getFabricTexture(patternIdx: number, c1: string, c2: string, accent: string): THREE.CanvasTexture | null {
  if (patternIdx <= 0) return null;
  const key = `${patternIdx}|${c1}|${c2}|${accent}`;
  const cached = FABRIC_TEX_CACHE.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, 256, 256);

  if (patternIdx === 1) {
    // Rich Kanjeevaram / Kasavu Zari Gold Border + Silk Body
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, c1);
    grad.addColorStop(0.75, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, 202, 256, 54);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(0, 210, 256, 6);
    ctx.fillRect(0, 240, 256, 6);
  } else if (patternIdx === 2) {
    // Authentic South Indian Madras / Village Lungi Check
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = c2;
    for (let i = 0; i < 256; i += 32) {
      ctx.fillRect(i, 0, 12, 256);
      ctx.fillRect(0, i, 256, 12);
    }
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = accent;
    for (let i = 16; i < 256; i += 32) {
      ctx.fillRect(i, 0, 4, 256);
      ctx.fillRect(0, i, 256, 4);
    }
  } else if (patternIdx === 3) {
    // Pochampally Ikat diamond motif
    ctx.strokeStyle = c2;
    ctx.lineWidth = 4;
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 256; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x + 16, y + 2);
        ctx.lineTo(x + 30, y + 16);
        ctx.lineTo(x + 16, y + 30);
        ctx.lineTo(x + 2, y + 16);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = accent;
        ctx.fillRect(x + 13, y + 13, 6, 6);
      }
    }
  } else if (patternIdx === 4) {
    // Rajasthani / Gujarati Bandhani Tie-Dye rings
    for (let y = 16; y < 256; y += 32) {
      for (let x = y % 64 === 16 ? 16 : 32; x < 256; x += 32) {
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = c2;
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (patternIdx === 5) {
    // Banarasi Brocade gold floral dots & sheen
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, c1);
    grad.addColorStop(1, c2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#fbbf24';
    for (let y = 16; y < 256; y += 32) {
      for (let x = y % 64 === 16 ? 16 : 32; x < 256; x += 32) {
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else {
    // Handloom Khadi Stripes
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = c2;
    for (let x = 0; x < 256; x += 24) {
      ctx.fillRect(x, 0, 8, 256);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  FABRIC_TEX_CACHE.set(key, tex);
  return tex;
}

function resolveCharacterConfig(typeName: string): CharacterColorConfig {
  if (typeName.startsWith('GLB:')) {
    const customUrl = CUSTOM_GLB_URLS.get(typeName) ?? PRESET_TO_MODEL.Ravi;
    return {
      skin: '#c08256',
      shirt: '#3b82f6',
      pants: '#1e293b',
      hair: '#18131d',
      scale: 1,
      outfitName: 'Shirt',
      patternIdx: 0,
      jewelrySet: new Set(),
      modelUrl: customUrl,
      tintCloth: false,
    };
  }

  if (typeName.includes('~')) {
    // Format from InspectorPanel:
    // [nm, skinIdx, outfitIdx, c1, c2, jwDot, scale, bodyIdx?, patternIdx?, hairColor?]
    const parts = typeName.split('~');
    const skinIdx = Number(parts[1]) || 0;
    const outfitIdx = Number(parts[2]) || 0;
    const outfitName = OUTFITS[outfitIdx] ?? 'Casual Shirt';
    const c1 = parts[3] || '#3b82f6';
    const c2 = parts[4] || '#334155';
    const sizeIdx = Number(parts[5]) || 2;
    const jwIndices = (parts[5] || '')
      .split('.')
      .filter(Boolean)
      .map((s) => JEWELRY[Number(s)])
      .filter(Boolean);
    const jewelrySet = new Set(jwIndices);
    const rawScale = Number(parts[6]);
    const scale = Number.isFinite(rawScale) && rawScale > 0.3 && rawScale < 2.5 ? rawScale : 1;
    const bodyIdx = Number(parts[7]);
    const patternIdx = Number(parts[8]) || 0;
    const hair = parts[9] || '#1c1512';
    const skin = SKIN_TONES[skinIdx] ?? '#c08256';
    const isFemaleOutfit = /Saree|Lehenga|Anarkali|Salwar|Ghagra|Mekhela/i.test(outfitName);

    const baseKey = Number.isFinite(bodyIdx) && BODY_BASES[bodyIdx]
      ? BODY_BASES[bodyIdx]
      : isFemaleOutfit
        ? 'Female'
        : outfitName === 'Suit'
          ? 'Hero'
          : 'Male';

    void sizeIdx;
    return {
      skin,
      shirt: c1,
      pants: c2,
      hair,
      accent: '#f59e0b',
      scale,
      outfitName,
      patternIdx,
      jewelrySet,
      longDress: isFemaleOutfit,
      turban: jewelrySet.has('Turban') || /Dhoti|Lungi|Sherwani/i.test(outfitName),
      mustache: !isFemaleOutfit && /Kurta|Dhoti|Lungi|Sherwani|Pancha/i.test(outfitName),
      glasses: jewelrySet.has('Glasses'),
      modelUrl: BODY_BASE_MODELS[baseKey] ?? PRESET_TO_MODEL.Ravi,
      tintCloth: true,
    };
  }

  const preset = CHARACTER_PRESETS[typeName] ?? CHARACTER_PRESETS.Ravi;
  const modelUrl = PRESET_TO_MODEL[typeName] ?? PRESET_TO_MODEL.Ravi;
  const jewelrySet = new Set<string>();
  if (typeName === 'Farmer' || typeName === 'Elder') jewelrySet.add('Turban');
  if (typeName === 'Elder') jewelrySet.add('Glasses');
  if (typeName === 'Priya' || typeName === 'Aunty') {
    jewelrySet.add('Bindi');
    jewelrySet.add('Necklace');
  }

  return {
    skin: preset.skin,
    shirt: preset.shirt,
    pants: preset.pants,
    hair: preset.hair,
    accent: preset.accent,
    scale: preset.scale,
    outfitName: typeName === 'Farmer' ? 'Lungi & Shirt' : typeName === 'Elder' ? 'Angavastram & Pancha' : 'Casual Shirt',
    patternIdx: typeName === 'Farmer' ? 2 : typeName === 'Elder' ? 1 : 0,
    jewelrySet,
    longDress: preset.longDress,
    turban: typeName === 'Farmer' || typeName === 'Elder',
    mustache: typeName === 'Farmer' || typeName === 'Elder' || typeName === 'Uncle',
    glasses: typeName === 'Elder',
    modelUrl,
    tintCloth:
      modelUrl.endsWith('readyplayer.me.glb') ||
      modelUrl.endsWith('Xbot.glb') ||
      modelUrl.endsWith('Michelle.glb'),
  };
}

function createEmptyProxyRig(root: THREE.Group): CharacterRig {
  const makeDummy = () => new THREE.Group();
  const dummyMesh = new THREE.Mesh();
  const hips = makeDummy();
  hips.position.y = 1;
  root.add(hips);
  return {
    hips,
    head: makeDummy(),
    eyes: [dummyMesh, dummyMesh],
    brow: [dummyMesh, dummyMesh],
    mouth: dummyMesh,
    aL: makeDummy(),
    aR: makeDummy(),
    eL: makeDummy(),
    eR: makeDummy(),
    lL: makeDummy(),
    lR: makeDummy(),
    kL: makeDummy(),
    kR: makeDummy(),
  };
}

function findBone(root: THREE.Object3D, candidates: string[]): THREE.Object3D | undefined {
  const lowerCandidates = candidates.map((c) => c.toLowerCase());
  let exact: THREE.Object3D | undefined;
  let partial: THREE.Object3D | undefined;
  root.traverse((obj) => {
    if (exact) return;
    const raw = (obj.name || '').toLowerCase();
    const stripped = raw.replace(/^mixamorig[:_]?/, '');
    for (const cand of lowerCandidates) {
      if (raw === cand || stripped === cand) {
        exact = obj;
        return;
      }
      if (!partial && (stripped.endsWith(cand) || stripped.includes(cand))) {
        partial = obj;
      }
    }
  });
  return exact ?? partial;
}

/** Computes world-to-bone scale factor so accessory/dress dimensions stay consistent in meters across 0.01-scaled Mixamo vs 1.0 RPM bones. */
function getBoneUnitScale(bone: THREE.Object3D): number {
  bone.updateMatrixWorld(true);
  const ws = new THREE.Vector3();
  bone.getWorldScale(ws);
  return ws.y > 1e-5 ? 1 / ws.y : 1;
}

function addHeadAccessories(headBone: THREE.Object3D, cfg: CharacterColorConfig): void {
  const u = getBoneUnitScale(headBone);
  const group = new THREE.Group();
  group.scale.setScalar(u);

  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    roughness: 0.24,
    metalness: 0.88,
  });

  if (cfg.turban || cfg.jewelrySet.has('Turban')) {
    const fabricMat = new THREE.MeshStandardMaterial({
      color: cfg.accent || cfg.pants || '#e2e8f0',
      roughness: 0.82,
      metalness: 0.02,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.78,
      metalness: 0.02,
    });
    const baseTorus = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.046, 14, 28), fabricMat);
    baseTorus.rotation.x = Math.PI / 2 - 0.12;
    baseTorus.position.set(0, 0.125, -0.005);
    baseTorus.castShadow = true;
    group.add(baseTorus);

    const wrap2 = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.04, 12, 24), bandMat);
    wrap2.rotation.x = Math.PI / 2 + 0.14;
    wrap2.rotation.y = 0.25;
    wrap2.position.set(0, 0.165, -0.008);
    wrap2.castShadow = true;
    group.add(wrap2);

    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.095, 18, 14), fabricMat);
    crown.scale.set(1.06, 0.72, 1.08);
    crown.position.set(0, 0.175, -0.005);
    crown.castShadow = true;
    group.add(crown);
  }

  if (cfg.jewelrySet.has('Crown')) {
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.088, 0.045, 18), goldMat);
    band.position.set(0, 0.17, 0);
    group.add(band);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.052, 8), goldMat);
      tip.position.set(Math.sin(a) * 0.088, 0.21, Math.cos(a) * 0.088);
      group.add(tip);
    }
  }

  if (cfg.glasses || cfg.jewelrySet.has('Glasses')) {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.24, metalness: 0.85 });
    const lensMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.36,
    });
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0032, 10, 22), frameMat);
      ring.position.set(side * 0.032, 0.055, 0.105);
      group.add(ring);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), lensMat);
      lens.position.set(side * 0.032, 0.055, 0.105);
      group.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.0035, 0.004), frameMat);
    bridge.position.set(0, 0.058, 0.107);
    group.add(bridge);
  }

  if (cfg.jewelrySet.has('Jhumkas')) {
    for (const side of [-1, 1]) {
      const bell = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.028, 12), goldMat);
      bell.position.set(side * 0.085, 0.015, 0.01);
      group.add(bell);
    }
  }

  if (cfg.jewelrySet.has('Bindi')) {
    const bindiMat = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4, metalness: 0.1 });
    const bindi = new THREE.Mesh(new THREE.SphereGeometry(0.007, 10, 8), bindiMat);
    bindi.position.set(0, 0.082, 0.104);
    group.add(bindi);
  }

  if (cfg.jewelrySet.has('Maang tikka')) {
    const tikka = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), goldMat);
    tikka.position.set(0, 0.105, 0.098);
    group.add(tikka);
  }

  if (cfg.jewelrySet.has('Nose ring')) {
    const nath = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0022, 8, 16), goldMat);
    nath.position.set(-0.018, 0.025, 0.108);
    group.add(nath);
  }

  if (group.children.length > 0) {
    headBone.add(group);
  }
}

function addCustomDressAttachments(
  hipsBone: THREE.Object3D | undefined,
  spineBone: THREE.Object3D | undefined,
  foreArmL: THREE.Object3D | undefined,
  foreArmR: THREE.Object3D | undefined,
  cfg: CharacterColorConfig,
): void {
  const fabricTex = getFabricTexture(cfg.patternIdx, cfg.shirt, cfg.pants, cfg.accent || '#fbbf24');
  const primaryMat = new THREE.MeshStandardMaterial({
    color: fabricTex ? '#ffffff' : cfg.shirt,
    map: fabricTex,
    roughness: cfg.patternIdx === 5 ? 0.38 : 0.78,
    metalness: cfg.patternIdx === 5 ? 0.18 : 0.03,
    side: THREE.DoubleSide,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: cfg.pants,
    roughness: 0.75,
    metalness: 0.05,
    side: THREE.DoubleSide,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    roughness: 0.25,
    metalness: 0.85,
  });

  if (hipsBone) {
    const hu = getBoneUnitScale(hipsBone);
    const hipDress = new THREE.Group();
    hipDress.scale.setScalar(hu);

    if (/Saree|Half Saree|Lehenga|Anarkali|Ghagra|Mekhela/i.test(cfg.outfitName)) {
      // Layered traditional Indian skirt/pleat drape (tapered above stride knee so walking remains crisp)
      const isFlared = /Lehenga|Anarkali|Ghagra/i.test(cfg.outfitName);
      const skirt = new THREE.Mesh(
        new THREE.CylinderGeometry(0.175, isFlared ? 0.36 : 0.255, 0.52, 24, 1, true),
        primaryMat,
      );
      skirt.position.set(0, -0.24, 0.01);
      skirt.castShadow = true;
      skirt.receiveShadow = true;
      hipDress.add(skirt);

      // Gold Zari / Kasavu border band at hem & kamarbandh waist belt
      const hemBand = new THREE.Mesh(
        new THREE.CylinderGeometry(isFlared ? 0.335 : 0.245, isFlared ? 0.362 : 0.258, 0.065, 24, 1, true),
        goldMat,
      );
      hemBand.position.set(0, -0.47, 0.01);
      hipDress.add(hemBand);

      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.178, 0.019, 10, 24), goldMat);
      belt.rotation.x = Math.PI / 2;
      belt.position.set(0, 0.02, 0);
      hipDress.add(belt);
    } else if (/Salwar|Kurta|Sherwani|Nehru Jacket/i.test(cfg.outfitName)) {
      // Tailored Kurta / Kameez / Sherwani open-slit knee coat
      const coatLen = cfg.outfitName === 'Sherwani' ? 0.44 : cfg.outfitName === 'Nehru Jacket' ? 0.22 : 0.36;
      const tunic = new THREE.Mesh(
        new THREE.CylinderGeometry(0.182, 0.235, coatLen, 20, 1, true),
        primaryMat,
      );
      tunic.position.set(0, -coatLen * 0.46, 0.005);
      tunic.castShadow = true;
      hipDress.add(tunic);

      const sash = new THREE.Mesh(new THREE.TorusGeometry(0.182, 0.018, 10, 24), secondaryMat);
      sash.rotation.x = Math.PI / 2;
      sash.position.set(0, 0.02, 0);
      hipDress.add(sash);
    } else if (/Dhoti|Lungi|Pancha/i.test(cfg.outfitName)) {
      // Traditional Indian pleated Dhoti / Pancha / Village Lungi wrap with Kasavu border
      const mat = cfg.outfitName === 'Lungi & Shirt' ? secondaryMat : primaryMat;
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.178, 0.225, 0.46, 22, 1, true), mat);
      wrap.position.set(0, -0.22, 0);
      wrap.castShadow = true;
      hipDress.add(wrap);

      const kasavu = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.226, 0.045, 22, 1, true), goldMat);
      kasavu.position.set(0, -0.43, 0);
      hipDress.add(kasavu);
    }

    if (hipDress.children.length > 0) {
      hipsBone.add(hipDress);
    }
  }

  if (spineBone) {
    const su = getBoneUnitScale(spineBone);
    const spineDress = new THREE.Group();
    spineDress.scale.setScalar(su);

    if (/Saree|Half Saree|Mekhela|Lehenga|Ghagra|Salwar/i.test(cfg.outfitName)) {
      // Diagonal silk Pallu / Voni / Dupatta scarf hugging torso & left shoulder
      const dupattaMat = /Half Saree|Salwar|Lehenga/i.test(cfg.outfitName) ? secondaryMat : primaryMat;
      const pallu = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.14), dupattaMat);
      pallu.position.set(0.03, 0.14, 0.02);
      pallu.rotation.z = -0.58;
      pallu.castShadow = true;
      spineDress.add(pallu);
    } else if (cfg.outfitName === 'Angavastram & Pancha') {
      // Ceremonial silk Angavastram shoulder stole
      const stole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.56, 0.15), secondaryMat);
      stole.position.set(0.11, 0.15, 0.015);
      stole.rotation.z = -0.14;
      stole.castShadow = true;
      spineDress.add(stole);
    } else if (cfg.outfitName === 'Sherwani' || cfg.outfitName === 'Nehru Jacket' || cfg.outfitName === 'Suit') {
      // Front gold ethnic buttons / ceremonial placket & pocket square
      for (let i = 0; i < 4; i++) {
        const btn = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), goldMat);
        btn.position.set(0, 0.2 - i * 0.075, 0.132);
        spineDress.add(btn);
      }
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.04, 0.015), goldMat);
      pocket.position.set(0.085, 0.14, 0.125);
      spineDress.add(pocket);
    }

    if (cfg.jewelrySet.has('Necklace')) {
      const neck = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 10, 22), goldMat);
      neck.rotation.x = Math.PI / 2 - 0.15;
      neck.position.set(0, 0.25, 0.02);
      spineDress.add(neck);
    }

    if (spineDress.children.length > 0) {
      spineBone.add(spineDress);
    }
  }

  if (cfg.jewelrySet.has('Bangles')) {
    for (const fa of [foreArmL, foreArmR]) {
      if (!fa) continue;
      const fu = getBoneUnitScale(fa);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.009, 10, 18), goldMat);
      cuff.rotation.x = Math.PI / 2;
      cuff.scale.setScalar(fu);
      cuff.position.set(0, 0.19 * fu, 0);
      fa.add(cuff);
    }
  }
}

function applyMaterialLook(root: THREE.Object3D, cfg: CharacterColorConfig): void {
  const fabricTex = getFabricTexture(cfg.patternIdx, cfg.shirt, cfg.pants, cfg.accent || '#fbbf24');

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = mats.map((orig) => {
      const m = orig.clone() as THREE.MeshStandardMaterial;
      m.envMapIntensity = 0.88;
      const matName = (m.name || '').toLowerCase();

      if (matName.includes('wolf3d_skin')) {
        if (cfg.tintCloth) {
          m.color.lerp(new THREE.Color(cfg.skin), 0.48);
          m.roughness = 0.56;
        }
      } else if (matName.includes('wolf3d_outfit_top')) {
        if (cfg.tintCloth) {
          m.map = fabricTex ?? null;
          m.color.set(fabricTex ? '#ffffff' : cfg.shirt);
          m.roughness = cfg.patternIdx === 5 ? 0.38 : 0.78;
          m.metalness = cfg.patternIdx === 5 ? 0.18 : 0.03;
          m.needsUpdate = true;
        }
      } else if (matName.includes('wolf3d_outfit_bottom')) {
        if (cfg.tintCloth) {
          m.map = null;
          m.color.set(cfg.pants);
          m.roughness = 0.82;
          m.metalness = 0.02;
          m.needsUpdate = true;
        }
      } else if (matName.includes('wolf3d_outfit_footwear')) {
        m.roughness = 0.55;
      } else if (matName.includes('wolf3d_beard')) {
        if (cfg.hair) {
          m.map = null;
          m.color.set(cfg.hair);
          m.roughness = 0.88;
          m.needsUpdate = true;
        }
        if (!cfg.mustache && !cfg.turban) {
          mesh.visible = false;
        }
      } else if (matName.includes('wolf3d_headwear')) {
        // Hide the default fedora hat when wearing custom Turban or Crown (or female/saree outfits)
        if (
          cfg.turban ||
          cfg.jewelrySet.has('Turban') ||
          cfg.jewelrySet.has('Crown') ||
          (cfg.longDress && !cfg.glasses)
        ) {
          mesh.visible = false;
        }
      } else if (matName.includes('beta_highlimbs')) {
        m.color.set(cfg.shirt);
        m.roughness = 0.28;
        m.metalness = 0.78;
      } else if (matName.includes('beta_joints')) {
        m.color.set(cfg.accent || '#38bdf8');
        m.roughness = 0.22;
        m.metalness = 0.82;
        m.emissive.set(cfg.accent || '#0284c7');
        m.emissiveIntensity = 0.35;
      } else if (matName.includes('ch03_body') && cfg.tintCloth) {
        if (fabricTex) {
          m.map = fabricTex;
          m.color.set('#ffffff');
        } else {
          m.color.lerp(new THREE.Color(cfg.shirt), 0.45);
        }
        m.needsUpdate = true;
      }

      return m;
    });
    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });
}

function calibrateArmToNaturalHang(
  modelRoot: THREE.Object3D,
  upperArm: THREE.Object3D | undefined,
  childArm: THREE.Object3D | undefined,
  targetWorldDir: THREE.Vector3,
): void {
  if (!upperArm || !childArm) return;
  modelRoot.updateMatrixWorld(true);
  const pA = new THREE.Vector3();
  const pB = new THREE.Vector3();
  upperArm.getWorldPosition(pA);
  childArm.getWorldPosition(pB);
  const dir = pB.sub(pA);
  if (dir.lengthSq() < 1e-6) return;
  dir.normalize();

  const target = targetWorldDir.clone().normalize();
  const deltaWorld = new THREE.Quaternion().setFromUnitVectors(dir, target);

  const parentWorld = new THREE.Quaternion();
  upperArm.parent?.getWorldQuaternion(parentWorld);
  const curWorld = new THREE.Quaternion();
  upperArm.getWorldQuaternion(curWorld);

  const nextWorld = deltaWorld.multiply(curWorld);
  const nextLocal = parentWorld.invert().multiply(nextWorld);
  upperArm.quaternion.copy(nextLocal);
}

function makeSlot(bone?: THREE.Object3D): GlbBoneSlot | undefined {
  if (!bone) return undefined;
  return {
    bone,
    neutralLocalQuat: bone.quaternion.clone(),
    restLocalPos: bone.position.clone(),
  };
}

function addLoadingPlaceholder(wrapperGroup: THREE.Group, colorHex: string, scale = 1): void {
  const placeholder = new THREE.Group();
  placeholder.name = '__loadingPlaceholder';
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.65,
    metalness: 0.05,
    transparent: true,
    opacity: 0.85,
  });
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.72, 6, 12), mat);
  body.position.y = 1.05;
  body.userData.isHelper = true;
  placeholder.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), mat);
  head.position.y = 1.78;
  head.userData.isHelper = true;
  placeholder.add(head);
  placeholder.scale.setScalar(scale);
  wrapperGroup.add(placeholder);
}

function mountAnimalGlb(
  wrapperGroup: THREE.Group,
  gltf: GLTF,
  typeName: string,
  contactShadowTex: THREE.CanvasTexture,
): void {
  const preset = ANIMAL_PRESETS[typeName] ?? ANIMAL_PRESETS.Fox;
  const old = wrapperGroup.getObjectByName('__glbModelRoot');
  if (old) wrapperGroup.remove(old);
  const ph = wrapperGroup.getObjectByName('__loadingPlaceholder');
  if (ph) wrapperGroup.remove(ph);

  const cloned = SkeletonUtils.clone(gltf.scene);
  cloned.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = mats.map((m) => {
      const mat = m.clone() as THREE.MeshStandardMaterial;
      mat.envMapIntensity = 0.85;
      return mat;
    });
    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });

  const modelRoot = new THREE.Group();
  modelRoot.name = '__glbModelRoot';
  modelRoot.add(cloned);

  // Normalize animal bounds cleanly to preset.height
  modelRoot.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(modelRoot);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  const rawH = rawSize.y > 0.05 ? rawSize.y : 1;
  cloned.scale.multiplyScalar(preset.height / rawH);

  if (preset.facingMinusZ) {
    cloned.rotation.y += Math.PI;
  }

  modelRoot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(cloned);
  const center = new THREE.Vector3();
  box.getCenter(center);
  cloned.position.x -= center.x;
  cloned.position.z -= center.z;
  cloned.position.y -= box.min.y - preset.hoverY;

  const mixer = new THREE.AnimationMixer(cloned);
  const clips = gltf.animations || [];
  const findClip = (re: RegExp) => clips.find((c) => re.test(c.name));
  const idleClip = findClip(/survey|idle|stand/i) ?? clips[0];
  const walkClip = findClip(/walk|trot|fly|horse|parrot|flamingo|stork/i) ?? clips[0];
  const runClip = findClip(/run|gallop/i) ?? walkClip;

  const idleAction = idleClip ? mixer.clipAction(idleClip) : undefined;
  const walkAction = walkClip ? mixer.clipAction(walkClip) : undefined;
  const runAction = runClip ? mixer.clipAction(runClip) : undefined;
  idleAction?.play();

  wrapperGroup.userData.animalRig = {
    modelRoot,
    mixer,
    idleAction,
    walkAction,
    runAction,
    hoverY: preset.hoverY,
    isBird: preset.hoverY > 0.5,
  } satisfies AnimalClipRig;
  wrapperGroup.userData.headY = preset.hoverY + preset.height * preset.headFrac;

  const shadowScale = Math.max(1.2, rawSize.z * (preset.height / rawH) * 0.9);
  const oldShadow = wrapperGroup.getObjectByName('__contactShadow') as THREE.Mesh | undefined;
  if (oldShadow) {
    oldShadow.scale.setScalar(shadowScale / 1.48);
  } else {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(shadowScale, shadowScale),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: preset.hoverY > 0.5 ? 0.45 : 0.78,
      }),
    );
    shadow.name = '__contactShadow';
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    shadow.userData.isHelper = true;
    wrapperGroup.add(shadow);
  }

  wrapperGroup.add(modelRoot);
}

function mountGlbRig(
  wrapperGroup: THREE.Group,
  gltfScene: THREE.Object3D,
  cfg: CharacterColorConfig,
  contactShadowTex: THREE.CanvasTexture,
): void {
  const oldGlb = wrapperGroup.getObjectByName('__glbModelRoot');
  if (oldGlb) wrapperGroup.remove(oldGlb);
  const ph = wrapperGroup.getObjectByName('__loadingPlaceholder');
  if (ph) wrapperGroup.remove(ph);

  const cloned = SkeletonUtils.clone(gltfScene);
  applyMaterialLook(cloned, cfg);

  const modelRoot = new THREE.Group();
  modelRoot.name = '__glbModelRoot';
  modelRoot.add(cloned);

  // Measure world bounds & normalize to human cinematic scale (~2.08m * cfg.scale)
  modelRoot.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(modelRoot);
  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  const rawHeight = rawSize.y > 0.05 ? rawSize.y : 1.75;
  const targetHeight = 2.08 * cfg.scale;
  const normScale = targetHeight / rawHeight;
  cloned.scale.multiplyScalar(normScale);

  // Auto-detect -Z facing GLBs (e.g. Soldier.glb) using LeftArm vs RightArm X position
  modelRoot.updateMatrixWorld(true);
  const testLeftArm = findBone(cloned, ['LeftArm', 'LeftShoulder']);
  const testRightArm = findBone(cloned, ['RightArm', 'RightShoulder']);
  if (testLeftArm && testRightArm) {
    const pL = new THREE.Vector3();
    const pR = new THREE.Vector3();
    testLeftArm.getWorldPosition(pL);
    testRightArm.getWorldPosition(pR);
    if (pL.x < pR.x) {
      cloned.rotation.y += Math.PI;
    }
  }

  // Re-ground feet cleanly at y = 0, centered x = 0, z = 0
  modelRoot.updateMatrixWorld(true);
  const groundedBox = new THREE.Box3().setFromObject(cloned);
  const center = new THREE.Vector3();
  groundedBox.getCenter(center);
  cloned.position.x -= center.x;
  cloned.position.z -= center.z;
  cloned.position.y -= groundedBox.min.y;

  // Locate skeleton bones
  const hips = findBone(cloned, ['Hips', 'Pelvis']);
  const spine = findBone(cloned, ['Spine1', 'Spine2', 'Spine']);
  const head = findBone(cloned, ['Head']);
  const aL = findBone(cloned, ['LeftArm', 'LeftUpperArm']);
  const aR = findBone(cloned, ['RightArm', 'RightUpperArm']);
  const eL = findBone(cloned, ['LeftForeArm', 'LeftLowerArm']);
  const eR = findBone(cloned, ['RightForeArm', 'RightLowerArm']);
  const handL = findBone(cloned, ['LeftHand']);
  const handR = findBone(cloned, ['RightHand']);
  const lL = findBone(cloned, ['LeftUpLeg', 'LeftThigh']);
  const lR = findBone(cloned, ['RightUpLeg', 'RightThigh']);
  const kL = findBone(cloned, ['LeftLeg', 'LeftShin', 'LeftKnee']);
  const kR = findBone(cloned, ['RightLeg', 'RightShin', 'RightKnee']);

  // Relax T-pose / A-pose arms into natural relaxed standing stance
  calibrateArmToNaturalHang(modelRoot, aL, eL, new THREE.Vector3(0.22, -1, 0.04));
  calibrateArmToNaturalHang(modelRoot, aR, eR, new THREE.Vector3(-0.22, -1, 0.04));
  calibrateArmToNaturalHang(modelRoot, eL, handL, new THREE.Vector3(0.08, -1, 0.14));
  calibrateArmToNaturalHang(modelRoot, eR, handR, new THREE.Vector3(-0.08, -1, 0.14));
  modelRoot.updateMatrixWorld(true);

  if (head) {
    addHeadAccessories(head, cfg);
  }
  addCustomDressAttachments(hips, spine, eL, eR, cfg);

  // Collect facial morph targets (ReadyPlayerMe / ARKit / custom GLBs)
  const morphs: GlbMorphTargetBinding[] = [];
  cloned.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.morphTargetDictionary && m.morphTargetInfluences) {
      const dict = m.morphTargetDictionary;
      const binding: GlbMorphTargetBinding = {
        mesh: m,
        mouthOpenIdx: dict.mouthOpen ?? dict.jawOpen ?? dict.viseme_aa,
        mouthSmileIdx: dict.mouthSmile ?? dict.mouthSmileLeft,
        blinkLIdx: dict.eyeBlinkLeft ?? dict.eyesClosed,
        blinkRIdx: dict.eyeBlinkRight ?? dict.eyesClosed,
      };
      if (
        binding.mouthOpenIdx !== undefined ||
        binding.mouthSmileIdx !== undefined ||
        binding.blinkLIdx !== undefined
      ) {
        morphs.push(binding);
      }
    }
  });

  const glbRig: GlbSkeletonRig = {
    modelRoot,
    unitPerMeter: 1,
    hips: makeSlot(hips),
    spine: makeSlot(spine),
    head: makeSlot(head),
    aL: makeSlot(aL),
    aR: makeSlot(aR),
    eL: makeSlot(eL),
    eR: makeSlot(eR),
    lL: makeSlot(lL),
    lR: makeSlot(lR),
    kL: makeSlot(kL),
    kR: makeSlot(kR),
    morphs,
  };

  wrapperGroup.userData.glbRig = glbRig;
  wrapperGroup.userData.headY = targetHeight * 0.91;

  const existingShadow = wrapperGroup.getObjectByName('__contactShadow');
  if (!existingShadow) {
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48 * cfg.scale, 1.48 * cfg.scale),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.78,
      }),
    );
    shadow.name = '__contactShadow';
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    shadow.userData.isHelper = true;
    wrapperGroup.add(shadow);
  }

  wrapperGroup.add(modelRoot);
}

export function buildCharacterGroup(
  typeName: string,
  contactShadowTex: THREE.CanvasTexture,
  onReady?: () => void,
): THREE.Group {
  const group = new THREE.Group();
  const animalPreset = ANIMAL_PRESETS[typeName];
  group.userData.r = createEmptyProxyRig(group);

  if (animalPreset) {
    group.userData.headY = animalPreset.hoverY + animalPreset.height * animalPreset.headFrac;
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.48, 1.48),
      new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        depthWrite: false,
        opacity: animalPreset.hoverY > 0.5 ? 0.45 : 0.78,
      }),
    );
    shadow.name = '__contactShadow';
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.012;
    shadow.userData.isHelper = true;
    group.add(shadow);

    addLoadingPlaceholder(group, animalPreset.color, animalPreset.height / 2);

    void loadGlb(`${DEFAULT_MODEL_BASE}${animalPreset.model}`)
      .then((gltf) => {
        if (group.userData.disposed) return;
        mountAnimalGlb(group, gltf, typeName, contactShadowTex);
        onReady?.();
      })
      .catch((err) => console.warn('Animal GLB load failed for', typeName, err));
    return group;
  }

  const cfg = resolveCharacterConfig(typeName);
  group.userData.headY = 2.08 * cfg.scale * 0.91;

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.48 * cfg.scale, 1.48 * cfg.scale),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.78,
    }),
  );
  shadow.name = '__contactShadow';
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  shadow.userData.isHelper = true;
  group.add(shadow);

  addLoadingPlaceholder(group, cfg.shirt, cfg.scale);

  void loadGlb(cfg.modelUrl)
    .then((gltf) => {
      if (group.userData.disposed) return;
      mountGlbRig(group, gltf.scene, cfg, contactShadowTex);
      onReady?.();
    })
    .catch((err) => {
      console.warn('GLB character load failed for', typeName, err);
    });

  return group;
}
