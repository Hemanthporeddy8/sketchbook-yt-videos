import * as THREE from 'three';
import type {
  CaptionLine,
  MocapFrame,
  SceneData,
  ShotKeyframe,
  StageObject,
} from '../types/studio';
import type { AnimalClipRig, CharacterRig, GlbBoneSlot, GlbSkeletonRig } from './characterBuilder';

const _glbEuler = new THREE.Euler(0, 0, 0, 'XYZ');
const _glbDelta = new THREE.Quaternion();
const _glbParentWorld = new THREE.Quaternion();
const _glbParentInv = new THREE.Quaternion();
const _glbLocal = new THREE.Quaternion();

function applyBoneWorldDelta(
  slot: GlbBoneSlot | undefined,
  rx: number,
  ry: number,
  rz: number,
  blendWithParent = true,
): void {
  if (!slot) return;
  if (Math.abs(rx) < 1e-4 && Math.abs(ry) < 1e-4 && Math.abs(rz) < 1e-4) {
    slot.bone.quaternion.copy(slot.neutralLocalQuat);
    return;
  }
  _glbEuler.set(rx, ry, rz, 'XYZ');
  _glbDelta.setFromEuler(_glbEuler);
  if (blendWithParent && slot.bone.parent) {
    slot.bone.parent.getWorldQuaternion(_glbParentWorld);
  } else {
    _glbParentWorld.identity();
  }
  _glbParentInv.copy(_glbParentWorld).invert();
  _glbLocal.copy(_glbParentInv).multiply(_glbDelta).multiply(_glbParentWorld).multiply(slot.neutralLocalQuat);
  slot.bone.quaternion.copy(_glbLocal);
}

function applyGlbSkeletonPose(
  mesh: THREE.Group,
  r: CharacterRig,
  glb: GlbSkeletonRig,
  actName: string,
): void {
  // 1. Reset all slots cleanly before computing top-down parent world matrices
  const slots = [glb.hips, glb.spine, glb.head, glb.aL, glb.aR, glb.eL, glb.eR, glb.lL, glb.lR, glb.kL, glb.kR];
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    if (s) s.bone.quaternion.copy(s.neutralLocalQuat);
  }

  const dyMeters = Math.max(-0.55, r.hips.position.y - 1);
  glb.modelRoot.position.y = actName === 'fall' ? mesh.position.y : dyMeters;
  glb.modelRoot.updateMatrixWorld(true);

  // 2. Apply Hips & slight Spine counter-follow
  if (glb.hips) {
    applyBoneWorldDelta(glb.hips, r.hips.rotation.x, r.hips.rotation.y, r.hips.rotation.z);
    glb.hips.bone.updateMatrixWorld(true);
  }
  if (glb.spine) {
    applyBoneWorldDelta(
      glb.spine,
      r.head.rotation.x * 0.22 + (r.aL.rotation.x + r.aR.rotation.x) * 0.04,
      r.head.rotation.y * 0.28,
      r.hips.rotation.z * 0.2,
    );
    glb.spine.bone.updateMatrixWorld(true);
  }

  // 3. Apply Head
  if (glb.head) {
    applyBoneWorldDelta(glb.head, r.head.rotation.x * 0.85, r.head.rotation.y * 0.85, -r.head.rotation.z * 0.7);
    glb.head.bone.updateMatrixWorld(true);
  }

  // 4. Arms (negate Z angle because anatomical LeftArm is +X while legacy proxy had Left at -X; remove idle +-0.12 offset)
  const idleOffsetL = -0.12;
  const idleOffsetR = 0.12;
  if (glb.aL) {
    const az = r.aL.rotation.z === idleOffsetL ? 0 : -(r.aL.rotation.z - idleOffsetL);
    applyBoneWorldDelta(glb.aL, r.aL.rotation.x, r.aL.rotation.y, az);
    glb.aL.bone.updateMatrixWorld(true);
  }
  if (glb.eL) {
    applyBoneWorldDelta(glb.eL, r.eL.rotation.x, r.eL.rotation.y, -r.eL.rotation.z);
    glb.eL.bone.updateMatrixWorld(true);
  }
  if (glb.aR) {
    const az = r.aR.rotation.z === idleOffsetR ? 0 : -(r.aR.rotation.z - idleOffsetR);
    applyBoneWorldDelta(glb.aR, r.aR.rotation.x, r.aR.rotation.y, az);
    glb.aR.bone.updateMatrixWorld(true);
  }
  if (glb.eR) {
    applyBoneWorldDelta(glb.eR, r.eR.rotation.x, r.eR.rotation.y, -r.eR.rotation.z);
    glb.eR.bone.updateMatrixWorld(true);
  }

  // 5. Legs & Knees
  if (glb.lL) {
    applyBoneWorldDelta(glb.lL, r.lL.rotation.x, r.lL.rotation.y, -r.lL.rotation.z);
    glb.lL.bone.updateMatrixWorld(true);
  }
  if (glb.kL) {
    applyBoneWorldDelta(glb.kL, r.kL.rotation.x, r.kL.rotation.y, -r.kL.rotation.z);
    glb.kL.bone.updateMatrixWorld(true);
  }
  if (glb.lR) {
    applyBoneWorldDelta(glb.lR, r.lR.rotation.x, r.lR.rotation.y, -r.lR.rotation.z);
    glb.lR.bone.updateMatrixWorld(true);
  }
  if (glb.kR) {
    applyBoneWorldDelta(glb.kR, r.kR.rotation.x, r.kR.rotation.y, -r.kR.rotation.z);
    glb.kR.bone.updateMatrixWorld(true);
  }

  // 6. Morph targets (lip-sync + smile + blink for ReadyPlayerMe & ARKit GLBs)
  const mouthOpen = Math.max(0, Math.min(1, (r.mouth.scale.y - 0.05) * 5.2));
  const eyeScale = r.eyes[0]?.scale.y ?? 0.12;
  const blink = eyeScale < 0.04 ? 1 : 0;
  const smile = actName === 'laugh' || actName === 'wave' || actName.includes('happy') ? 0.68 : 0.12;
  for (let i = 0; i < glb.morphs.length; i++) {
    const b = glb.morphs[i];
    const inf = b.mesh.morphTargetInfluences;
    if (!inf) continue;
    if (b.mouthOpenIdx !== undefined) inf[b.mouthOpenIdx] = mouthOpen;
    if (b.mouthSmileIdx !== undefined) inf[b.mouthSmileIdx] = smile;
    if (b.blinkLIdx !== undefined) inf[b.blinkLIdx] = blink;
    if (b.blinkRIdx !== undefined) inf[b.blinkRIdx] = blink;
  }

  // Slight natural posture fall handled at modelRoot.y above
}

function applyAnimalAnimation(
  mesh: THREE.Group,
  animal: AnimalClipRig,
  walkLevel: number,
  actName: string,
  evalT: number,
): void {
  const active =
    walkLevel > 1 || actName === 'jump' || actName === 'dance' || actName === 'run'
      ? (animal.runAction ?? animal.walkAction ?? animal.idleAction)
      : walkLevel > 0 || actName === 'walk' || animal.isBird
        ? (animal.walkAction ?? animal.idleAction)
        : (animal.idleAction ?? animal.walkAction);

  for (const act of [animal.idleAction, animal.walkAction, animal.runAction]) {
    if (!act) continue;
    if (act === active) {
      if (!act.isRunning()) act.play();
      act.enabled = true;
      act.weight = 1;
    } else {
      act.enabled = false;
      act.weight = 0;
    }
  }

  animal.mixer.setTime(Math.max(0, evalT));

  if (animal.isBird) {
    animal.modelRoot.position.y = Math.sin(evalT * 3.1) * 0.14;
    animal.modelRoot.rotation.z = walkLevel > 0 ? Math.sin(evalT * 2.5) * 0.14 : Math.sin(evalT * 1.4) * 0.05;
  } else {
    animal.modelRoot.position.y = 0;
    animal.modelRoot.rotation.z = 0;
  }
  void mesh;
}

const sn = Math.sin;

export function lastAt<T extends { t: number }>(arr: T[], t: number): T | undefined {
  let best: T | undefined;
  for (let i = 0; i < arr.length; i++) {
    const k = arr[i];
    if (k.t <= t + 0.001 && (!best || k.t >= best.t)) {
      best = k;
    }
  }
  return best;
}

export function captionAt(caps: CaptionLine[], t: number): CaptionLine | undefined {
  return caps.find((c) => t >= c.t && t < c.t + (c.dur ?? 2.6));
}

export function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
}

export function posAt(
  o: StageObject,
  t: number,
): { x: number; z: number; walk: number; face: number | null } {
  const keys = [{ t: 0, x: o.x, z: o.z }, ...o.moves].sort((a, b) => a.t - b.t);
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].t <= t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  if (!b) return { x: a.x, z: a.z, walk: 0, face: null };

  const span = Math.max(0.001, b.t - a.t);
  const f = Math.max(0, Math.min(1, (t - a.t) / span));
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const d = Math.hypot(dx, dz);
  const moving = d > 0.05;
  const speed = d / span;

  return {
    x: a.x + dx * f,
    z: a.z + dz * f,
    walk: moving ? (speed > 2.6 ? 2 : 1) : 0,
    face: moving ? Math.atan2(dx, dz) : null,
  };
}

// Action Mixer Dictionaries (16 arms × 12 legs × 10 head × 8 face × 7 speeds = 107,520 combos)
// Tuple: [aLZ, aLX, aRZ, aRX, eLX, eRX]
const AR: Record<string, (t: number) => [number, number, number, number, number, number]> = {
  rest: () => [-0.12, 0, 0.12, 0, -0.06, -0.06],
  up: () => [-2.55, -0.18, 2.55, -0.18, -0.18, -0.18],
  wave: (t) => [-0.12, -0.06, 2.32 + sn(t * 9) * 0.32, -0.22, -0.08, -0.55 - sn(t * 9) * 0.2],
  clap: (t) => [0.22 + sn(t * 12) * 0.22, -0.92, -0.22 - sn(t * 12) * 0.22, -0.92, -0.95, -0.95],
  namaste: () => [0.24, -0.55, -0.24, -0.55, -1.42, -1.42],
  point: () => [-0.12, -0.05, 0.18, -1.52, -0.08, -0.1],
  swim: (t) => [-0.28, -0.8 + sn(t * 4) * 1.4, 0.28, -0.8 - sn(t * 4) * 1.4, -0.35, -0.35],
  drum: (t) => [-0.22, -0.75 + sn(t * 11) * 0.35, 0.22, -0.75 - sn(t * 11) * 0.35, -0.95, -0.95],
  hips: () => [-0.56, 0.18, 0.56, 0.18, -1.05, -1.05],
  fly: (t) => [-1.35 - sn(t * 7) * 0.65, -0.1, 1.35 + sn(t * 7) * 0.65, -0.1, -0.25, -0.25],
  think: () => [-0.12, -0.1, 0.26, -0.92, -0.18, -1.55],
  salute: () => [-0.12, 0, 0.58, -0.88, -0.08, -1.62],
  phone: () => [-0.12, -0.05, 0.42, -0.86, -0.12, -1.68],
  row: (t) => [-0.15, -0.85 + sn(t * 4) * 0.5, 0.15, -0.85 + sn(t * 4) * 0.5, -0.82, -0.82],
  punch: (t) => [
    -0.15,
    -1.42 * Math.max(0.15, sn(t * 8)),
    0.15,
    -1.42 * Math.max(0.15, -sn(t * 8)),
    -0.35 - 0.8 * Math.max(0, -sn(t * 8)),
    -0.35 - 0.8 * Math.max(0, sn(t * 8)),
  ],
  swing: (t) => [-0.14, sn(t * 5) * 0.85, 0.14, -sn(t * 5) * 0.85, -0.28, -0.28],
};

const LG: Record<string, (t: number) => [number, number, number, number, number]> = {
  stand: () => [0, 0, 0, 0, 1],
  squat: () => [-0.95, -0.95, 1.55, 1.55, 0.66],
  march: (t) => {
    const s = sn(t * 6);
    return [-Math.max(0, s) * 0.95, -Math.max(0, -s) * 0.95, Math.max(0, s) * 1.15, Math.max(0, -s) * 1.15, 1 + Math.abs(s) * 0.05];
  },
  kick: (t) => [-Math.max(0.18, Math.abs(sn(t * 5))) * 1.45, 0.12, 0.08, 0.05, 1],
  sit: () => [-1.42, -1.42, 1.42, 1.42, 0.58],
  hop: (t) => {
    const lift = Math.max(0.22, Math.abs(sn(t * 6)));
    return [-lift * 0.42, -lift * 0.42, lift * 0.78, lift * 0.78, 1 + lift * 0.48];
  },
  run: (t) => {
    const s = sn(t * 11);
    return [s * 0.95, -s * 0.95, Math.max(0.2, -s * 1.15 + 0.35), Math.max(0.2, s * 1.15 + 0.35), 1.02 + Math.abs(s) * 0.08];
  },
  bhangra: (t) => {
    const s = sn(t * 7);
    return [-Math.max(0, s) * 1.1, -Math.max(0, -s) * 1.1, 0.85, 0.85, 1 + Math.abs(s) * 0.22];
  },
  kneel: () => [-1.35, 0.18, 1.45, 1.45, 0.58],
  tiptoe: (t) => [sn(t * 3.5) * 0.24, -sn(t * 3.5) * 0.24, 0.18, 0.18, 1.12],
  shuffle: (t) => [sn(t * 14) * 0.36, -sn(t * 14) * 0.36, 0.26, 0.26, 1],
  lunge: () => [-1.02, 0.68, 1.02, 0.22, 0.78],
};

const HD: Record<string, (t: number) => [number, number, number]> = {
  still: () => [0, 0, 0],
  nod: (t) => [sn(t * 7) * 0.3, 0, 0],
  shake: (t) => [0, sn(t * 7) * 0.6, 0],
  tilt: () => [0, 0, 0.3],
  down: () => [0.45, 0, 0],
  up: () => [-0.4, 0, 0],
  left: () => [0, -0.8, 0],
  right: () => [0, 0.8, 0],
  circle: (t) => [sn(t * 3) * 0.3, 0, Math.cos(t * 3) * 0.3],
  bob: (t) => [0, 0, sn(t * 8) * 0.25],
};

const FC: Record<string, [number, number, number]> = {
  calm: [0.06, 0, 0.12],
  happy: [0.16, 0, 0.1],
  shock: [0.26, -0.2, 0.2],
  angry: [0.08, -0.45, 0.1],
  sad: [0.05, 0.4, 0.07],
  sleepy: [0.05, 0, 0.02],
  focus: [0.03, -0.2, 0.07],
  chatter: [0, 0, 0.12],
};

function towardAngle(scene: SceneData, o: StageObject, c: CaptionLine, t: number): number {
  const who = scene.objs.find((q) => q.id === c.who && q.char);
  if (!who) return o.rot;
  const p = posAt(o, t);
  const dist = (q: StageObject) => {
    const v = posAt(q, t);
    return Math.hypot(v.x - p.x, v.z - p.z);
  };
  const target =
    who !== o
      ? who
      : scene.objs
          .filter((q) => q.char && q !== o)
          .sort((a, b) => dist(a) - dist(b))[0];
  if (!target) return o.rot;
  const q = posAt(target, t);
  return Math.atan2(q.x - p.x, q.z - p.z) * 0.82;
}

export function poseCharacter(
  scene: SceneData,
  o: StageObject,
  mesh: THREE.Group,
  t: number,
  speaking: boolean,
  liveMocap: MocapFrame | null,
  isSelected: boolean,
  armed: boolean,
  playing: boolean,
): void {
  const r = mesh.userData.r as CharacterRig | undefined;
  if (!r) return;

  const isCharFrozen = Boolean(o.frozen);
  const evalT = isCharFrozen ? (o.frozenAt ?? t) : t;

  const p = posAt(o, evalT);
  const rawActKey = lastAt(o.acts, evalT);
  // Respect explicit action duration: if past end, fall back to idle (unless frozen)
  const actExpired = Boolean(
    rawActKey &&
      rawActKey.dur != null &&
      evalT > rawActKey.t + rawActKey.dur + 0.001,
  );
  const actKey = actExpired ? undefined : rawActKey;
  const a = actKey?.a ?? 'idle';
  const mode = actKey?.mode ?? 'loop';
  const isFrozenPose = isCharFrozen || (Boolean(actKey) && mode === 'freeze');

  // Effective animation time for this action (handles freeze / once / loop + crisp paused preview offset)
  let animT = evalT;
  if (actKey) {
    if (mode === 'freeze') {
      animT = actKey.t + (actKey.freezeAt ?? 0.35);
    } else if (mode === 'once') {
      animT = actKey.t + Math.min(1.4, Math.max(0.45, evalT - actKey.t));
    } else if (!playing && !isFrozenPose && Math.abs(evalT - actKey.t) < 0.12) {
      // Avoid sin(0)=0 flat preview when user clicks an action/movement while paused near keyframe
      animT = actKey.t + 0.36;
    }
  }

  mesh.position.set(p.x, 0, p.z);
  mesh.rotation.set(0, p.face ?? o.rot, 0);
  mesh.scale.setScalar(o.scale ?? 1);

  // Reset joint transforms
  r.hips.rotation.set(0, 0, 0);
  r.head.rotation.set(0, 0, 0);
  r.aL.rotation.set(0, 0, -0.12);
  r.aR.rotation.set(0, 0, 0.12);
  r.eL.rotation.set(0, 0, 0);
  r.eR.rotation.set(0, 0, 0);
  r.lL.rotation.set(0, 0, 0);
  r.lR.rotation.set(0, 0, 0);
  r.kL.rotation.set(0, 0, 0);
  r.kR.rotation.set(0, 0, 0);

  const animal = mesh.userData.animalRig as AnimalClipRig | undefined;
  if (animal) {
    mesh.position.set(p.x, 0, p.z);
    mesh.rotation.set(0, p.face ?? o.rot, 0);
    mesh.scale.setScalar(o.scale ?? 1);
    applyAnimalAnimation(mesh, animal, p.walk, a, evalT);
    return;
  }

  // Gentle idle breathing + subtle weight shift (suppressed when frozen)
  r.hips.position.y = isFrozenPose ? 1 : 1 + sn(animT * 2.2) * 0.012;
  if (!isFrozenPose && a === 'idle' && !p.walk) {
    r.hips.rotation.z = sn(animT * 1.1) * 0.02;
    r.head.rotation.y = sn(animT * 0.7) * 0.06;
  }

  let mouthY = 0.06;
  let mouthX = 0.22;
  let brow = 0;
  // Natural blinking (held open when frozen)
  const eye = isFrozenPose ? 0.12 : (evalT + o.id) % 3 < 0.12 ? 0.01 : 0.12;

  // Apply explicit action/movement FIRST so actions stay active even while a move track exists
  const hasExplicitAction = a !== 'idle';
  if (a.includes('|') && actKey) {
    const [ak, lk, hk, fk, spStr] = a.split('|');
    const sp = Number(spStr) || 1;
    const rawDelta = animT - actKey.t;
    const q = (Math.abs(rawDelta) < 0.12 && !playing && !isFrozenPose ? 0.42 : rawDelta) * sp;
    const A = (AR[ak] ?? AR.rest)(q);
    const L = (LG[lk] ?? LG.stand)(q);
    const H = (HD[hk] ?? HD.still)(q);
    const F = FC[fk] ?? FC.calm;
    r.aL.rotation.set(A[1], 0, A[0]);
    r.aR.rotation.set(A[3], 0, A[2]);
    r.eL.rotation.x = A[4];
    r.eR.rotation.x = A[5];
    r.lL.rotation.x = L[0];
    r.lR.rotation.x = L[1];
    r.kL.rotation.x = L[2];
    r.kR.rotation.x = L[3];
    r.hips.position.y = L[4];
    r.head.rotation.set(H[0], H[1], H[2]);
    mouthY = !isCharFrozen && (fk === 'chatter' || speaking) ? 0.04 + Math.abs(sn(evalT * 16)) * 0.15 : F[0];
    brow = F[1];
    r.eyes.forEach((e) => (e.scale.y = F[2]));
  } else if (a === 'talk') {
    r.aR.rotation.set(-0.48 + sn(animT * 4) * 0.2, 0, 0.24);
    r.eR.rotation.x = -0.95 + sn(animT * 5) * 0.15;
    r.aL.rotation.set(-0.22 + sn(animT * 3.1) * 0.12, 0, -0.2);
    r.eL.rotation.x = -0.55;
    r.head.rotation.x = sn(animT * 5) * 0.07;
    r.head.rotation.y = sn(animT * 2.7) * 0.08;
  } else if (a === 'wave') {
    r.aR.rotation.set(-0.18, 0, 2.32 + sn(animT * 9) * 0.22);
    r.eR.rotation.x = -0.32;
    r.eR.rotation.z = sn(animT * 9) * 0.35;
  } else if (a === 'dance') {
    const c = sn(animT * 7);
    const beat = Math.abs(c);
    r.hips.position.y = 1 + beat * 0.1;
    r.hips.rotation.y = c * 0.34;
    r.aL.rotation.set(-0.65 - beat * 0.25, 0, -0.55 - c * 0.35);
    r.aR.rotation.set(-0.65 - beat * 0.25, 0, 0.55 - c * 0.35);
    r.eL.rotation.set(-1.15, 0, 0.22);
    r.eR.rotation.set(-1.15, 0, -0.22);
    r.lL.rotation.x = -beat * 0.32;
    r.lR.rotation.x = -Math.abs(Math.cos(animT * 3.5)) * 0.32;
    r.kL.rotation.x = beat * 0.58;
    r.kR.rotation.x = Math.abs(Math.cos(animT * 3.5)) * 0.58;
    r.head.rotation.y = -c * 0.14;
    r.head.rotation.z = c * 0.08;
  } else if (a === 'jump') {
    const lift = Math.max(0.45, Math.abs(sn(animT * 5)));
    r.hips.position.y = 1 + lift * 0.65;
    r.lL.rotation.x = -lift * 0.38;
    r.lR.rotation.x = -lift * 0.38;
    r.kL.rotation.x = lift * 0.68;
    r.kR.rotation.x = lift * 0.68;
    r.aL.rotation.set(-0.25, 0, -2.25);
    r.aR.rotation.set(-0.25, 0, 2.25);
  } else if (a === 'sit') {
    r.hips.position.y = 0.58;
    r.lL.rotation.x = -1.45;
    r.lR.rotation.x = -1.45;
    r.kL.rotation.x = 1.45;
    r.kR.rotation.x = 1.45;
    r.aL.rotation.set(-0.25, 0, -0.18);
    r.aR.rotation.set(-0.25, 0, 0.18);
    r.eL.rotation.x = -0.5;
    r.eR.rotation.x = -0.5;
  } else if (a === 'laugh') {
    r.head.rotation.x = -0.22 + sn(animT * 14) * 0.08;
    mouthY = 0.18;
    r.aL.rotation.set(-0.35, 0, -0.25);
    r.aR.rotation.set(-0.35, 0, 0.25);
    r.eL.rotation.x = -1.25;
    r.eR.rotation.x = -1.25;
  } else if (a === 'cry') {
    r.head.rotation.x = 0.35;
    r.aL.rotation.set(-0.85, 0, -0.22);
    r.aR.rotation.set(-0.85, 0, 0.22);
    r.eL.rotation.x = -1.65;
    r.eR.rotation.x = -1.65;
    brow = 0.35;
    mouthY = 0.13;
    r.eyes.forEach((e) => (e.scale.y = 0.02));
  } else if (a === 'angry') {
    brow = -0.45;
    r.head.rotation.y = sn(animT * 16) * 0.12;
    r.aL.rotation.set(-0.25, 0, -0.52);
    r.aR.rotation.set(-0.25, 0, 0.52);
    r.eL.rotation.x = -1.1;
    r.eR.rotation.x = -1.1;
  } else if (a === 'point') {
    r.aR.rotation.set(-1.52, 0, 0.15);
    r.eR.rotation.x = -0.1;
  } else if (a === 'namaste') {
    r.aL.rotation.set(-0.55, 0, 0.16);
    r.aR.rotation.set(-0.55, 0, -0.16);
    r.eL.rotation.set(-1.45, 0, 0.62);
    r.eR.rotation.set(-1.45, 0, -0.62);
    r.head.rotation.x = 0.18;
  } else if (a === 'fall' && actKey) {
    const rawFall = (animT - actKey.t) * 2;
    const f = Math.min(1, rawFall <= 0 && !playing ? 0.9 : rawFall);
    mesh.rotation.x = -1.5 * f;
    mesh.position.y = 0.25 * f;
  }

  // Layer locomotion stride onto legs (unless full-body action owns legs) and onto idle arms
  const overridesLegs = a === 'jump' || a === 'sit' || a === 'fall' || a === 'dance' || a.includes('|');
  if (p.walk && !overridesLegs) {
    const run = p.walk > 1;
    const walkT = evalT === 0 && !playing ? 0.25 : evalT;
    const c = sn(walkT * (run ? 11.5 : 7.5));
    const k = run ? 0.92 : 0.62;
    r.lL.rotation.x = c * k;
    r.lR.rotation.x = -c * k;
    r.kL.rotation.x = Math.max(0, -c) * (run ? 1.1 : 0.75);
    r.kR.rotation.x = Math.max(0, c) * (run ? 1.1 : 0.75);
    r.hips.rotation.y = -c * (run ? 0.16 : 0.1);
    r.hips.rotation.x = run ? 0.14 : 0.05;
    r.hips.position.y = 1 + Math.abs(c) * (run ? 0.08 : 0.045);
    if (!hasExplicitAction) {
      r.aL.rotation.x = -c * k * 0.72;
      r.aR.rotation.x = c * k * 0.72;
      r.eL.rotation.x = -0.25 - Math.max(0, -c) * (run ? 0.7 : 0.4);
      r.eR.rotation.x = -0.25 - Math.max(0, c) * (run ? 0.7 : 0.4);
    }
  }

  // Speaking lip-sync override (suppressed when character is frozen)
  if (speaking && !isCharFrozen) {
    mouthY = 0.05 + Math.abs(sn(t * 17)) * 0.17;
  }

  r.mouth.scale.y = mouthY;
  r.mouth.scale.x = mouthX;
  r.brow[0].rotation.z = brow;
  r.brow[1].rotation.z = -brow;
  if (!(a === 'cry' || a.includes('|'))) {
    r.eyes.forEach((e) => (e.scale.y = eye));
  }

  // Auto face speaker (only when explicitly enabled and not frozen)
  if (!scene.noFace && !p.walk && a !== 'fall' && !isFrozenPose) {
    const cs = [...scene.caps].sort((x, y) => x.t - y.t);
    let idx = -1;
    for (let i = cs.length - 1; i >= 0; i--) {
      if (cs[i].t <= t) {
        idx = i;
        break;
      }
    }
    if (idx >= 0) {
      const c = cs[idx];
      const prev = cs[idx - 1];
      const late = t - c.t - 4.6;
      const fromA =
        late > 0
          ? towardAngle(scene, o, c, t)
          : prev && c.t - prev.t < 5
            ? towardAngle(scene, o, prev, t)
            : o.rot;
      const toB = late > 0 ? o.rot : towardAngle(scene, o, c, t);
      const f = Math.min(1, Math.max(0, (late > 0 ? late : t - c.t) / 0.4));
      mesh.rotation.y = fromA + Math.atan2(Math.sin(toB - fromA), Math.cos(toB - fromA)) * f;
    }
  }

  // Mocap frame overlay (live or recorded take)
  const frameIdx = Math.round(t * 20);
  let d = o.take?.[frameIdx];
  if (liveMocap && isSelected) {
    d = liveMocap;
    if (armed && playing && liveMocap.h) {
      if (!o.take) o.take = [];
      o.take[frameIdx] = { ...liveMocap };
    }
  }
  const glb = mesh.userData.glbRig as GlbSkeletonRig | undefined;
  if (!d) {
    if (glb) applyGlbSkeletonPose(mesh, r, glb, a);
    return;
  }

  if (d.h) {
    r.head.rotation.set(d.h[0], d.h[1], d.h[2]);
    if (d.m != null) r.mouth.scale.y = d.m;
    if (d.w != null) r.mouth.scale.x = d.w;
    if (d.br != null) {
      r.brow[0].rotation.z = d.br;
      r.brow[1].rotation.z = -d.br;
    }
    if (d.e0 != null) r.eyes[0].scale.y = d.e0;
    if (d.e1 != null) r.eyes[1].scale.y = d.e1;
  }
  if (d.b && d.b.length === 8) {
    const [b0, b1, b2, b3, b4, b5, b6, b7] = d.b;
    const pairs: [THREE.Group, number][] = [
      [r.aL, b0],
      [r.eL, b1 - b0],
      [r.aR, b2],
      [r.eR, b3 - b2],
      [r.lL, b4],
      [r.kL, b5 - b4],
      [r.lR, b6],
      [r.kR, b7 - b6],
    ];
    pairs.forEach(([grp, z]) => grp.rotation.set(0, 0, z));
  }
  if (glb) applyGlbSkeletonPose(mesh, r, glb, a);
}

export interface CameraFocusTarget {
  x: number;
  z: number;
  yaw: number;
  headY: number;
  scaleY: number;
  centerX: number;
  centerZ: number;
  aspect: number;
}

export function evaluateCamera(
  shots: ShotKeyframe[],
  time: number,
  focusPos: CameraFocusTarget,
  lastShotStart: number,
): [number, number, number, number, number, number] {
  const { x, z, yaw, headY, centerX, centerZ, aspect } = focusPos;
  const hY = Math.max(0.55, headY);
  const chestY = hY * 0.74;
  const midY = hY * 0.56;
  const port = aspect < 1 ? 1.32 : 1.0;

  // Subject's true facing unit vectors (+Z when yaw=0, +X is anatomical left)
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const rx = Math.cos(yaw);
  const rz = -Math.sin(yaw);

  const q = time * 0.52;
  const zoomDist = Math.max(2.6, (8.6 - (time - lastShotStart) * 1.45) * port);

  const presets: Record<string, [number, number, number, number, number, number]> = {
    Wide: [centerX, 3.2 * port, centerZ + 12.2 * port, centerX, 1.35, centerZ],
    Close: [
      x + (fx * 0.92 + rx * 0.36) * 3.1 * port,
      chestY + 0.22,
      z + (fz * 0.92 + rz * 0.36) * 3.1 * port,
      x,
      chestY + 0.08,
      z,
    ],
    Face: [
      x + fx * 1.28 * port,
      hY * 0.96,
      z + fz * 1.28 * port,
      x,
      hY * 0.93,
      z,
    ],
    Front: [
      x + fx * 4.5 * port,
      midY + 0.38,
      z + fz * 4.5 * port,
      x,
      midY + 0.12,
      z,
    ],
    Left: [
      x + rx * 4.8 * port,
      midY + 0.45,
      z + rz * 4.8 * port,
      x,
      midY + 0.1,
      z,
    ],
    Right: [
      x - rx * 4.8 * port,
      midY + 0.45,
      z - rz * 4.8 * port,
      x,
      midY + 0.1,
      z,
    ],
    Back: [
      x - fx * 4.6 * port,
      hY * 0.85,
      z - fz * 4.6 * port,
      x,
      midY + 0.18,
      z,
    ],
    Shoulder: [
      x - fx * 1.65 + rx * 0.85,
      hY * 0.99,
      z - fz * 1.65 + rz * 0.85,
      x + fx * 3.2,
      hY * 0.82,
      z + fz * 3.2,
    ],
    Side: [centerX + 9.5 * port, 2.7, centerZ + 3.2 * port, centerX, 1.35, centerZ],
    High: [centerX, 9.6 * port, centerZ + 8.2 * port, centerX, 0.4, centerZ],
    Low: [x + rx * 1.8 * port + fx * 4.6 * port, 0.65, z + rz * 1.8 * port + fz * 4.6 * port, x, hY * 0.82, z],
    Top: [x, 10.5 * port, z + 0.2, x, 0, z],
    Orbit: [x + sn(q) * 5.6 * port, hY * 0.95, z + Math.cos(q) * 5.6 * port, x, midY + 0.15, z],
    Zoom: [x + fx * zoomDist, chestY + 0.35, z + fz * zoomDist, x, chestY + 0.1, z],
  };

  const h = lastAt(shots, time) ?? { t: 0, s: 'Wide' };
  if (h.s === 'Key' && h.v) {
    const nextKey = shots
      .filter((s) => s.t > h.t)
      .sort((a, b) => a.t - b.t)[0];
    if (nextKey?.s === 'Key' && nextKey.v) {
      const f = smoothstep((time - h.t) / Math.max(0.001, nextKey.t - h.t));
      return [
        h.v[0] + (nextKey.v[0] - h.v[0]) * f,
        h.v[1] + (nextKey.v[1] - h.v[1]) * f,
        h.v[2] + (nextKey.v[2] - h.v[2]) * f,
        h.v[3] + (nextKey.v[3] - h.v[3]) * f,
        h.v[4] + (nextKey.v[4] - h.v[4]) * f,
        h.v[5] + (nextKey.v[5] - h.v[5]) * f,
      ];
    }
    return [...h.v];
  }

  return presets[h.s] ?? presets.Wide;
}
