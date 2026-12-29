import * as THREE from "three";
import { SCENE_PALETTES, OBJECT_PALETTES } from "../twod/gen2d";
import type { Obj2D } from "../twod/types2d";

export interface Env3DFlatHandle {
  group: THREE.Group;
  skyTop: string;
  skyBottom: string;
  update: (t: number) => void;
  dispose: () => void;
}

export function buildEnv3DFlat(kind: number, paletteIdx: number): Env3DFlatHandle {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };
  const mat = (color: string, roughness = 0.85, metalness = 0.04) =>
    track(new THREE.MeshStandardMaterial({ color, roughness, metalness }));

  const pal = SCENE_PALETTES[paletteIdx % SCENE_PALETTES.length];
  const [skyTop, skyBottom, groundCol, accentCol] = pal;

  const group = new THREE.Group();
  let waterPlane: THREE.Mesh | null = null;
  const animatedSway: THREE.Object3D[] = [];

  // Shared 3D Ground Plane
  const groundMat = mat(groundCol, 0.92);
  const groundGeo = track(new THREE.PlaneGeometry(46, 36));
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const addHouse = (x: number, z: number, wallHex = "#f8fafc", roofHex = "#b91c1c", sc = 1) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(sc);
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 1.55, 1.9)), mat(wallHex, 0.82));
    body.position.y = 0.775;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(1.95, 0.95, 4)), mat(roofHex, 0.72));
    roof.position.y = 2.02;
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    g.add(roof);
    const door = new THREE.Mesh(track(new THREE.BoxGeometry(0.45, 0.9, 0.08)), mat("#78350f", 0.7));
    door.position.set(0, 0.45, 0.95);
    g.add(door);
    const winMat = mat("#bae6fd", 0.25, 0.2);
    for (const wx of [-0.68, 0.68]) {
      const w = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.42, 0.08)), winMat);
      w.position.set(wx, 0.92, 0.95);
      g.add(w);
    }
    group.add(g);
  };

  const addTree = (x: number, z: number, sc = 1, pine = false) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(sc);
    const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.14, 0.22, 1.6, 10)), mat("#6b3e1b", 0.9));
    trunk.position.y = 0.8;
    trunk.castShadow = true;
    g.add(trunk);
    const leafMat = mat(pine ? "#1b4332" : "#2e7d32", 0.8);
    if (pine) {
      for (let i = 0; i < 3; i++) {
        const c = new THREE.Mesh(track(new THREE.ConeGeometry(1.05 - i * 0.22, 1.25, 8)), leafMat);
        c.position.y = 1.65 + i * 0.72;
        c.castShadow = true;
        g.add(c);
      }
    } else {
      const crownGeo = track(new THREE.IcosahedronGeometry(0.95, 1));
      for (const [cx, cy, cz, r] of [[0, 2.2, 0, 1], [-0.55, 1.85, 0.2, 0.65], [0.55, 1.9, -0.15, 0.68]]) {
        const c = new THREE.Mesh(crownGeo, leafMat);
        c.position.set(cx, cy, cz);
        c.scale.setScalar(r);
        c.castShadow = true;
        g.add(c);
      }
    }
    group.add(g);
    animatedSway.push(g);
  };

  const addPalm = (x: number, z: number, sc = 1) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.scale.setScalar(sc);
    const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.1, 0.16, 4.2, 8)), mat("#6b3e1b", 0.9));
    trunk.position.y = 2.1;
    trunk.rotation.z = x < 0 ? -0.05 : 0.05;
    trunk.castShadow = true;
    g.add(trunk);
    const frondMat = mat("#2e7d32", 0.75);
    const frondGeo = track(new THREE.BoxGeometry(1.35, 0.05, 0.32));
    const crown = new THREE.Group();
    crown.position.set(x < 0 ? 0.1 : -0.1, 4.15, 0);
    for (let k = 0; k < 7; k++) {
      const ang = (k * Math.PI * 2) / 7;
      const fr = new THREE.Mesh(frondGeo, frondMat);
      fr.rotation.y = ang;
      fr.rotation.z = -0.34;
      fr.position.set(Math.cos(ang) * 0.62, -0.08, -Math.sin(ang) * 0.62);
      crown.add(fr);
    }
    g.add(crown);
    group.add(g);
    animatedSway.push(crown);
  };

  if (kind === 15) {
    // Paddy Field (modeled directly on polam nunchi water ni thisaythundhu video!)
    const soilMat = mat("#6b4423", 0.95);
    const waterMat = track(new THREE.MeshStandardMaterial({ color: "#38bdf8", roughness: 0.12, metalness: 0.3, transparent: true, opacity: 0.88 }));
    waterPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(46, 2.1)), waterMat);
    waterPlane.rotation.x = -Math.PI / 2;
    waterPlane.position.set(0, 0.015, 0.85);
    group.add(waterPlane);

    // Raised dirt field bunds
    const bundGeo = track(new THREE.BoxGeometry(46, 0.24, 0.52));
    for (const bz of [-0.25, 1.95]) {
      const bund = new THREE.Mesh(bundGeo, soilMat);
      bund.position.set(0, 0.12, bz);
      bund.receiveShadow = true;
      bund.castShadow = true;
      group.add(bund);
    }

    // Lush instanced rice shoots across the entire field
    const sproutMat = mat("#65a30d", 0.72);
    const sproutGeo = track(new THREE.ConeGeometry(0.08, 0.48, 5));
    const count = 240;
    const inst = new THREE.InstancedMesh(sproutGeo, sproutMat, count);
    const m4 = new THREE.Matrix4();
    const pos = new THREE.Vector3();
    const quat = new THREE.Quaternion();
    const scl = new THREE.Vector3();
    for (let i = 0; i < count; i++) {
      const col = i % 24;
      const row = Math.floor(i / 24);
      pos.set((col - 11.5) * 0.62 + (row % 2) * 0.15, 0.22, -1.0 - row * 0.65);
      quat.setFromEuler(new THREE.Euler((i % 3 - 1) * 0.12, i * 0.7, ((i % 5) - 2) * 0.08));
      scl.setScalar(0.85 + (i % 4) * 0.14);
      m4.compose(pos, quat, scl);
      inst.setMatrixAt(i, m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    group.add(inst);

    // Coconut Palms + Electric Poles + Red-tiled Village Houses
    addPalm(-3.4, -3.4, 1.0);
    addPalm(3.8, -3.2, 1.1);
    addPalm(0.6, -5.8, 0.95);
    addTree(-5.4, -5.2, 1.2);
    addTree(5.6, -5.5, 1.25);
    addHouse(-3.8, -7.8, "#f8fafc", "#b91c1c", 1.15);
    addHouse(3.9, -8.2, "#fef3c7", "#b91c1c", 1.15);

    const poleMat = mat("#78716c", 0.9);
    const poleGeo = track(new THREE.CylinderGeometry(0.06, 0.08, 4.4, 8));
    for (const [px, pz] of [[-2.5, -5.0], [2.5, -5.0]] as Array<[number, number]>) {
      const p = new THREE.Mesh(poleGeo, poleMat);
      p.position.set(px, 2.2, pz);
      group.add(p);
    }
  } else if (kind === 0 || kind === 4) {
    // Park or Forest
    const count = kind === 4 ? 14 : 7;
    for (let i = 0; i < count; i++) {
      const tx = ((i - count / 2) * 1.9) + (i % 2 === 0 ? 0.4 : -0.4);
      const tz = -3.2 - (i % 3) * 1.8;
      addTree(tx, tz, 0.85 + (i % 3) * 0.22, kind === 4);
    }
  } else if (kind === 1) {
    // Beach
    waterPlane = new THREE.Mesh(track(new THREE.PlaneGeometry(46, 16)), track(new THREE.MeshStandardMaterial({ color: accentCol, roughness: 0.14, metalness: 0.25 })));
    waterPlane.rotation.x = -Math.PI / 2;
    waterPlane.position.set(0, 0.02, -9.5);
    group.add(waterPlane);
    addPalm(-3.4, -2.5, 1.0);
    addPalm(3.8, -3.2, 0.9);
  } else if (kind === 2) {
    // City
    for (let i = -5; i <= 5; i++) {
      if (Math.abs(i) < 1) continue;
      const h = 3.2 + (Math.abs(i * 7) % 4) * 1.1;
      const b = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, h, 1.6)), mat(i % 2 ? "#1e293b" : "#334155", 0.7));
      b.position.set(i * 1.95, h / 2, -5.2 - (Math.abs(i) % 2) * 1.2);
      b.castShadow = true;
      group.add(b);
    }
  } else if (kind === 3 || kind === 10 || kind === 13 || kind === 14) {
    // Indoor Sets (Room, Living Room, Classroom, Podcast Desk)
    const wall = new THREE.Mesh(track(new THREE.BoxGeometry(18, 6, 0.3)), mat(kind === 14 ? "#1e1b2e" : skyTop, 0.88));
    wall.position.set(0, 3, -3.2);
    wall.receiveShadow = true;
    group.add(wall);
    if (kind === 10) {
      // Classic Sitcom Sofa
      const sofaCol = accentCol || "#b91c1c";
      const base = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.55, 1.05)), mat(sofaCol, 0.85));
      base.position.set(0, 0.275, -1.85);
      base.castShadow = true;
      group.add(base);
      const back = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.82, 0.28)), mat(sofaCol, 0.85));
      back.position.set(0, 0.8, -2.25);
      group.add(back);
    } else if (kind === 13) {
      // Chalkboard
      const board = new THREE.Mesh(track(new THREE.BoxGeometry(4.4, 2.0, 0.12)), mat("#1b4332", 0.88));
      board.position.set(0, 2.35, -3.0);
      group.add(board);
    } else if (kind === 14) {
      // Podcast Desk
      const desk = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.95, 0.95)), mat("#78350f", 0.65));
      desk.position.set(0, 0.475, 0.65);
      desk.castShadow = true;
      group.add(desk);
    }
  } else if (kind === 11) {
    // Suburb Street
    addHouse(0, -5.8, "#f8fafc", "#475569", 1.35);
    addTree(-3.8, -3.8, 1.0);
    addTree(3.9, -4.1, 1.05);
  } else if (kind === 6 || kind === 12) {
    // Snow / Bus Stop
    for (let i = -3; i <= 3; i++) {
      const m = new THREE.Mesh(track(new THREE.ConeGeometry(2.8, 4.8 + Math.abs(i % 2) * 1.4, 5)), mat("#94a3b8", 0.9));
      m.position.set(i * 3.1, 2.4, -7.5);
      group.add(m);
    }
    if (kind === 12) {
      const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 8)), mat("#78350f"));
      pole.position.set(2.4, 1.2, -1.2);
      group.add(pole);
      const sign = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 0.55, 0.08)), mat("#facc15", 0.5));
      sign.position.set(2.4, 2.3, -1.2);
      group.add(sign);
    }
  } else if (kind === 7) {
    // Desert Cacti & Mesas
    const cMat = mat("#2d6a2e", 0.85);
    for (const [cx, cz] of [[-2.6, -2.8], [3.1, -3.6]] as Array<[number, number]>) {
      const c = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.16, 1.3, 6, 10)), cMat);
      c.position.set(cx, 0.75, cz);
      group.add(c);
    }
  } else if (kind === 5) {
    // Space Planet
    const planet = new THREE.Mesh(track(new THREE.SphereGeometry(1.8, 24, 20)), mat(accentCol, 0.6));
    planet.position.set(3.2, 4.2, -8);
    group.add(planet);
  }

  return {
    group,
    skyTop,
    skyBottom,
    update: (t) => {
      if (waterPlane) {
        waterPlane.position.y = 0.015 + Math.sin(t * 3.2) * 0.008;
      }
      for (let i = 0; i < animatedSway.length; i++) {
        animatedSway[i].rotation.z = Math.sin(t * 1.4 + i) * 0.03;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export function buildObject3DFlat(o: Obj2D): { root: THREE.Group; dispose: () => void } {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(r: T): T => {
    disposables.push(r);
    return r;
  };
  const pal = OBJECT_PALETTES[o.palette % OBJECT_PALETTES.length];
  const matA = track(new THREE.MeshStandardMaterial({ color: pal[0], roughness: 0.75 }));
  const matB = track(new THREE.MeshStandardMaterial({ color: pal[1], roughness: 0.8 }));
  const matC = track(new THREE.MeshStandardMaterial({ color: pal[2], roughness: 0.6 }));

  const root = new THREE.Group();
  const f = o.family;

  if (f === 0 || f === 1) {
    const tr = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.18, 1.3, 10)), matB);
    tr.position.y = 0.65;
    tr.castShadow = true;
    root.add(tr);
    const crown = new THREE.Mesh(
      f === 1 ? track(new THREE.ConeGeometry(0.78, 1.5, 8)) : track(new THREE.IcosahedronGeometry(0.72, 1)),
      matA,
    );
    crown.position.y = f === 1 ? 1.55 : 1.65;
    crown.castShadow = true;
    root.add(crown);
  } else if (f === 10) {
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 1.2, 1.4)), matA);
    body.position.y = 0.6;
    body.castShadow = true;
    root.add(body);
    const roof = new THREE.Mesh(track(new THREE.ConeGeometry(1.4, 0.75, 4)), matB);
    roof.position.y = 1.55;
    roof.rotation.y = Math.PI / 4;
    root.add(roof);
  } else if (f === 11 || f === 12) {
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(f === 12 ? 2.4 : 1.8, f === 12 ? 1.1 : 0.62, 0.92)), matA);
    body.position.y = f === 12 ? 0.72 : 0.48;
    body.castShadow = true;
    root.add(body);
    if (f === 11) {
      const cab = new THREE.Mesh(track(new THREE.BoxGeometry(0.95, 0.48, 0.84)), matB);
      cab.position.set(0, 0.98, 0);
      root.add(cab);
    }
    const wGeo = track(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 12));
    wGeo.rotateX(Math.PI / 2);
    const wMat = track(new THREE.MeshStandardMaterial({ color: "#111827", roughness: 0.7 }));
    for (const [wx, wz] of [[-0.6, 0.46], [0.6, 0.46], [-0.6, -0.46], [0.6, -0.46]]) {
      const w = new THREE.Mesh(wGeo, wMat);
      w.position.set(wx, 0.22, wz);
      root.add(w);
    }
  } else if (f === 33 || f === 13) {
    const seat = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 0.38, 0.72)), matA);
    seat.position.y = 0.32;
    seat.castShadow = true;
    root.add(seat);
    const back = new THREE.Mesh(track(new THREE.BoxGeometry(1.6, 0.56, 0.2)), matB);
    back.position.set(0, 0.7, -0.26);
    root.add(back);
  } else if (f === 14 || f === 15) {
    const top = new THREE.Mesh(track(new THREE.BoxGeometry(f === 14 ? 1.4 : 0.65, 0.1, 0.7)), matA);
    top.position.y = f === 14 ? 0.75 : 0.5;
    top.castShadow = true;
    root.add(top);
  } else if (f === 5 || f === 6) {
    const orb = new THREE.Mesh(track(new THREE.SphereGeometry(0.45, 14, 12)), matA);
    orb.position.y = 0.5;
    root.add(orb);
  } else {
    const m = new THREE.Mesh(track(new THREE.DodecahedronGeometry(0.45, 0)), matA);
    m.position.y = 0.42;
    m.castShadow = true;
    root.add(m);
    void matC;
  }

  return {
    root,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
