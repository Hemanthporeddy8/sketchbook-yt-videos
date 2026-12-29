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

export function disposeObjectSubtree(obj: THREE.Object3D): void {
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
