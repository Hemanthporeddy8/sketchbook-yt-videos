import * as THREE from 'three';
import type { PropPartDef, PropShape } from '../types/studio';

const GEOMETRY_CACHE = new Map<PropShape, THREE.BufferGeometry>();

function getBaseGeometry(shape: PropShape): THREE.BufferGeometry {
  const cached = GEOMETRY_CACHE.get(shape);
  if (cached) return cached;
  let geo: THREE.BufferGeometry;
  if (shape === 'ball') {
    geo = new THREE.SphereGeometry(0.5, 22, 16);
  } else if (shape === 'tube' || shape === 'gear') {
    geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
  } else if (shape === 'cone') {
    geo = new THREE.ConeGeometry(0.5, 1, 20);
  } else {
    geo = new THREE.BoxGeometry(1, 1, 1);
  }
  GEOMETRY_CACHE.set(shape, geo);
  return geo;
}

const MATERIAL_CACHE = new Map<string, THREE.MeshStandardMaterial>();

function inferFinish(colorHex: string): {
  roughness: number;
  metalness: number;
  emissive?: string;
  emissiveIntensity?: number;
} {
  const c = colorHex.toLowerCase();
  // Gold / brass jewelry & accents
  if (c === '#ffca28' || c === '#ffd23f' || c === '#f5c542' || c === '#f59e0b') {
    return { roughness: 0.28, metalness: 0.85 };
  }
  // Glowing lamp / flame / screen colors
  if (c === '#fff3a0' || c === '#fff7cc' || c === '#fff4b8' || c === '#ffb300') {
    return { roughness: 0.2, metalness: 0.05, emissive: colorHex, emissiveIntensity: 0.75 };
  }
  if (c === '#58c4ff' || c === '#4fc3f7' || c === '#6ec6ff') {
    return { roughness: 0.16, metalness: 0.1, emissive: colorHex, emissiveIntensity: 0.35 };
  }
  // Glass / windshield / windows
  if (c === '#7fd4ff' || c === '#86d9ff' || c === '#bfe6ff' || c === '#b8e8ff') {
    return { roughness: 0.12, metalness: 0.2 };
  }
  // Metal / chrome / robot shell
  if (c === '#9ca3af' || c === '#b5bbc7' || c === '#c2cde0' || c === '#7f8da8') {
    return { roughness: 0.32, metalness: 0.65 };
  }
  // Tires / dark iron
  if (c === '#111' || c === '#1a1c20' || c === '#22242a' || c === '#2c303a' || c === '#33363f') {
    return { roughness: 0.78, metalness: 0.12 };
  }
  // Default matte clay/cartoon finish (keeps vibrant colors crisp & Pixar-like)
  return { roughness: 0.68, metalness: 0.03 };
}

export function getCartoonMaterial(
  color: string,
  override?: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number },
): THREE.MeshStandardMaterial {
  const key = override
    ? `${color}|${override.roughness}|${override.metalness}|${override.emissive}|${override.emissiveIntensity}`
    : color;
  const cached = MATERIAL_CACHE.get(key);
  if (cached) return cached;
  const finish = override ?? inferFinish(color);
  const mat = new THREE.MeshStandardMaterial({
    color,
    roughness: finish.roughness ?? 0.68,
    metalness: finish.metalness ?? 0.03,
    emissive: finish.emissive ? new THREE.Color(finish.emissive) : new THREE.Color(0x000000),
    emissiveIntensity: finish.emissiveIntensity ?? 0,
  });
  MATERIAL_CACHE.set(key, mat);
  return mat;
}

export function addPart(
  parent: THREE.Object3D,
  shape: PropShape,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  color: string,
  motionMode: number | string = 0,
  matOverride?: { roughness?: number; metalness?: number; emissive?: string; emissiveIntensity?: number },
): THREE.Mesh {
  let geo = getBaseGeometry(shape);
  if (shape === 'gear') {
    geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
    geo.rotateX(Math.PI / 2);
  }
  const mesh = new THREE.Mesh(geo, getCartoonMaterial(color, matOverride));
  mesh.scale.set(w, h, d);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  if (shape === 'gear') {
    for (let i = 0; i < 8; i++) {
      const q = (i * Math.PI) / 4;
      const tooth = addPart(
        mesh,
        'box',
        0.18,
        0.18,
        1,
        Math.cos(q) * 0.52,
        Math.sin(q) * 0.52,
        0,
        color,
        0,
        matOverride,
      );
      tooth.rotation.z = q;
    }
  }

  const mo = Number(motionMode) || 0;
  if (mo > 0) {
    mesh.userData.mo = mo;
    mesh.userData.basePos = mesh.position.clone();
  }

  parent.add(mesh);
  return mesh;
}

export function buildVariantPropDef(
  type: string,
  baseProps: Record<string, PropPartDef[]>,
): PropPartDef[] | null {
  const [name, hueStr, sizeStr, formStr] = type.split('~');
  const base = baseProps[name];
  if (!base) return null;
  const h = Number(hueStr) || 0;
  const s = Number(sizeStr) || 2;
  const w = Number(formStr) || 0;
  const k = 0.5 + s * 0.25;
  const kw = k * (w === 2 ? 1.55 : 1);
  const kh = k * (w === 1 ? 1.55 : 1);

  return base.map((p, i) => [
    p[0],
    p[1] * kw,
    p[2] * kh,
    p[3] * kw,
    p[4] * kw,
    p[5] * kh,
    p[6] * kw,
    i === 0 && h !== 0
      ? '#' + new THREE.Color().setHSL(h / 20, 0.72, 0.54).getHexString()
      : p[7],
    p[8],
  ]);
}

export function buildPropGroup(
  defs: PropPartDef[],
  contactShadowTex: THREE.CanvasTexture,
): THREE.Group {
  const group = new THREE.Group();
  let maxSpan = 0.9;
  defs.forEach((p) => {
    addPart(group, p[0], p[1], p[2], p[3], p[4], p[5], p[6], p[7], p[8]);
    const span = Math.max(Math.abs(p[4]) + p[1] * 0.5, Math.abs(p[6]) + p[3] * 0.5);
    if (span > maxSpan) maxSpan = span;
  });

  // Ground contact shadow disc
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(maxSpan * 2.25, maxSpan * 2.25),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.7,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  shadow.userData.isHelper = true;
  group.add(shadow);

  return group;
}

export function createSelectionRing(): THREE.Mesh {
  const geo = new THREE.RingGeometry(0.72, 0.86, 40);
  const mat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  ring.userData.isHelper = true;
  return ring;
}

export function buildSoilCutawayGroup(contactShadowTex: THREE.CanvasTexture): THREE.Group {
  const group = new THREE.Group();

  // Dark bevel presenter slab (Zack D. Films cross-section pedestal)
  const baseMat = getCartoonMaterial('#18181b', { roughness: 0.48, metalness: 0.22 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.14, 1.95), baseMat);
  base.position.y = 0.07;
  base.receiveShadow = true;
  base.castShadow = true;
  group.add(base);

  // Cracked deep soil cross-section core
  const soilMat = getCartoonMaterial('#5c3317', { roughness: 0.92, metalness: 0.02 });
  const soilCore = new THREE.Mesh(new THREE.BoxGeometry(2.46, 0.92, 1.66), soilMat);
  soilCore.position.y = 0.6;
  soilCore.castShadow = true;
  soilCore.receiveShadow = true;
  group.add(soilCore);

  // Translucent aqua water-table pocket surrounding front cutaway
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#0ea5e9',
    roughness: 0.1,
    metalness: 0.15,
    transparent: true,
    opacity: 0.42,
  });
  const waterTable = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.56, 1.78), waterMat);
  waterTable.position.y = 0.44;
  group.add(waterTable);

  // Fertile green paddy sod cap + raised bund ridge
  const turfMat = getCartoonMaterial('#4d7c0f', { roughness: 0.85, metalness: 0.02 });
  const turfCap = new THREE.Mesh(new THREE.BoxGeometry(2.54, 0.16, 1.74), turfMat);
  turfCap.position.y = 1.12;
  turfCap.castShadow = true;
  turfCap.receiveShadow = true;
  group.add(turfCap);

  // Swaying green paddy rice shoots + exposed pale roots dipping into groundwater
  const stalkGeo = new THREE.ConeGeometry(0.032, 0.58, 6);
  const stalkMat = getCartoonMaterial('#84cc16', { roughness: 0.62, metalness: 0.03 });
  const rootGeo = new THREE.CylinderGeometry(0.014, 0.005, 0.46, 6);
  const rootMat = getCartoonMaterial('#fef3c7', { roughness: 0.72, metalness: 0.01 });

  for (let i = 0; i < 14; i++) {
    const px = -1.0 + (i % 7) * 0.33;
    const pz = i < 7 ? -0.35 : 0.35;
    const stalk = new THREE.Mesh(stalkGeo, stalkMat);
    stalk.position.set(px, 1.46, pz);
    stalk.rotation.z = ((i % 3) - 1) * 0.12;
    stalk.castShadow = true;
    stalk.userData.mo = 4;
    stalk.userData.basePos = stalk.position.clone();
    group.add(stalk);

    const root = new THREE.Mesh(rootGeo, rootMat);
    root.position.set(px, 0.84, pz);
    root.rotation.z = ((i % 2 === 0 ? 1 : -1) * 0.18);
    group.add(root);
  }

  // Rising Oxygen (O2) / aeration bubbles animated smoothly on the water front
  const bubbleGeo = new THREE.SphereGeometry(0.055, 14, 10);
  const bubbleMat = new THREE.MeshStandardMaterial({
    color: '#bae6fd',
    emissive: '#38bdf8',
    emissiveIntensity: 0.55,
    roughness: 0.1,
    metalness: 0.1,
    transparent: true,
    opacity: 0.82,
  });
  for (let b = 0; b < 8; b++) {
    const bubble = new THREE.Mesh(bubbleGeo, bubbleMat);
    bubble.position.set(-0.95 + b * 0.27, 0.42 + (b % 3) * 0.18, 0.88);
    bubble.userData.mo = 3;
    bubble.userData.basePos = bubble.position.clone();
    group.add(bubble);
  }

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 2.5),
    new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  shadow.userData.isHelper = true;
  group.add(shadow);

  return group;
}

export function disposeObjectSubtree(obj: THREE.Object3D): void {
  obj.userData.disposed = true;
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      // Only dispose non-cached geometries/materials
      if (mesh.userData.isHelper) {
        mesh.geometry.dispose();
        if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
        else mesh.material.dispose();
      }
    }
  });
}
