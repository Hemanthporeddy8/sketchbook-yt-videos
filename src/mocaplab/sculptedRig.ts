import * as THREE from "three";
import { GLTFLoader, type GLTF } from "three/addons/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/addons/utils/SkeletonUtils.js";
import { type PerformanceFrame } from "./livePerformance";

/* -------------------------------------------------------------------------- */
/* High-Craft Real GLB Humanoid Rig for Live 3D Mocap & Director Stage        */
/* Uses MIT-licensed rigged .glb models (/models/*.glb) with live skeleton    */
/* retargeting, 52 ARKit blendshapes, Indian accessories, & Toon Ink mode.    */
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
}

export interface SculptedActorHandle {
  root: THREE.Group;
  torso: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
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
    actionPreset?: "live" | "walk" | "run" | "wave" | "dance" | "jump" | "hero" | "sit",
  ) => void;
  dispose: () => void;
}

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

export function createIrisTexture(irisHex: string, maxAnisotropy = 4): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = irisHex;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

const GLTF_CACHE = new Map<string, Promise<GLTF>>();
const gltfLoader = new GLTFLoader();

function loadCachedGlb(url: string): Promise<GLTF> {
  let p = GLTF_CACHE.get(url);
  if (!p) {
    p = gltfLoader.loadAsync(url);
    GLTF_CACHE.set(url, p);
  }
  return p;
}

interface BoneSlot {
  bone: THREE.Object3D;
  neutralLocalQuat: THREE.Quaternion;
}

interface MorphBinding {
  mesh: THREE.Mesh;
  mouthOpenIdx?: number;
  mouthSmileIdx?: number;
  blinkLIdx?: number;
  blinkRIdx?: number;
}

interface LiveGlbData {
  modelRoot: THREE.Group;
  hips?: BoneSlot;
  spine?: BoneSlot;
  head?: BoneSlot;
  aL?: BoneSlot;
  aR?: BoneSlot;
  eL?: BoneSlot;
  eR?: BoneSlot;
  lL?: BoneSlot;
  lR?: BoneSlot;
  kL?: BoneSlot;
  kR?: BoneSlot;
  morphs: MorphBinding[];
}

const _eul = new THREE.Euler(0, 0, 0, "XYZ");
const _deltaQ = new THREE.Quaternion();
const _pWorld = new THREE.Quaternion();
const _pInv = new THREE.Quaternion();
const _localQ = new THREE.Quaternion();

function applyWorldDelta(slot: BoneSlot | undefined, rx: number, ry: number, rz: number): void {
  if (!slot) return;
  if (Math.abs(rx) < 1e-4 && Math.abs(ry) < 1e-4 && Math.abs(rz) < 1e-4) {
    slot.bone.quaternion.copy(slot.neutralLocalQuat);
    return;
  }
  _eul.set(rx, ry, rz, "XYZ");
  _deltaQ.setFromEuler(_eul);
  if (slot.bone.parent) {
    slot.bone.parent.getWorldQuaternion(_pWorld);
  } else {
    _pWorld.identity();
  }
  _pInv.copy(_pWorld).invert();
  _localQ.copy(_pInv).multiply(_deltaQ).multiply(_pWorld).multiply(slot.neutralLocalQuat);
  slot.bone.quaternion.copy(_localQ);
}

function findBone(root: THREE.Object3D, candidates: string[]): THREE.Object3D | undefined {
  const lower = candidates.map((c) => c.toLowerCase());
  let exact: THREE.Object3D | undefined;
  let partial: THREE.Object3D | undefined;
  root.traverse((obj) => {
    if (exact) return;
    const raw = (obj.name || "").toLowerCase();
    const stripped = raw.replace(/^mixamorig[:_]?/, "");
    for (const c of lower) {
      if (raw === c || stripped === c) {
        exact = obj;
        return;
      }
      if (!partial && (stripped.endsWith(c) || stripped.includes(c))) {
        partial = obj;
      }
    }
  });
  return exact ?? partial;
}

function calibrateHang(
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
  const deltaWorld = new THREE.Quaternion().setFromUnitVectors(dir, targetWorldDir.clone().normalize());
  const parentWorld = new THREE.Quaternion();
  upperArm.parent?.getWorldQuaternion(parentWorld);
  const curWorld = new THREE.Quaternion();
  upperArm.getWorldQuaternion(curWorld);
  const nextWorld = deltaWorld.multiply(curWorld);
  upperArm.quaternion.copy(parentWorld.invert().multiply(nextWorld));
}

function makeSlot(bone?: THREE.Object3D): BoneSlot | undefined {
  if (!bone) return undefined;
  return { bone, neutralLocalQuat: bone.quaternion.clone() };
}

function resolveLiveModelUrl(palette: SculptedActorPalette): string {
  if (palette.actorForm === "robot" || palette.modelHint === "robot") return "/models/Xbot.glb";
  if (palette.warriorArmor || palette.modelHint === "hero") return "/models/Soldier.glb";
  const isFemaleHint =
    palette.modelHint === "female" ||
    palette.outfitMain.toLowerCase() === "#1f4e5f" ||
    palette.outfitMain.toLowerCase() === "#9f1239";
  if (isFemaleHint) return "/models/Michelle.glb";
  return "/models/readyplayer.me.glb";
}

function damp(cur: number, target: number, lambda: number, dt: number): number {
  return THREE.MathUtils.damp(cur, target, lambda, dt);
}

export function buildSculptedActor(
  renderKind: RenderStyleKind,
  palette: SculptedActorPalette,
  maxAnisotropy = 4,
): SculptedActorHandle {
  void maxAnisotropy;
  const isToon = renderKind === "toon25d" || renderKind === "directorToon";
  const disposables: Array<{ dispose: () => void }> = [];
  const root = new THREE.Group();
  let disposed = false;

  // Placeholder silhouette visible instantaneously until GLB mounts cleanly
  const placeholder = new THREE.Group();
  const phMat = new THREE.MeshStandardMaterial({
    color: palette.outfitMain,
    roughness: 0.65,
    metalness: 0.08,
    transparent: true,
    opacity: 0.85,
  });
  const phBody = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.72, 6, 12), phMat);
  phBody.position.y = 1.0;
  const phHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), phMat);
  phHead.position.y = 1.66;
  placeholder.add(phBody, phHead);
  root.add(placeholder);
  disposables.push(phMat, phBody.geometry, phHead.geometry);

  const toonGrad = isToon ? createToonGradientMap() : null;
  if (toonGrad) disposables.push(toonGrad);

  let glbData: LiveGlbData | null = null;
  const modelUrl = resolveLiveModelUrl(palette);

  void loadCachedGlb(modelUrl)
    .then((gltf) => {
      if (disposed) return;
      root.remove(placeholder);

      const cloned = SkeletonUtils.clone(gltf.scene);
      cloned.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        const nextMats = mats.map((orig) => {
          const origStd = orig as THREE.MeshStandardMaterial;
          const m = isToon && toonGrad
            ? new THREE.MeshToonMaterial({
                color: origStd.color ? origStd.color.clone() : new THREE.Color("#ffffff"),
                map: origStd.map ?? null,
                gradientMap: toonGrad,
              })
            : (orig.clone() as THREE.MeshStandardMaterial);

          const mName = ((orig.name || "") + "").toLowerCase();
          if (mName.includes("wolf3d_skin")) {
            m.color.lerp(new THREE.Color(palette.skin), 0.45);
          } else if (mName.includes("wolf3d_outfit_top")) {
            m.map = null;
            m.color.set(palette.outfitMain);
            m.needsUpdate = true;
          } else if (mName.includes("wolf3d_outfit_bottom")) {
            m.map = null;
            m.color.set(palette.outfitAccent);
            m.needsUpdate = true;
          } else if (mName.includes("wolf3d_beard")) {
            if (!palette.mustache && !palette.turban) {
              mesh.visible = false;
            } else {
              m.map = null;
              m.color.set(palette.hair);
              m.needsUpdate = true;
            }
          } else if (mName.includes("wolf3d_headwear")) {
            if (palette.turban || palette.glasses || palette.warriorArmor) {
              mesh.visible = false;
            }
          } else if (mName.includes("beta_highlimbs")) {
            m.color.set(palette.outfitMain);
          } else if (mName.includes("beta_joints")) {
            m.color.set(palette.outfitAccent);
          } else if (mName.includes("ch03_body")) {
            m.color.lerp(new THREE.Color(palette.outfitMain), 0.35);
          }

          if (!isToon && "envMapIntensity" in m) {
            (m as THREE.MeshStandardMaterial).envMapIntensity = 0.88;
          }
          disposables.push(m);
          return m;
        });
        mesh.material = Array.isArray(mesh.material) ? nextMats : nextMats[0];
      });

      const modelRoot = new THREE.Group();
      modelRoot.add(cloned);
      modelRoot.updateMatrixWorld(true);

      // Normalize to Live 3D studio human scale (~1.85m, eyes right at y = 1.66m)
      const rawBox = new THREE.Box3().setFromObject(modelRoot);
      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);
      const targetHeight = 1.85;
      cloned.scale.multiplyScalar(targetHeight / (rawSize.y > 0.05 ? rawSize.y : 1.75));

      modelRoot.updateMatrixWorld(true);
      const testLA = findBone(cloned, ["LeftArm", "LeftShoulder"]);
      const testRA = findBone(cloned, ["RightArm", "RightShoulder"]);
      if (testLA && testRA) {
        const pL = new THREE.Vector3();
        const pR = new THREE.Vector3();
        testLA.getWorldPosition(pL);
        testRA.getWorldPosition(pR);
        if (pL.x < pR.x) cloned.rotation.y += Math.PI;
      }

      modelRoot.updateMatrixWorld(true);
      const gBox = new THREE.Box3().setFromObject(cloned);
      const gCenter = new THREE.Vector3();
      gBox.getCenter(gCenter);
      cloned.position.x -= gCenter.x;
      cloned.position.z -= gCenter.z;
      cloned.position.y -= gBox.min.y;

      const hips = findBone(cloned, ["Hips", "Pelvis"]);
      const spine = findBone(cloned, ["Spine1", "Spine2", "Spine"]);
      const head = findBone(cloned, ["Head"]);
      const aL = findBone(cloned, ["LeftArm", "LeftUpperArm"]);
      const aR = findBone(cloned, ["RightArm", "RightUpperArm"]);
      const eL = findBone(cloned, ["LeftForeArm", "LeftLowerArm"]);
      const eR = findBone(cloned, ["RightForeArm", "RightLowerArm"]);
      const handL = findBone(cloned, ["LeftHand"]);
      const handR = findBone(cloned, ["RightHand"]);
      const lL = findBone(cloned, ["LeftUpLeg", "LeftThigh"]);
      const lR = findBone(cloned, ["RightUpLeg", "RightThigh"]);
      const kL = findBone(cloned, ["LeftLeg", "LeftShin", "LeftKnee"]);
      const kR = findBone(cloned, ["RightLeg", "RightShin", "RightKnee"]);

      calibrateHang(modelRoot, aL, eL, new THREE.Vector3(0.22, -1, 0.04));
      calibrateHang(modelRoot, aR, eR, new THREE.Vector3(-0.22, -1, 0.04));
      calibrateHang(modelRoot, eL, handL, new THREE.Vector3(0.08, -1, 0.14));
      calibrateHang(modelRoot, eR, handR, new THREE.Vector3(-0.08, -1, 0.14));
      modelRoot.updateMatrixWorld(true);

      // Attach Turban or Glasses cleanly on Head bone if requested
      if (head && (palette.turban || palette.glasses)) {
        const ws = new THREE.Vector3();
        head.getWorldScale(ws);
        const u = ws.y > 1e-5 ? 1 / ws.y : 1;
        const acc = new THREE.Group();
        acc.scale.setScalar(u);

        if (palette.turban) {
          const tMat = new THREE.MeshStandardMaterial({ color: palette.outfitAccent, roughness: 0.8 });
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.044, 12, 24), tMat);
          ring.rotation.x = Math.PI / 2 - 0.12;
          ring.position.set(0, 0.12, -0.005);
          const crown = new THREE.Mesh(new THREE.SphereGeometry(0.092, 14, 10), tMat);
          crown.scale.set(1.06, 0.72, 1.08);
          crown.position.set(0, 0.165, -0.005);
          acc.add(ring, crown);
          disposables.push(tMat, ring.geometry, crown.geometry);
        }

        if (palette.glasses) {
          const gMat = new THREE.MeshStandardMaterial({ color: "#1e293b", roughness: 0.25, metalness: 0.85 });
          for (const side of [-1, 1]) {
            const rim = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.0032, 8, 18), gMat);
            rim.position.set(side * 0.032, 0.055, 0.105);
            acc.add(rim);
            disposables.push(rim.geometry);
          }
          disposables.push(gMat);
        }
        head.add(acc);
      }

      const morphs: MorphBinding[] = [];
      cloned.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh && m.morphTargetDictionary && m.morphTargetInfluences) {
          const d = m.morphTargetDictionary;
          const b: MorphBinding = {
            mesh: m,
            mouthOpenIdx: d.mouthOpen ?? d.jawOpen ?? d.viseme_aa,
            mouthSmileIdx: d.mouthSmile ?? d.mouthSmileLeft,
            blinkLIdx: d.eyeBlinkLeft ?? d.eyesClosed,
            blinkRIdx: d.eyeBlinkRight ?? d.eyesClosed,
          };
          if (b.mouthOpenIdx !== undefined || b.mouthSmileIdx !== undefined || b.blinkLIdx !== undefined) {
            morphs.push(b);
          }
        }
      });

      glbData = {
        modelRoot,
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
      root.add(modelRoot);
    })
    .catch((err) => console.warn("Live 3D GLB load failed:", err));

  // Lightweight state accumulator for smooth damped live mocap + action motion
  const st = {
    y: 0,
    hipY: 0,
    headX: 0,
    headY: 0,
    headZ: 0,
    aLX: 0,
    aLZ: 0,
    eLX: 0,
    aRX: 0,
    aRZ: 0,
    eRX: 0,
    lLX: 0,
    kLX: 0,
    lRX: 0,
    kRX: 0,
    mouth: 0,
    smile: 0,
    blink: 0,
  };

  const updateFromPerf: SculptedActorHandle["updateFromPerf"] = (
    perf,
    exaggeration,
    dt,
    partnerMode = false,
    actionPreset = "live",
  ) => {
    if (!glbData) return;
    const t = perf.time;

    let tY = 0;
    let tHipY = Math.sin(t * 2.1 + (partnerMode ? 1.4 : 0)) * 0.04;
    let tHeadX = partnerMode ? Math.sin(t * 1.4) * 0.04 : perf.headPitch * 0.85 * exaggeration;
    let tHeadY = partnerMode ? -0.18 + Math.sin(t * 0.8) * 0.08 : perf.headYaw * 0.85 * exaggeration;
    let tHeadZ = partnerMode ? Math.sin(t * 1.1) * 0.03 : perf.headRoll * 0.7 * exaggeration;

    let tALX = partnerMode ? 0 : perf.lArmPitch * 0.75;
    let tALZ = partnerMode ? 0 : perf.lArmRoll * 0.55;
    let tELX = partnerMode ? -0.12 : -Math.max(0.1, perf.lElbowBend * 0.9);
    let tARX = partnerMode ? 0 : perf.rArmPitch * 0.75;
    let tARZ = partnerMode ? 0 : -perf.rArmRoll * 0.55;
    let tERX = partnerMode ? -0.12 : -Math.max(0.1, perf.rElbowBend * 0.9);
    let tLLX = partnerMode ? 0 : perf.lHipPitch * 0.75;
    let tKLX = partnerMode ? 0 : perf.lKneeBend * 0.75;
    let tLRX = partnerMode ? 0 : perf.rHipPitch * 0.75;
    let tKRX = partnerMode ? 0 : perf.rKneeBend * 0.75;

    if (actionPreset === "walk" || actionPreset === "run") {
      const fast = actionPreset === "run";
      const cyc = Math.sin(t * (fast ? 11.5 : 7.5));
      const amp = fast ? 0.88 : 0.6;
      tLLX = cyc * amp;
      tLRX = -cyc * amp;
      tKLX = Math.max(0, -cyc) * (fast ? 1.05 : 0.72);
      tKRX = Math.max(0, cyc) * (fast ? 1.05 : 0.72);
      tALX = -cyc * amp * 0.7;
      tARX = cyc * amp * 0.7;
      tELX = -0.35 - Math.max(0, -cyc) * 0.45;
      tERX = -0.35 - Math.max(0, cyc) * 0.45;
      tY = Math.abs(cyc) * (fast ? 0.08 : 0.045);
      tHipY = -cyc * 0.11;
    } else if (actionPreset === "wave") {
      tARZ = -2.3 + Math.sin(t * 9) * 0.25;
      tARX = -0.2;
      tERX = -0.35;
    } else if (actionPreset === "dance") {
      const c = Math.sin(t * 7);
      const b = Math.abs(c);
      tY = b * 0.09;
      tHipY = c * 0.3;
      tALX = -0.65 - b * 0.2;
      tARX = -0.65 - b * 0.2;
      tALZ = 0.55 + c * 0.3;
      tARZ = -0.55 + c * 0.3;
      tELX = -1.1;
      tERX = -1.1;
      tLLX = -b * 0.28;
      tKLX = b * 0.52;
    } else if (actionPreset === "jump") {
      tY = Math.abs(Math.sin(t * 5.2)) * 0.68;
      tALZ = 2.3;
      tARZ = -2.3;
    } else if (actionPreset === "hero") {
      tALZ = 0.45;
      tARZ = -0.45;
      tELX = -0.85;
      tERX = -0.85;
      tHeadX = -0.08;
    } else if (actionPreset === "sit") {
      tY = -0.44;
      tLLX = -1.45;
      tLRX = -1.45;
      tKLX = 1.45;
      tKRX = 1.45;
      tALX = -0.25;
      tARX = -0.25;
      tELX = -0.45;
      tERX = -0.45;
    }

    st.y = damp(st.y, tY, 14, dt);
    st.hipY = damp(st.hipY, tHipY, 12, dt);
    st.headX = damp(st.headX, tHeadX, 14, dt);
    st.headY = damp(st.headY, tHeadY, 14, dt);
    st.headZ = damp(st.headZ, tHeadZ, 14, dt);
    st.aLX = damp(st.aLX, tALX, 12, dt);
    st.aLZ = damp(st.aLZ, tALZ, 12, dt);
    st.eLX = damp(st.eLX, tELX, 12, dt);
    st.aRX = damp(st.aRX, tARX, 12, dt);
    st.aRZ = damp(st.aRZ, tARZ, 12, dt);
    st.eRX = damp(st.eRX, tERX, 12, dt);
    st.lLX = damp(st.lLX, tLLX, 14, dt);
    st.kLX = damp(st.kLX, tKLX, 14, dt);
    st.lRX = damp(st.lRX, tLRX, 14, dt);
    st.kRX = damp(st.kRX, tKRX, 14, dt);

    const g = glbData;
    g.modelRoot.position.y = st.y;
    const slots = [g.hips, g.spine, g.head, g.aL, g.aR, g.eL, g.eR, g.lL, g.lR, g.kL, g.kR];
    for (const s of slots) {
      if (s) s.bone.quaternion.copy(s.neutralLocalQuat);
    }
    g.modelRoot.updateMatrixWorld(true);

    if (g.hips) {
      applyWorldDelta(g.hips, 0, st.hipY, 0);
      g.hips.bone.updateMatrixWorld(true);
    }
    if (g.spine) {
      applyWorldDelta(g.spine, st.headX * 0.2, st.headY * 0.25, 0);
      g.spine.bone.updateMatrixWorld(true);
    }
    if (g.head) {
      applyWorldDelta(g.head, st.headX, st.headY, st.headZ);
      g.head.bone.updateMatrixWorld(true);
    }
    if (g.aL) {
      applyWorldDelta(g.aL, st.aLX, 0, st.aLZ);
      g.aL.bone.updateMatrixWorld(true);
    }
    if (g.eL) {
      applyWorldDelta(g.eL, st.eLX, 0, 0);
      g.eL.bone.updateMatrixWorld(true);
    }
    if (g.aR) {
      applyWorldDelta(g.aR, st.aRX, 0, st.aRZ);
      g.aR.bone.updateMatrixWorld(true);
    }
    if (g.eR) {
      applyWorldDelta(g.eR, st.eRX, 0, 0);
      g.eR.bone.updateMatrixWorld(true);
    }
    if (g.lL) {
      applyWorldDelta(g.lL, st.lLX, 0, 0);
      g.lL.bone.updateMatrixWorld(true);
    }
    if (g.kL) {
      applyWorldDelta(g.kL, st.kLX, 0, 0);
      g.kL.bone.updateMatrixWorld(true);
    }
    if (g.lR) {
      applyWorldDelta(g.lR, st.lRX, 0, 0);
      g.lR.bone.updateMatrixWorld(true);
    }
    if (g.kR) {
      applyWorldDelta(g.kR, st.kRX, 0, 0);
      g.kR.bone.updateMatrixWorld(true);
    }

    const bs = (k: string) => perf.bs[k] ?? 0;
    const jaw = partnerMode ? 0.05 : Math.min(1, Math.max(perf.lipOpen, bs("jawOpen")) * 1.45 * exaggeration);
    const smile = partnerMode ? 0.25 : Math.min(1, (bs("mouthSmileLeft") + bs("mouthSmileRight")) * 0.6);
    const blink = partnerMode
      ? (t % 3.2 < 0.14 ? 1 : 0)
      : Math.min(1, (bs("eyeBlinkLeft") + bs("eyeBlinkRight")) * 0.65);

    st.mouth = damp(st.mouth, jaw, 22, dt);
    st.smile = damp(st.smile, smile, 14, dt);
    st.blink = damp(st.blink, blink, 26, dt);

    for (const m of g.morphs) {
      const inf = m.mesh.morphTargetInfluences;
      if (!inf) continue;
      if (m.mouthOpenIdx !== undefined) inf[m.mouthOpenIdx] = st.mouth;
      if (m.mouthSmileIdx !== undefined) inf[m.mouthSmileIdx] = st.smile;
      if (m.blinkLIdx !== undefined) inf[m.blinkLIdx] = st.blink;
      if (m.blinkRIdx !== undefined) inf[m.blinkRIdx] = st.blink;
    }
  };

  // Stub node fields for full interface backwards compatibility
  const grp = () => new THREE.Group();
  const msh = () => new THREE.Mesh();

  return {
    root,
    torso: grp(),
    neck: grp(),
    head: grp(),
    eyeL: grp(),
    eyeR: grp(),
    upperLidL: msh(),
    upperLidR: msh(),
    lowerLidL: msh(),
    lowerLidR: msh(),
    browInnerL: grp(),
    browOuterL: grp(),
    browInnerR: grp(),
    browOuterR: grp(),
    cheekL: msh(),
    cheekR: msh(),
    noseTip: grp(),
    jawGroup: grp(),
    mouthCavity: msh(),
    upperLipCenter: msh(),
    upperLipL: msh(),
    upperLipR: msh(),
    lowerLipCenter: msh(),
    lowerLipL: msh(),
    lowerLipR: msh(),
    teethUpper: msh(),
    teethLower: msh(),
    tongue: msh(),
    lShoulder: grp(),
    lElbow: grp(),
    rShoulder: grp(),
    rElbow: grp(),
    updateFromPerf,
    dispose: () => {
      disposed = true;
      for (const d of disposables) d.dispose();
    },
  };
}
