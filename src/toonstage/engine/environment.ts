import * as THREE from 'three';
import { SETS } from './constants';
import type { SetId } from '../types/studio';
import { createGroundTexture, createSkyTexture } from './textures';
import { getCartoonMaterial } from './propBuilder';

export class StageEnvironment {
  private group = new THREE.Group();
  private skyMesh: THREE.Mesh;
  private skyMat: THREE.MeshBasicMaterial;
  private ground: THREE.Mesh;
  private groundMat: THREE.MeshStandardMaterial;
  private clouds: THREE.Group[] = [];
  private stars: THREE.InstancedMesh;
  private backdropGroup = new THREE.Group();
  private currentSet: SetId | null = null;
  private textures: THREE.Texture[] = [];
  private maxAniso: number;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;

  constructor(scene: THREE.Scene, maxAniso: number) {
    this.maxAniso = maxAniso;

    // 3-point balanced lighting rig
    this.hemiLight = new THREE.HemisphereLight('#a8dcff', '#547348', 0.9);
    scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff4dc', 1.55);
    this.sunLight.position.set(8, 13, 9);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 48;
    Object.assign(this.sunLight.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14 });
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight('#fff0d4', 0.6);
    this.rimLight.position.set(-7, 7, -10);
    scene.add(this.rimLight);

    // Sky gradient dome
    this.skyMat = new THREE.MeshBasicMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(72, 24, 16), this.skyMat);
    scene.add(this.skyMesh);

    // Ground plane
    this.groundMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.92,
      metalness: 0.0,
    });
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(70, 64), this.groundMat);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.receiveShadow = true;
    scene.add(this.ground);

    // Instanced twinkling stars for Night set
    const starGeo = new THREE.SphereGeometry(0.14, 6, 6);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc, fog: false });
    this.stars = new THREE.InstancedMesh(starGeo, starMat, 140);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 140; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 46 + Math.random() * 14;
      dummy.position.set(
        Math.sin(phi) * Math.cos(theta) * r,
        Math.cos(phi) * r + 4,
        Math.sin(phi) * Math.sin(theta) * r,
      );
      const s = 0.5 + Math.random() * 1.1;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      this.stars.setMatrixAt(i, dummy.matrix);
    }
    this.stars.instanceMatrix.needsUpdate = true;
    this.stars.computeBoundingSphere();
    this.stars.visible = false;
    this.group.add(this.stars);

    // Puffy drifting clouds
    for (let i = 0; i < 6; i++) {
      const cloud = new THREE.Group();
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.95,
        metalness: 0,
        transparent: true,
        opacity: 0.92,
      });
      const puffs = [
        [0, 0, 0, 1.3],
        [1.1, -0.2, 0.2, 0.95],
        [-1.1, -0.15, -0.1, 1.0],
        [0.45, 0.4, -0.2, 0.85],
      ];
      puffs.forEach(([x, y, z, r]) => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
        m.position.set(x, y, z);
        m.scale.set(1.25, 0.72, 0.85);
        cloud.add(m);
      });
      cloud.position.set(-24 + i * 10, 9.5 + (i % 3) * 2.2, -20 - (i % 2) * 8);
      cloud.scale.setScalar(0.9 + (i % 3) * 0.25);
      cloud.userData.speed = 0.25 + (i % 3) * 0.14;
      cloud.userData.baseX = cloud.position.x;
      this.clouds.push(cloud);
      this.group.add(cloud);
    }

    this.group.add(this.backdropGroup);
    scene.add(this.group);
  }

  public getGroundMesh(): THREE.Mesh {
    return this.ground;
  }

  public applySet(scene: THREE.Scene, setId: SetId): void {
    if (this.currentSet === setId) return;
    this.currentSet = setId;
    const p = SETS[setId] ?? SETS.Day;

    // Clean up old dynamic textures
    this.textures.forEach((t) => t.dispose());
    this.textures = [];

    const skyTex = createSkyTexture(p);
    const groundTex = createGroundTexture(setId, p, this.maxAniso);
    this.textures.push(skyTex, groundTex);

    this.skyMat.map = skyTex;
    this.skyMat.needsUpdate = true;

    this.groundMat.map = groundTex;
    this.groundMat.roughness = setId === 'Studio' ? 0.65 : setId === 'Room' ? 0.72 : 0.94;
    this.groundMat.needsUpdate = true;

    scene.background = new THREE.Color(p.skyHorizon);
    scene.fog = new THREE.Fog(p.fog, p.fogNear, p.fogFar);

    this.sunLight.color.set(p.sunColor);
    this.sunLight.intensity = p.sunIntensity;
    this.sunLight.position.set(...p.sunPos);

    this.hemiLight.color.set(p.hemiSky);
    this.hemiLight.groundColor.set(p.hemiGround);
    this.hemiLight.intensity = p.hemiIntensity;

    this.rimLight.color.set(p.rimColor);
    this.rimLight.intensity = p.rimIntensity;

    // Toggle sky props
    const showClouds = setId === 'Day' || setId === 'Paddy' || setId === 'Sunset' || setId === 'Beach' || setId === 'Forest';
    this.clouds.forEach((c) => {
      c.visible = showClouds;
      c.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
          mat.color.set(setId === 'Sunset' ? '#ffd3bd' : '#ffffff');
        }
      });
    });
    this.stars.visible = setId === 'Night';

    // Rebuild scenic backdrop
    while (this.backdropGroup.children.length) {
      const ch = this.backdropGroup.children.pop()!;
      ch.traverse((n) => {
        if ((n as THREE.Mesh).isMesh) {
          const m = n as THREE.Mesh;
          if (m.userData.disposeGeo) m.geometry.dispose();
        }
      });
    }

    if (setId === 'Paddy') {
      // Realistic Village Paddy Field: shimmering water canal, raised dirt bunds, lush 3D rice shoots, palms, houses
      const canal = new THREE.Mesh(
        new THREE.PlaneGeometry(80, 3.4),
        new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.12, metalness: 0.32 }),
      );
      canal.rotation.x = -Math.PI / 2;
      canal.position.set(0, 0.03, 2.6);
      canal.userData.disposeGeo = true;
      this.backdropGroup.add(canal);

      const soilMat = getCartoonMaterial('#6b4423', { roughness: 0.94, metalness: 0 });
      for (const bz of [0.85, 4.35]) {
        const bund = new THREE.Mesh(new THREE.BoxGeometry(80, 0.32, 0.72), soilMat);
        bund.position.set(0, 0.16, bz);
        bund.receiveShadow = true;
        bund.userData.disposeGeo = true;
        this.backdropGroup.add(bund);
      }

      // Instanced 3D Rice Stalks across the field
      const riceGeo = new THREE.ConeGeometry(0.09, 0.68, 5);
      const riceMat = getCartoonMaterial('#65a30d', { roughness: 0.75, metalness: 0 });
      const inst = new THREE.InstancedMesh(riceGeo, riceMat, 360);
      const m4 = new THREE.Matrix4();
      const pos = new THREE.Vector3();
      const quat = new THREE.Quaternion();
      const scl = new THREE.Vector3();
      for (let i = 0; i < 360; i++) {
        const col = i % 30;
        const row = Math.floor(i / 30);
        pos.set((col - 14.5) * 0.9 + (row % 2) * 0.25, 0.32, -0.6 - row * 0.95);
        quat.setFromEuler(new THREE.Euler(((i % 3) - 1) * 0.12, i * 0.7, ((i % 5) - 2) * 0.09));
        scl.setScalar(0.85 + (i % 4) * 0.15);
        m4.compose(pos, quat, scl);
        inst.setMatrixAt(i, m4);
      }
      inst.instanceMatrix.needsUpdate = true;
      this.backdropGroup.add(inst);

      // Coconut Palms & Red-tiled Village Cottages
      const trunkMat = getCartoonMaterial('#6b3e1b', { roughness: 0.9 });
      const frondMat = getCartoonMaterial('#2e7d32', { roughness: 0.78 });
      const frondGeo = new THREE.BoxGeometry(1.75, 0.06, 0.42);
      [[-5.5, -5.8], [6.2, -5.4], [-1.2, -10.5], [10.5, -8.5]].forEach(([px, pz]) => {
        const palm = new THREE.Group();
        const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 5.6, 8), trunkMat);
        tr.position.y = 2.8;
        tr.userData.disposeGeo = true;
        palm.add(tr);
        const crown = new THREE.Group();
        crown.position.y = 5.55;
        for (let k = 0; k < 7; k++) {
          const ang = (k * Math.PI * 2) / 7;
          const fr = new THREE.Mesh(frondGeo, frondMat);
          fr.rotation.y = ang;
          fr.rotation.z = -0.32;
          fr.position.set(Math.cos(ang) * 0.78, -0.1, -Math.sin(ang) * 0.78);
          fr.userData.disposeGeo = true;
          crown.add(fr);
        }
        palm.add(crown);
        palm.position.set(px, 0, pz);
        this.backdropGroup.add(palm);
      });

      const wallMat = getCartoonMaterial('#f8fafc', { roughness: 0.85 });
      const roofMat = getCartoonMaterial('#b91c1c', { roughness: 0.72 });
      [[-8.5, -13.5], [8.5, -14.2]].forEach(([hx, hz]) => {
        const hut = new THREE.Group();
        const body = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.0, 2.4), wallMat);
        body.position.y = 1.0;
        body.userData.disposeGeo = true;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(2.55, 1.35, 4), roofMat);
        roof.position.y = 2.68;
        roof.rotation.y = Math.PI / 4;
        roof.userData.disposeGeo = true;
        hut.add(body, roof);
        hut.position.set(hx, 0, hz);
        this.backdropGroup.add(hut);
      });
    } else if (setId === 'Day' || setId === 'Sunset' || setId === 'Night' || setId === 'Forest') {
      const hillColor =
        setId === 'Night'
          ? '#1a2b3d'
          : setId === 'Sunset'
            ? '#7c5368'
            : setId === 'Forest'
              ? '#31633b'
              : '#5ca351';
      const hillPositions: [number, number, number, number, number][] = [
        [-18, -1.5, -24, 14, 7.5],
        [4, -2, -28, 17, 9.2],
        [24, -1.8, -22, 13, 7],
        [-28, -2.5, -8, 12, 6],
        [29, -2.5, -6, 12, 6.2],
      ];
      hillPositions.forEach(([x, y, z, r, h]) => {
        const geo = new THREE.SphereGeometry(r, 18, 14);
        const m = new THREE.Mesh(geo, getCartoonMaterial(hillColor, { roughness: 0.95, metalness: 0 }));
        m.position.set(x, y, z);
        m.scale.set(1.3, h / r, 0.8);
        m.userData.disposeGeo = true;
        this.backdropGroup.add(m);
      });

      // Distant background trees for depth
      const treeSpots =
        setId === 'Forest'
          ? [
              [-11, -10], [-8, -13], [-4, -14], [1, -15], [6, -13], [11, -11],
              [-14, -6], [14, -6], [-13, -15], [12, -16], [-2, -18], [8, -17],
            ]
          : [
              [-12, -12], [-7, -14], [8, -13], [13, -10], [-15, -6], [15, -5],
            ];
      const leafColor = setId === 'Night' ? '#1c4036' : setId === 'Sunset' ? '#8c5442' : '#2d8a4e';
      treeSpots.forEach(([x, z], idx) => {
        const t = new THREE.Group();
        const s = 0.85 + (idx % 3) * 0.25;
        const trunk = new THREE.Mesh(
          new THREE.CylinderGeometry(0.18, 0.26, 2.2, 8),
          getCartoonMaterial('#663c1e', { roughness: 0.95 }),
        );
        trunk.position.y = 1.1;
        trunk.userData.disposeGeo = true;
        const crown = new THREE.Mesh(
          setId === 'Forest' ? new THREE.ConeGeometry(1.4, 3.6, 8) : new THREE.SphereGeometry(1.35, 10, 8),
          getCartoonMaterial(leafColor, { roughness: 0.9 }),
        );
        crown.position.y = setId === 'Forest' ? 3.2 : 2.8;
        crown.userData.disposeGeo = true;
        t.add(trunk, crown);
        t.position.set(x, 0, z);
        t.scale.setScalar(s);
        this.backdropGroup.add(t);
      });

      // Celestial disc for Sunset & Night
      if (setId === 'Sunset') {
        const disc = new THREE.Mesh(
          new THREE.CircleGeometry(4.2, 32),
          new THREE.MeshBasicMaterial({ color: '#ffd18a', fog: false }),
        );
        disc.position.set(-14, 7.5, -34);
        disc.userData.disposeGeo = true;
        this.backdropGroup.add(disc);
      } else if (setId === 'Night') {
        const moon = new THREE.Mesh(
          new THREE.CircleGeometry(2.4, 28),
          new THREE.MeshBasicMaterial({ color: '#f1f5ff', fog: false }),
        );
        moon.position.set(11, 13, -34);
        moon.userData.disposeGeo = true;
        this.backdropGroup.add(moon);
      }
    } else if (setId === 'Beach') {
      // Sparkling ocean horizon band
      const seaGeo = new THREE.PlaneGeometry(140, 42);
      const sea = new THREE.Mesh(
        seaGeo,
        new THREE.MeshStandardMaterial({
          color: '#0284c7',
          roughness: 0.16,
          metalness: 0.35,
        }),
      );
      sea.rotation.x = -Math.PI / 2;
      sea.position.set(0, 0.04, -27);
      sea.userData.disposeGeo = true;
      this.backdropGroup.add(sea);

      // White foam strip
      const foamGeo = new THREE.PlaneGeometry(140, 0.9);
      const foam = new THREE.Mesh(
        foamGeo,
        new THREE.MeshBasicMaterial({ color: '#e0f7ff', transparent: true, opacity: 0.85 }),
      );
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(0, 0.05, -6.2);
      foam.userData.disposeGeo = true;
      this.backdropGroup.add(foam);
    } else if (setId === 'Room') {
      // Cozy stage backdrop walls with baseboard & sunlit window
      const wallGeo = new THREE.BoxGeometry(28, 11, 0.4);
      const backWall = new THREE.Mesh(
        wallGeo,
        getCartoonMaterial('#f2d6b3', { roughness: 0.92, metalness: 0 }),
      );
      backWall.position.set(0, 5.5, -8.5);
      backWall.receiveShadow = true;
      backWall.userData.disposeGeo = true;
      this.backdropGroup.add(backWall);

      const trimGeo = new THREE.BoxGeometry(28, 0.6, 0.5);
      const trim = new THREE.Mesh(trimGeo, getCartoonMaterial('#6f4528', { roughness: 0.8 }));
      trim.position.set(0, 0.3, -8.45);
      trim.userData.disposeGeo = true;
      this.backdropGroup.add(trim);

      const winFrame = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 3.6, 0.2),
        getCartoonMaterial('#7c4d2e', { roughness: 0.78 }),
      );
      winFrame.position.set(5.2, 4.2, -8.25);
      winFrame.userData.disposeGeo = true;
      const winGlass = new THREE.Mesh(
        new THREE.BoxGeometry(3.8, 3.0, 0.22),
        new THREE.MeshBasicMaterial({ color: '#bfe6ff' }),
      );
      winGlass.position.set(5.2, 4.2, -8.22);
      winGlass.userData.disposeGeo = true;
      this.backdropGroup.add(winFrame, winGlass);
    }
  }

  public update(elapsed: number): void {
    this.clouds.forEach((c) => {
      if (!c.visible) return;
      const speed = c.userData.speed as number;
      const baseX = c.userData.baseX as number;
      c.position.x = ((baseX + elapsed * speed + 36) % 72) - 36;
    });
  }

  public dispose(): void {
    this.textures.forEach((t) => t.dispose());
    this.skyMesh.geometry.dispose();
    this.skyMat.dispose();
    this.ground.geometry.dispose();
    this.groundMat.dispose();
    this.stars.geometry.dispose();
    (this.stars.material as THREE.Material).dispose();
  }
}
