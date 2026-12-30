import * as THREE from "three";
import { fillCountryPolygon } from "./flagPainter";
import type { CountryData, CountryHighlight, FlightArc, GlobeCue, NewsCardOverlay } from "./types";

const EARTH_RADIUS = 10;

/**
 * Exact spherical projection matching Three.js SphereGeometry UV mapping
 * (with equirectangular canvas px = ((lon + 180) / 360) * W, py = ((90 - lat) / 180) * H).
 */
export function latLonToVec3(latDeg: number, lonDeg: number, radius = EARTH_RADIUS): THREE.Vector3 {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  const x = radius * Math.cos(lat) * Math.cos(lon);
  const y = radius * Math.sin(lat);
  const z = -radius * Math.cos(lat) * Math.sin(lon);
  return new THREE.Vector3(x, y, z);
}

export function vec3ToLatLon(v: THREE.Vector3): { lat: number; lon: number } {
  const n = v.clone().normalize();
  const lat = THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(n.y, -1, 1)));
  const lon = THREE.MathUtils.radToDeg(Math.atan2(-n.z, n.x));
  return { lat, lon };
}

function createVehicleMesh(kind: FlightArc["vehicle"], accentColor: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: "#e2e8f0",
    roughness: 0.35,
    metalness: 0.65,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.45,
    roughness: 0.3,
    metalness: 0.4,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: "#0f172a",
    roughness: 0.3,
    metalness: 0.8,
  });

  if (kind === "ship") {
    // Naval Destroyer Hull + Bridge Superstructure
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.68), darkMat);
    g.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.32), trimMat);
    deck.position.set(0, 0.08, -0.06);
    g.add(deck);
    const radar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.16, 6), bodyMat);
    radar.position.set(0, 0.16, -0.06);
    g.add(radar);
    g.scale.setScalar(1.35);
    return g;
  }

  if (kind === "missile") {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.56, 10), bodyMat);
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.2, 10), trimMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 0.38;
    g.add(cone);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.05, 0.24, 8),
      new THREE.MeshBasicMaterial({ color: "#fb923c" }),
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.z = -0.38;
    g.add(flame);
    g.scale.setScalar(1.3);
    return g;
  }

  // Swept-Wing Fighter Jet / Stealth Plane pointing along +Z
  const fuselage = new THREE.Mesh(
    new THREE.ConeGeometry(0.09, 0.72, 10),
    kind === "stealth" ? darkMat : bodyMat,
  );
  fuselage.rotation.x = Math.PI / 2;
  g.add(fuselage);

  const cockpit = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 8),
    new THREE.MeshBasicMaterial({ color: "#38bdf8" }),
  );
  cockpit.scale.set(0.85, 0.75, 1.8);
  cockpit.position.set(0, 0.055, 0.12);
  g.add(cockpit);

  // Delta wings
  const wingGeo = new THREE.BufferGeometry();
  const verts =
    kind === "stealth"
      ? new Float32Array([
          0, 0, 0.26, -0.52, 0, -0.22, 0, 0, -0.08,
          0, 0, 0.26, 0, 0, -0.08, 0.52, 0, -0.22,
        ])
      : new Float32Array([
          0, 0, 0.22, -0.44, 0, -0.2, 0, 0, -0.24,
          0, 0, 0.22, 0, 0, -0.24, 0.44, 0, -0.2,
        ]);
  wingGeo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
  wingGeo.computeVertexNormals();
  const wingMat = new THREE.MeshStandardMaterial({
    color: kind === "stealth" ? "#1e293b" : "#cbd5e1",
    side: THREE.DoubleSide,
    roughness: 0.35,
    metalness: 0.65,
  });
  const wings = new THREE.Mesh(wingGeo, wingMat);
  g.add(wings);

  // Twin tail fins
  for (const s of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.16, 0.16), trimMat);
    tail.position.set(s * 0.09, 0.075, -0.24);
    tail.rotation.z = -s * 0.28;
    g.add(tail);
  }

  // Afterburner glow
  const burner = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 8, 6),
    new THREE.MeshBasicMaterial({ color: accentColor }),
  );
  burner.position.set(0, 0, -0.37);
  g.add(burner);

  g.scale.setScalar(1.35);
  return g;
}

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  ring: [number, number][],
  W: number,
  H: number,
  offsetX = 0,
): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = W;
  let minY = H;
  let maxX = 0;
  let maxY = 0;
  let prevLon: number | null = null;
  let shiftLon = 0;
  const pts: [number, number][] = [];

  for (let i = 0; i < ring.length; i++) {
    const lon = ring[i][0];
    const lat = ring[i][1];
    // Prevent antimeridian horizontal wrap-around streaks across Russia / Fiji
    if (prevLon !== null) {
      const diff = lon - prevLon;
      if (diff > 180) shiftLon -= 360;
      else if (diff < -180) shiftLon += 360;
    }
    prevLon = lon;
    const adjLon = lon + shiftLon;
    const x = ((adjLon + 180) / 360) * W + offsetX;
    const y = ((90 - lat) / 180) * H;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    pts.push([x, y]);
  }

  ctx.beginPath();
  if (pts.length >= 3) {
    // Midpoint quadratic smoothing eliminates coarse polygon stair-stepping when zoomed in
    const firstMidX = (pts[pts.length - 1][0] + pts[0][0]) * 0.5;
    const firstMidY = (pts[pts.length - 1][1] + pts[0][1]) * 0.5;
    ctx.moveTo(firstMidX, firstMidY);
    for (let i = 0; i < pts.length; i++) {
      const cur = pts[i];
      const next = pts[(i + 1) % pts.length];
      ctx.quadraticCurveTo(cur[0], cur[1], (cur[0] + next[0]) * 0.5, (cur[1] + next[1]) * 0.5);
    }
  } else {
    pts.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
  }
  ctx.closePath();
  return { minX, minY, maxX, maxY };
}

export class GlobalEarthRenderer {
  private displayCanvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private glRenderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private earthMesh: THREE.Mesh;
  private earthCanvas: HTMLCanvasElement;
  private earthCtx: CanvasRenderingContext2D;
  private earthTexture: THREE.CanvasTexture;
  private baseMapCanvas: HTMLCanvasElement;
  private countries: CountryData[] = [];
  private dynamicGroup: THREE.Group;
  private lastHighlightSig = "";

  // Camera & playback state
  private currentLat = 23.0;
  private currentLon = -80.5;
  private currentDist = 15.8;
  private currentTilt = 0.14;
  private manualOverride = false;
  private dragState: { x: number; y: number } | null = null;
  private disposed = false;

  // Custom image cache for News Cards
  private cardImgs = new Map<string, HTMLImageElement>();

  // Export recording
  private recorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];

  constructor(displayCanvas: HTMLCanvasElement) {
    this.displayCanvas = displayCanvas;
    const ctx = displayCanvas.getContext("2d");
    if (!ctx) throw new Error("Could not create 2D display context for Global Animation");
    this.ctx = ctx;

    this.glRenderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.glRenderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#020617");

    this.camera = new THREE.PerspectiveCamera(40, 9 / 16, 0.2, 200);

    // Subtle deep-space starfield
    const starCount = 1400;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 48 + Math.random() * 60;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    const stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: "#cbd5e1", size: 0.24, transparent: true, opacity: 0.72 }),
    );
    this.scene.add(stars);

    // Studio orbital lighting for crisp continent relief + atmospheric depth
    const hemi = new THREE.HemisphereLight("#bae6fd", "#0f172a", 1.35);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight("#ffffff", 1.55);
    sun.position.set(18, 12, 22);
    this.scene.add(sun);
    const fill = new THREE.DirectionalLight("#38bdf8", 0.55);
    fill.position.set(-16, -6, -10);
    this.scene.add(fill);

    // Offscreen 4096x2048 HD Dynamic World Canvas
    this.earthCanvas = document.createElement("canvas");
    this.earthCanvas.width = 4096;
    this.earthCanvas.height = 2048;
    this.earthCtx = this.earthCanvas.getContext("2d")!;

    this.baseMapCanvas = document.createElement("canvas");
    this.baseMapCanvas.width = 4096;
    this.baseMapCanvas.height = 2048;

    this.earthTexture = new THREE.CanvasTexture(this.earthCanvas);
    this.earthTexture.colorSpace = THREE.SRGBColorSpace;
    this.earthTexture.anisotropy = 8;

    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 72, 48);
    const earthMat = new THREE.MeshStandardMaterial({
      map: this.earthTexture,
      roughness: 0.76,
      metalness: 0.08,
    });
    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    this.scene.add(this.earthMesh);

    // Atmospheric Fresnel Blue Glow Rim (DeSantaNews / Google Earth Studio signature look)
    const atmosGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.032, 64, 48);
    const atmosMat = new THREE.ShaderMaterial({
      uniforms: {},
      vertexShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormal = normalize(normalMatrix * normal);
          vViewPos = -mvPos.xyz;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        varying vec3 vNormal;
        varying vec3 vViewPos;
        void main() {
          vec3 N = normalize(vNormal);
          vec3 V = normalize(vViewPos);
          float rim = pow(1.0 - max(0.0, dot(N, V)), 2.8);
          gl_FragColor = vec4(0.18, 0.56, 1.0, rim * 0.85);
        }
      `,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.scene.add(new THREE.Mesh(atmosGeo, atmosMat));

    // Outer subtle orbital bloom halo
    const outerAtmos = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_RADIUS * 1.075, 48, 32),
      new THREE.ShaderMaterial({
        vertexShader: `
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
            vNormal = normalize(normalMatrix * normal);
            vViewPos = -mvPos.xyz;
            gl_Position = projectionMatrix * mvPos;
          }
        `,
        fragmentShader: `
          varying vec3 vNormal;
          varying vec3 vViewPos;
          void main() {
            float rim = pow(max(0.0, -dot(normalize(vNormal), normalize(vViewPos))), 2.2);
            gl_FragColor = vec4(0.08, 0.42, 0.96, (1.0 - rim) * 0.28);
          }
        `,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    );
    this.scene.add(outerAtmos);

    this.dynamicGroup = new THREE.Group();
    this.scene.add(this.dynamicGroup);

    this.paintBaseOceanOnly();
    this.attachEvents();
  }

  public setAspect(aspect: "9:16" | "16:9"): void {
    const w = aspect === "9:16" ? 720 : 1280;
    const h = aspect === "9:16" ? 1280 : 720;
    if (this.displayCanvas.width !== w || this.displayCanvas.height !== h) {
      this.displayCanvas.width = w;
      this.displayCanvas.height = h;
      this.glRenderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
  }

  public async loadCountries(): Promise<CountryData[]> {
    if (this.countries.length > 0) return this.countries;
    const res = await fetch("/data/countries-lite.json");
    if (!res.ok) throw new Error(`Failed to load world geometry (${res.status})`);
    this.countries = (await res.json()) as CountryData[];
    this.buildBaseWorldMap();
    this.lastHighlightSig = "__force__";
    return this.countries;
  }

  private paintBaseOceanOnly(): void {
    const ctx = this.earthCtx;
    const W = this.earthCanvas.width;
    const H = this.earthCanvas.height;
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#041c3d");
    grad.addColorStop(0.5, "#083063");
    grad.addColorStop(1, "#041833");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    this.earthTexture.needsUpdate = true;
  }

  private buildBaseWorldMap(): void {
    const ctx = this.baseMapCanvas.getContext("2d")!;
    const W = this.baseMapCanvas.width;
    const H = this.baseMapCanvas.height;

    // Deep high-contrast satellite ocean gradient
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, H);
    oceanGrad.addColorStop(0, "#041530");
    oceanGrad.addColorStop(0.25, "#072552");
    oceanGrad.addColorStop(0.5, "#0b3670");
    oceanGrad.addColorStop(0.75, "#072552");
    oceanGrad.addColorStop(1, "#041530");
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle lat/lon cartographic grid lines
    ctx.strokeStyle = "rgba(148, 197, 255, 0.08)";
    ctx.lineWidth = 1;
    for (let lon = -150; lon <= 150; lon += 30) {
      const x = ((lon + 180) / 360) * W;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let lat = -60; lat <= 60; lat += 30) {
      const y = ((90 - lat) / 180) * H;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // Coastal shallow bathymetry glow around every landmass
    ctx.save();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.25)";
    ctx.lineWidth = 6;
    ctx.lineJoin = "round";
    for (const country of this.countries) {
      for (const ring of country.r) {
        drawPolygonPath(ctx, ring, W, H);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Rich terrain continent relief fill + crisp white borders
    ctx.save();
    const landGrad = ctx.createLinearGradient(0, 0, 0, H);
    landGrad.addColorStop(0, "#d8e3ec"); // Arctic snowband
    landGrad.addColorStop(0.2, "#355c42");
    landGrad.addColorStop(0.45, "#426a47");
    landGrad.addColorStop(0.55, "#4c6d3f");
    landGrad.addColorStop(0.82, "#385b42");
    landGrad.addColorStop(0.95, "#e2e8f0"); // Antarctica ice
    ctx.fillStyle = landGrad;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.62)";
    ctx.lineWidth = 1.25;
    ctx.lineJoin = "round";

    for (const country of this.countries) {
      for (const ring of country.r) {
        drawPolygonPath(ctx, ring, W, H);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();

    this.earthCtx.drawImage(this.baseMapCanvas, 0, 0);
    this.earthTexture.needsUpdate = true;
  }

  private applyHighlights(highlights: CountryHighlight[]): void {
    const sig = highlights.map((h) => `${h.iso}:${h.style}`).join("|");
    if (sig === this.lastHighlightSig || this.countries.length === 0) return;
    this.lastHighlightSig = sig;

    const ctx = this.earthCtx;
    const W = this.earthCanvas.width;
    const H = this.earthCanvas.height;
    ctx.drawImage(this.baseMapCanvas, 0, 0);

    for (const hl of highlights) {
      const country = this.countries.find((c) => c.c.toUpperCase() === hl.iso.toUpperCase());
      if (!country) continue;

      // Pick contiguous main landmass bounding box for Flag Scaling, then paint all rings (US/ID/etc.)
      for (const ring of country.r) {
        if (ring.length < 3) continue;
        ctx.save();
        const box = drawPolygonPath(ctx, ring, W, H);
        ctx.clip();
        const bw = Math.max(4, box.maxX - box.minX);
        const bh = Math.max(4, box.maxY - box.minY);
        fillCountryPolygon(ctx, hl.iso, hl.style, box.minX, box.minY, bw, bh);
        ctx.restore();

        // Crisp glowing border around highlighted nation
        ctx.save();
        drawPolygonPath(ctx, ring, W, H);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2.8;
        ctx.shadowColor = "rgba(56, 189, 248, 0.9)";
        ctx.shadowBlur = 6;
        ctx.stroke();
        ctx.restore();
      }
    }
    this.earthTexture.needsUpdate = true;
  }

  private clearDynamicMeshes(): void {
    while (this.dynamicGroup.children.length > 0) {
      const obj = this.dynamicGroup.children[0];
      this.dynamicGroup.remove(obj);
      obj.traverse((child) => {
        if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
        const mat = (child as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    }
  }

  private rebuildArcs(arcs: FlightArc[], cueProgress: number): void {
    this.clearDynamicMeshes();

    for (const arc of arcs) {
      const p0 = latLonToVec3(arc.fromLat, arc.fromLon, EARTH_RADIUS * 1.005);
      const p1 = latLonToVec3(arc.toLat, arc.toLon, EARTH_RADIUS * 1.005);
      const chordDist = p0.distanceTo(p1);
      const peakLift = Math.min(2.8, Math.max(0.42, chordDist * 0.24));

      const pts: THREE.Vector3[] = [];
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const v = new THREE.Vector3().lerpVectors(p0, p1, s).normalize();
        const lift = arc.vehicle === "ship" ? 0.06 : Math.sin(s * Math.PI) * peakLift + 0.06;
        pts.push(v.multiplyScalar(EARTH_RADIUS + lift));
      }
      const curve = new THREE.CatmullRomCurve3(pts);

      // Dashed / Glowing Trajectory Tube
      const tubeGeo = new THREE.TubeGeometry(curve, 44, 0.042, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: arc.color,
        transparent: true,
        opacity: 0.52,
      });
      this.dynamicGroup.add(new THREE.Mesh(tubeGeo, tubeMat));

      // Endpoint Glowing Beacons
      for (const endPos of [p0, p1]) {
        const ringGeo = new THREE.RingGeometry(0.12, 0.24, 24);
        const ringMat = new THREE.MeshBasicMaterial({
          color: arc.color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.9,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        const n = endPos.clone().normalize();
        ring.position.copy(n.clone().multiplyScalar(EARTH_RADIUS + 0.05));
        ring.lookAt(n.clone().multiplyScalar(EARTH_RADIUS + 2));
        this.dynamicGroup.add(ring);
      }

      // Animated Contrail ribbon behind Fighter Jet / Stealth / Missile
      const travel = (cueProgress * 0.95) % 1;
      if (arc.contrail && travel > 0.04) {
        const trailStart = Math.max(0, travel - 0.35);
        const trailPts: THREE.Vector3[] = [];
        for (let k = 0; k <= 16; k++) {
          const u = trailStart + (travel - trailStart) * (k / 16);
          trailPts.push(curve.getPointAt(u));
        }
        const trailCurve = new THREE.CatmullRomCurve3(trailPts);
        const trailMesh = new THREE.Mesh(
          new THREE.TubeGeometry(trailCurve, 16, 0.062, 6, false),
          new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.85 }),
        );
        this.dynamicGroup.add(trailMesh);
      }

      // Animated 3D Vehicle aligned along tangent + Earth normal
      const curPos = curve.getPointAt(travel);
      const nextPos = curve.getPointAt(Math.min(1, travel + 0.02));
      const vehicleMesh = createVehicleMesh(arc.vehicle, arc.color);
      vehicleMesh.position.copy(curPos);
      vehicleMesh.up.copy(curPos.clone().normalize());
      vehicleMesh.lookAt(nextPos);
      this.dynamicGroup.add(vehicleMesh);
    }
  }

  public setManualCamera(lat: number, lon: number, dist: number, tilt = 0.14): void {
    this.manualOverride = true;
    this.currentLat = lat;
    this.currentLon = lon;
    this.currentDist = dist;
    this.currentTilt = tilt;
  }

  public getCurrentCamera(): { lat: number; lon: number; distance: number; tilt: number } {
    return {
      lat: Number(this.currentLat.toFixed(2)),
      lon: Number(this.currentLon.toFixed(2)),
      distance: Number(this.currentDist.toFixed(2)),
      tilt: Number(this.currentTilt.toFixed(2)),
    };
  }

  public releaseManualCamera(): void {
    this.manualOverride = false;
  }

  public renderFrame(cues: GlobeCue[], time: number, playing: boolean): void {
    if (this.disposed || cues.length === 0) return;

    // Locate active cue + next cue for smooth Earth camera swoop!
    const sorted = [...cues].sort((a, b) => a.t - b.t);
    let idx = 0;
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (sorted[i].t <= time) {
        idx = i;
        break;
      }
    }
    const cue = sorted[idx];
    const nextCue = sorted[idx + 1];

    // Interpolate camera gently across last 1.2s of cue into next cue
    let camLat = cue.lat;
    let camLon = cue.lon;
    let camDist = cue.distance;
    let camTilt = cue.tilt;

    const cueElapsed = Math.max(0, time - cue.t);
    const cueDur = Math.max(0.5, cue.dur);
    const transitionWindow = Math.min(1.3, cueDur * 0.35);

    if (nextCue && cueElapsed > cueDur - transitionWindow) {
      const f = THREE.MathUtils.clamp((cueElapsed - (cueDur - transitionWindow)) / transitionWindow, 0, 1);
      const s = f * f * (3 - 2 * f);
      camLat = THREE.MathUtils.lerp(cue.lat, nextCue.lat, s);
      // Shortest longitude wrap
      let dLon = nextCue.lon - cue.lon;
      if (dLon > 180) dLon -= 360;
      if (dLon < -180) dLon += 360;
      camLon = cue.lon + dLon * s;
      // Pull camera out slightly mid-swoop for dramatic planetary arc feel!
      camDist = THREE.MathUtils.lerp(cue.distance, nextCue.distance, s) + Math.sin(s * Math.PI) * 3.8;
      camTilt = THREE.MathUtils.lerp(cue.tilt, nextCue.tilt, s);
    }

    if (playing || !this.manualOverride) {
      this.currentLat = camLat;
      this.currentLon = camLon;
      this.currentDist = camDist;
      this.currentTilt = camTilt;
    }

    // Apply highlights + animated arcs
    this.applyHighlights(cue.highlights);
    const cueProg = THREE.MathUtils.clamp(cueElapsed / cueDur, 0, 1);
    const animProg = playing || cueElapsed > 0.05 ? cueProg : 0.48;
    this.rebuildArcs(cue.arcs, animProg);

    // Position Orbital Camera over (currentLat, currentLon)
    const surfDir = latLonToVec3(this.currentLat, this.currentLon, 1).normalize();
    const camPos = surfDir.clone().multiplyScalar(this.currentDist);
    // Subtle pitch-up offset so Earth horizon sits slightly lower like DeSantaNews Shorts
    const upVec = new THREE.Vector3(0, 1, 0);
    const lookTarget = surfDir.clone().multiplyScalar(EARTH_RADIUS * 0.72);
    lookTarget.y -= this.currentTilt * 3.2;

    this.camera.position.copy(camPos);
    this.camera.up.copy(upVec);
    this.camera.lookAt(lookTarget);

    this.glRenderer.render(this.scene, this.camera);

    // Compose WebGL Earth + 2D Broadcast Graphics (News Cards, Map Labels, Captions)
    const g = this.ctx;
    const cw = this.displayCanvas.width;
    const ch = this.displayCanvas.height;
    g.drawImage(this.glRenderer.domElement, 0, 0, cw, ch);

    // Subtle dark vignette at top & bottom for crisp typography readability
    const topGrad = g.createLinearGradient(0, 0, 0, ch * 0.16);
    topGrad.addColorStop(0, "rgba(2, 6, 23, 0.75)");
    topGrad.addColorStop(1, "rgba(2, 6, 23, 0)");
    g.fillStyle = topGrad;
    g.fillRect(0, 0, cw, ch * 0.16);

    const botGrad = g.createLinearGradient(0, ch * 0.74, 0, ch);
    botGrad.addColorStop(0, "rgba(2, 6, 23, 0)");
    botGrad.addColorStop(1, "rgba(2, 6, 23, 0.88)");
    g.fillStyle = botGrad;
    g.fillRect(0, ch * 0.74, cw, ch * 0.26);

    // Project 3D Map Marker Labels onto Canvas (visible hemisphere only)
    for (const lbl of cue.mapLabels) {
      const worldPt = latLonToVec3(lbl.lat, lbl.lon, EARTH_RADIUS * 1.03);
      const toCam = camPos.clone().sub(worldPt).normalize();
      const surfNorm = worldPt.clone().normalize();
      if (toCam.dot(surfNorm) < 0.08) continue;

      const proj = worldPt.clone().project(this.camera);
      if (proj.z >= 1) continue;
      const sx = ((proj.x + 1) / 2) * cw;
      const sy = ((1 - proj.y) / 2) * ch;

      g.save();
      const fSize = Math.round(cw * 0.044);
      g.font = `900 ${fSize}px "Plus Jakarta Sans", "Inter", sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      g.lineWidth = Math.max(5, Math.round(fSize * 0.24));
      g.strokeStyle = "rgba(2, 6, 23, 0.92)";
      g.strokeText(lbl.text.toUpperCase(), sx, sy);
      g.fillStyle = lbl.color || "#ffffff";
      g.fillText(lbl.text.toUpperCase(), sx, sy);
      g.restore();
    }

    // Floating Dark Broadcast Breaking News PiP Card (DeSantaNews style)
    if (cue.newsCard.enabled) {
      this.drawNewsCard(g, cue.newsCard, cw, ch);
    }

    // Lower Kinetic Broadcast Caption
    if (cue.caption.trim()) {
      this.drawBroadcastCaption(g, cue.caption.trim(), cw, ch);
    }
  }

  private drawNewsCard(
    g: CanvasRenderingContext2D,
    card: NewsCardOverlay,
    cw: number,
    ch: number,
  ): void {
    const portrait = cw < ch;
    const cardW = portrait ? Math.round(cw * 0.84) : Math.round(cw * 0.42);
    const cardH = portrait ? 176 : 156;
    const margin = Math.round(cw * 0.045);

    const x = card.position.endsWith("right") ? cw - cardW - margin : margin;
    const y = card.position.startsWith("bottom")
      ? ch - cardH - (portrait ? 210 : 120)
      : Math.round(ch * (portrait ? 0.08 : 0.07));

    g.save();
    // Dark elevated card panel
    g.shadowColor = "rgba(0, 0, 0, 0.62)";
    g.shadowBlur = 24;
    g.fillStyle = "rgba(10, 14, 24, 0.92)";
    g.strokeStyle = "rgba(255, 255, 255, 0.16)";
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(x, y, cardW, cardH, 18);
    g.fill();
    g.stroke();
    g.shadowBlur = 0;

    // Red glowing live indicator dot + uppercase tag ("• CUBA'S FOREIGN MINISTER")
    g.fillStyle = "#ef4444";
    g.beginPath();
    g.arc(x + 24, y + 26, 6, 0, Math.PI * 2);
    g.fill();

    g.font = `800 16px "JetBrains Mono", monospace`;
    g.fillStyle = "#f8fafc";
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText((card.tag || "BREAKING UPDATE").toUpperCase().slice(0, 34), x + 38, y + 26);

    // Source badge top-right
    if (card.source) {
      g.font = `700 13px "JetBrains Mono", monospace`;
      g.fillStyle = "#38bdf8";
      g.textAlign = "right";
      g.fillText(card.source.toUpperCase().slice(0, 16), x + cardW - 18, y + 26);
    }

    // Divider
    g.strokeStyle = "rgba(255, 255, 255, 0.1)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x + 18, y + 46);
    g.lineTo(x + cardW - 18, y + 46);
    g.stroke();

    // Speaker / Portrait Avatar box (left side)
    const avSize = cardH - 72;
    const avX = x + 18;
    const avY = y + 58;
    g.save();
    g.beginPath();
    g.roundRect(avX, avY, avSize, avSize, 14);
    g.fillStyle = "#1e293b";
    g.fill();
    g.clip();

    if (card.customImageUrl) {
      let img = this.cardImgs.get(card.customImageUrl);
      if (!img) {
        img = new Image();
        img.src = card.customImageUrl;
        this.cardImgs.set(card.customImageUrl, img);
      }
      if (img.complete && img.naturalWidth > 0) {
        g.drawImage(img, avX, avY, avSize, avSize);
      }
    } else {
      const avGrad = g.createLinearGradient(avX, avY, avX + avSize, avY + avSize);
      avGrad.addColorStop(0, "#1d4ed8");
      avGrad.addColorStop(1, "#0f172a");
      g.fillStyle = avGrad;
      g.fillRect(avX, avY, avSize, avSize);
      g.font = `${Math.round(avSize * 0.52)}px sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(card.avatarEmoji || "🌐", avX + avSize * 0.5, avY + avSize * 0.52);
    }
    g.restore();

    // Headline text wrapping beside avatar
    const textX = avX + avSize + 16;
    const maxTextW = x + cardW - 18 - textX;
    g.font = `700 ${portrait ? 20 : 18}px "Plus Jakarta Sans", sans-serif`;
    g.fillStyle = "#f1f5f9";
    g.textAlign = "left";
    g.textBaseline = "top";

    const words = (card.headline || "").split(/\s+/);
    const lines: string[] = [""];
    for (const w of words) {
      const cur = lines[lines.length - 1];
      const next = cur ? `${cur} ${w}` : w;
      if (g.measureText(next).width > maxTextW && cur) {
        lines.push(w);
      } else {
        lines[lines.length - 1] = next;
      }
    }
    lines.slice(0, 3).forEach((ln, i) => {
      g.fillText(ln, textX, avY + 4 + i * 26);
    });

    if (card.speakerName) {
      g.font = `600 13px "Plus Jakarta Sans", sans-serif`;
      g.fillStyle = "#94a3b8";
      g.fillText(card.speakerName, textX, avY + avSize - 16);
    }
    g.restore();
  }

  private drawBroadcastCaption(g: CanvasRenderingContext2D, text: string, cw: number, ch: number): void {
    g.save();
    const fontSize = cw < ch ? 32 : 30;
    g.font = `800 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    const maxW = cw * 0.86;
    const words = text.split(/\s+/);
    const lines: string[] = [""];
    for (const w of words) {
      const cur = lines[lines.length - 1];
      const cand = cur ? `${cur} ${w}` : w;
      if (g.measureText(cand).width > maxW && cur) lines.push(w);
      else lines[lines.length - 1] = cand;
    }
    const baseY = ch * (cw < ch ? 0.86 : 0.87) - ((lines.length - 1) * fontSize * 1.2) / 2;
    lines.forEach((line, i) => {
      const y = baseY + i * fontSize * 1.22;
      g.lineJoin = "round";
      g.lineWidth = 9;
      g.strokeStyle = "rgba(2, 6, 23, 0.96)";
      g.strokeText(line, cw / 2, y);
      g.fillStyle = "#facc15";
      g.fillText(line, cw / 2, y);
    });
    g.restore();
  }

  private onPointerDown = (e: PointerEvent) => {
    this.dragState = { x: e.clientX, y: e.clientY };
    this.manualOverride = true;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragState) return;
    const dx = e.clientX - this.dragState.x;
    const dy = e.clientY - this.dragState.y;
    this.dragState = { x: e.clientX, y: e.clientY };
    const sens = Math.max(0.08, (this.currentDist - EARTH_RADIUS) * 0.04);
    this.currentLon -= dx * sens;
    if (this.currentLon > 180) this.currentLon -= 360;
    if (this.currentLon < -180) this.currentLon += 360;
    this.currentLat = THREE.MathUtils.clamp(this.currentLat + dy * sens, -82, 82);
  };

  private onPointerUp = () => {
    this.dragState = null;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.manualOverride = true;
    const factor = e.deltaY > 0 ? 1.07 : 0.93;
    this.currentDist = THREE.MathUtils.clamp(this.currentDist * factor, 12.2, 34.0);
  };

  private attachEvents(): void {
    this.displayCanvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointermove", this.onPointerMove);
    window.addEventListener("pointerup", this.onPointerUp);
    this.displayCanvas.addEventListener("wheel", this.onWheel, { passive: false });
  }

  public startRecording(): boolean {
    if (this.recorder && this.recorder.state === "recording") return false;
    const stream = this.displayCanvas.captureStream(30);
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    this.recordedChunks = [];
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 });
    rec.ondataavailable = (ev) => {
      if (ev.data.size > 0) this.recordedChunks.push(ev.data);
    };
    rec.start(100);
    this.recorder = rec;
    return true;
  }

  public stopRecording(): Promise<Blob | null> {
    return new Promise((resolve) => {
      const rec = this.recorder;
      if (!rec || rec.state !== "recording") {
        resolve(null);
        return;
      }
      rec.onstop = () => {
        const blob = new Blob(this.recordedChunks, { type: rec.mimeType || "video/webm" });
        this.recordedChunks = [];
        this.recorder = null;
        resolve(blob);
      };
      rec.stop();
    });
  }

  public dispose(): void {
    this.disposed = true;
    this.displayCanvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointermove", this.onPointerMove);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.displayCanvas.removeEventListener("wheel", this.onWheel);
    this.clearDynamicMeshes();
    this.earthTexture.dispose();
    this.earthMesh.geometry.dispose();
    (this.earthMesh.material as THREE.Material).dispose();
    this.glRenderer.dispose();
  }
}
