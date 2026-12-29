import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CHARACTER_PRESETS, OUTFITS, SKIN_TONES } from './constants';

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

export interface CharacterColorConfig {
  skin: string;
  shirt: string;
  pants: string;
  hair: string;
  accent?: string;
  scale: number;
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

const CUSTOM_GLB_URLS = new Map<string, string>();
const GLTF_PROMISES = new Map<string, Promise<GLTF>>();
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
  const urls = new Set(Object.values(PRESET_TO_MODEL));
  urls.forEach((u) => {
    void loadGlb(u).catch(() => undefined);
  });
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
      modelUrl: customUrl,
      tintCloth: false,
    };
  }

  if (typeName.includes('~')) {
    const parts = typeName.split('~');
    const outfitIdx = Number(parts[1]) || 0;
    const skinIdx = Number(parts[2]) || 0;
    const outfitName = OUTFITS[outfitIdx] ?? 'Shirt';
    const c1 = parts[3] || '#3b82f6';
    const c2 = parts[4] || '#334155';
    const sizeIdx = Number(parts[5]) || 2;
    const scale = [0.7, 0.85, 1, 1.15, 1.32][sizeIdx] ?? 1;
    const skin = SKIN_TONES[skinIdx] ?? '#c08256';
    const isFemale = outfitName === 'Saree' || outfitName === 'Lehenga';
    const modelUrl =
      isFemale
        ? PRESET_TO_MODEL.Priya
        : outfitName === 'Suit'
          ? PRESET_TO_MODEL.Soldier
          : PRESET_TO_MODEL.Ravi;
    return {
      skin,
      shirt: c1,
      pants: c2,
      hair: '#1c1512',
      accent: c2,
      scale,
      longDress: isFemale,
      turban: outfitName === 'Kurta' || outfitName === 'Dhoti' || outfitName === 'Sherwani' || outfitName === 'Thobe' || outfitName === 'Agbada',
      mustache: outfitName === 'Kurta' || outfitName === 'Dhoti' || outfitName === 'Sherwani' || outfitName === 'Suit',
      glasses: outfitName === 'Suit',
      modelUrl,
      tintCloth: true,
    };
  }

  const preset = CHARACTER_PRESETS[typeName] ?? CHARACTER_PRESETS.Ravi;
  const modelUrl = PRESET_TO_MODEL[typeName] ?? PRESET_TO_MODEL.Ravi;
  return {
    skin: preset.skin,
    shirt: preset.shirt,
    pants: preset.pants,
    hair: preset.hair,
    accent: preset.accent,
    scale: preset.scale,
    longDress: preset.longDress,
    turban: typeName === 'Farmer' || typeName === 'Elder',
    mustache: typeName === 'Farmer' || typeName === 'Elder' || typeName === 'Uncle',
    glasses: typeName === 'Elder',
    modelUrl,
    tintCloth:
      modelUrl.endsWith('readyplayer.me.glb') ||
      modelUrl.endsWith('Xbot.glb') ||
      typeName === 'Aunty',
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

function addHeadAccessories(headBone: THREE.Object3D, cfg: CharacterColorConfig): void {
  headBone.updateMatrixWorld(true);
  const headScaleGuess = 1;

  if (cfg.turban) {
    const turban = new THREE.Group();
    const fabricMat = new THREE.MeshStandardMaterial({
      color: cfg.accent || '#e2e8f0',
      roughness: 0.82,
      metalness: 0.02,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.78,
      metalness: 0.02,
    });
    const baseTorus = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.048, 14, 28), fabricMat);
    baseTorus.rotation.x = Math.PI / 2 - 0.12;
    baseTorus.position.set(0, 0.125, -0.005);
    baseTorus.castShadow = true;
    turban.add(baseTorus);

    const wrap2 = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.042, 12, 24), bandMat);
    wrap2.rotation.x = Math.PI / 2 + 0.14;
    wrap2.rotation.y = 0.25;
    wrap2.position.set(0, 0.165, -0.008);
    wrap2.castShadow = true;
    turban.add(wrap2);

    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.095, 18, 14), fabricMat);
    crown.scale.set(1.06, 0.72, 1.08);
    crown.position.set(0, 0.175, -0.005);
    crown.castShadow = true;
    turban.add(crown);

    turban.scale.setScalar(headScaleGuess);
    headBone.add(turban);
  }

  if (cfg.glasses) {
    const gl = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.25,
      metalness: 0.85,
    });
    const lensMat = new THREE.MeshStandardMaterial({
      color: '#e0f2fe',
      roughness: 0.08,
      metalness: 0.15,
      transparent: true,
      opacity: 0.38,
    });
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0032, 10, 22), frameMat);
      ring.position.set(side * 0.032, 0.055, 0.105);
      gl.add(ring);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.02, 16), lensMat);
      lens.position.set(side * 0.032, 0.055, 0.105);
      gl.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.0035, 0.004), frameMat);
    bridge.position.set(0, 0.058, 0.107);
    gl.add(bridge);
    headBone.add(gl);
  }
}

function applyMaterialLook(root: THREE.Object3D, cfg: CharacterColorConfig): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = mats.map((orig) => {
      const m = orig.clone() as THREE.MeshStandardMaterial;
      m.envMapIntensity = 0.85;
      const matName = (m.name || '').toLowerCase();

      if (matName.includes('wolf3d_skin')) {
        if (cfg.tintCloth) {
          m.color.lerp(new THREE.Color(cfg.skin), 0.42);
          m.roughness = 0.56;
        }
      } else if (matName.includes('wolf3d_outfit_top')) {
        if (cfg.tintCloth) {
          m.map = null;
          m.color.set(cfg.shirt);
          m.roughness = 0.78;
          m.metalness = 0.03;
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
        // Hide the default sports glasses when character wears village turban unless Doctor/Glasses
        if (cfg.turban && !cfg.glasses) {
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
        m.color.lerp(new THREE.Color(cfg.shirt), 0.38);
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

function mountGlbRig(
  wrapperGroup: THREE.Group,
  gltfScene: THREE.Object3D,
  cfg: CharacterColorConfig,
  contactShadowTex: THREE.CanvasTexture,
): void {
  // Remove previous GLB if rebuilt
  const oldGlb = wrapperGroup.getObjectByName('__glbModelRoot');
  if (oldGlb) wrapperGroup.remove(oldGlb);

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

  // Estimate hips root-local unit-per-meter ratio for accurate vertical bounce/sit displacement
  let unitPerMeter = 1;
  if (hips) {
    const pParent = new THREE.Vector3();
    const pHips = new THREE.Vector3();
    hips.parent?.getWorldPosition(pParent);
    hips.getWorldPosition(pHips);
    const parentWorldScale = new THREE.Vector3();
    hips.parent?.getWorldScale(parentWorldScale);
    if (parentWorldScale.y > 1e-5) {
      unitPerMeter = 1 / parentWorldScale.y;
    }
  }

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
    unitPerMeter,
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

  // Ensure crisp contact shadow sits nicely under human shoes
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
  const cfg = resolveCharacterConfig(typeName);
  group.userData.r = createEmptyProxyRig(group);

  // Subtle soft contact shadow right away while GLB resolves (~instant after 1st load)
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
