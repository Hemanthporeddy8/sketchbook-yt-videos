import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { uid } from "../lib/util";

const cachedModels = new Map<string, THREE.Group>();
const loader = new GLTFLoader();

/** Returns a cloned instance of a previously imported GLB/GLTF scene so multiple copies can live on stage. */
export function getGlbClone(id: string): THREE.Group | null {
  const src = cachedModels.get(id);
  if (!src) return null;
  return src.clone(true);
}

/** Imports a user-selected .glb or .gltf file, normalizes scale (~1.6m) and centers base at y=0. */
export async function importGlbFile(file: File): Promise<{ id: string; name: string }> {
  const buf = await file.arrayBuffer();
  const gltf = await loader.parseAsync(buf, "");
  const root = gltf.scene || new THREE.Group();

  // Compute bounding box to normalize massive or tiny exports from Blender / Sketchfab
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const targetSize = 1.6;
  const s = targetSize / maxDim;

  const wrapper = new THREE.Group();
  root.scale.multiplyScalar(s);
  root.position.set(-center.x * s, -box.min.y * s, -center.z * s);
  root.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  wrapper.add(root);

  const id = uid();
  cachedModels.set(id, wrapper);
  return {
    id,
    name: file.name.replace(/\.(glb|gltf)$/i, "") || "3D Model",
  };
}
