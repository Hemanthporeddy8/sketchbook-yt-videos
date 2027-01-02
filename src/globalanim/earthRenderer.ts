import * as THREE from "three";
import { fillCountryPolygon } from "./flagPainter";
import { resolveHighlightFlagIso } from "./geoSearch";
import type { CountryData, CountryHighlight, FlightArc, GlobeCue, NewsCardOverlay, StateData } from "./types";

const EARTH_RADIUS = 10;

export function latLonToVec3(latDeg: number, lonDeg: number, radius = EARTH_RADIUS): THREE.Vector3 {
  const lat = THREE.MathUtils.degToRad(latDeg);
  const lon = THREE.MathUtils.degToRad(lonDeg);
  const x = radius * Math.cos(lat) * Math.cos(lon);
  const y = radius * Math.sin(lat);
  const z = -radius * Math.cos(lat) * Math.sin(lon);
  return new THREE.Vector3(x, y, z);
}

function createVehicleMesh(kind: FlightArc["vehicle"], accentColor: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: "#f1f5f9",
    roughness: 0.3,
    metalness: 0.68,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.55,
    roughness: 0.28,
    metalness: 0.4,
  });
  const darkMat = new THREE.MeshStandardMaterial({
    color: "#0f172a",
    roughness: 0.28,
    metalness: 0.8,
  });

  if (kind === "ship") {
    const hull = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.62), darkMat);
    g.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.28), trimMat);
    deck.position.set(0, 0.075, -0.05);
    g.add(deck);
    const radar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 6), bodyMat);
    radar.position.set(0, 0.14, -0.05);
    g.add(radar);
    return g;
  }

  if (kind === "missile") {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.5, 10), bodyMat);
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.18, 10), trimMat);
    cone.rotation.x = Math.PI / 2;
    cone.position.z = 0.34;
    g.add(cone);
    const flame = new THREE.Mesh(
      new THREE.ConeGeometry(0.045, 0.22, 8),
      new THREE.MeshBasicMaterial({ color: "#fb923c" }),
    );
    flame.rotation.x = -Math.PI / 2;
    flame.position.z = -0.34;
    g.add(flame);
    return g;
  }

  // Sleek Swept-Wing Fighter Jet / Stealth Aircraft pointing along +Z
  const fuselage = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.66, 12),
    kind === "stealth" ? darkMat : bodyMat,
  );
  fuselage.rotation.x = Math.PI / 2;
  g.add(fuselage);

  const cockpit = new THREE.Mesh(
    new THREE.SphereGeometry(0.046, 10, 8),
    new THREE.MeshBasicMaterial({ color: "#38bdf8" }),
  );
  cockpit.scale.set(0.85, 0.72, 1.75);
  cockpit.position.set(0, 0.046, 0.1);
  g.add(cockpit);

  const wingGeo = new THREE.BufferGeometry();
  const verts =
    kind === "stealth"
      ? new Float32Array([
          0, 0, 0.24, -0.46, 0, -0.2, 0, 0, -0.07,
          0, 0, 0.24, 0, 0, -0.07, 0.46, 0, -0.2,
        ])
      : new Float32Array([
          0, 0, 0.2, -0.38, 0, -0.18, 0, 0, -0.22,
          0, 0, 0.2, 0, 0, -0.22, 0.38, 0, -0.18,
        ]);
  wingGeo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
  wingGeo.computeVertexNormals();
  const wingMat = new THREE.MeshStandardMaterial({
    color: kind === "stealth" ? "#1e293b" : "#cbd5e1",
    side: THREE.DoubleSide,
    roughness: 0.32,
    metalness: 0.68,
  });
  g.add(new THREE.Mesh(wingGeo, wingMat));

  for (const s of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.14, 0.14), trimMat);
    tail.position.set(s * 0.08, 0.068, -0.22);
    tail.rotation.z = -s * 0.28;
    g.add(tail);
  }

  const burner = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 8, 6),
    new THREE.MeshBasicMaterial({ color: accentColor }),
  );
  burner.position.set(0, 0, -0.33);
  g.add(burner);

  return g;
}

/** 2-iteration Chaikin corner-cutting rounds coarse GeoJSON polygons into crisp natural coastlines. */
function chaikinRing(pts: [number, number][], iterations = 2): [number, number][] {
  if (pts.length < 4) return pts;
  let cur = pts;
  for (let it = 0; it < iterations; it++) {
    const next: [number, number][] = [];
    const n = cur.length;
    for (let i = 0; i < n; i++) {
      const p0 = cur[i];
      const p1 = cur[(i + 1) % n];
      // Preserve extreme jumps cleanly without blurring antimeridian wrap
      if (Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) > 180) {
        next.push(p0);
        continue;
      }
      next.push([p0[0] * 0.75 + p1[0] * 0.25, p0[1] * 0.75 + p1[1] * 0.25]);
      next.push([p0[0] * 0.25 + p1[0] * 0.75, p0[1] * 0.25 + p1[1] * 0.75]);
    }
    cur = next;
  }
  return cur;
}

function drawPolygonPath(
  ctx: CanvasRenderingContext2D,
  ring: [number, number][],
  W: number,
  H: number,
  offsetX = 0,
  chaikinIterations = 2,
): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = W;
  let minY = H;
  let maxX = 0;
  let maxY = 0;
  let prevLon: number | null = null;
  let shiftLon = 0;
  const rawPts: [number, number][] = [];

  for (let i = 0; i < ring.length; i++) {
    const lon = ring[i][0];
    const lat = ring[i][1];
    if (prevLon !== null) {
      const diff = lon - prevLon;
      if (diff > 180) shiftLon -= 360;
      else if (diff < -180) shiftLon += 360;
    }
    prevLon = lon;
    const adjLon = lon + shiftLon;
    const x = ((adjLon + 180) / 360) * W + offsetX;
    const y = ((90 - lat) / 180) * H;
    rawPts.push([x, y]);
  }

  const pts = chaikinIterations > 0 ? chaikinRing(rawPts, chaikinIterations) : rawPts;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const x = pts[i][0];
    const y = pts[i][1];
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  return { minX, minY, maxX, maxY };
}

interface CachedArcRuntime {
  arc: FlightArc;
  curve: THREE.CatmullRomCurve3;
  group: THREE.Group;
  rings: THREE.Mesh[];
  vehicle: THREE.Group;
  trailLine: THREE.Line;
  trailPositions: Float32Array;
}

const _camPos = new THREE.Vector3();
const _worldPt = new THREE.Vector3();
const _toCam = new THREE.Vector3();
const _surfNorm = new THREE.Vector3();
const _surfDir = new THREE.Vector3();
const _lookTarget = new THREE.Vector3();
const _curPos = new THREE.Vector3();
const _nextPos = new THREE.Vector3();
const _upVec = new THREE.Vector3(0, 1, 0);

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
  private bumpTexture: THREE.CanvasTexture;
  private baseMapCanvas: HTMLCanvasElement;
  private baseMapStatesCanvas: HTMLCanvasElement;
  private countries: CountryData[] = [];
  private countriesByIso = new Map<string, CountryData>();
  private states: StateData[] = [];
  private statesById = new Map<string, StateData>();
  private showStateBorders = true;
  private dynamicGroup: THREE.Group;
  private lastHighlightSig = "";
  private lastArcSig = "";
  private cachedArcs: CachedArcRuntime[] = [];

  // Camera & smooth damped state
  private currentLat = 24.0;
  private currentLon = -81.0;
  private currentDist = 22.0;
  private currentTilt = 0.45;
  private manualOverride = false;
  private dragState: { x: number; y: number; moved: boolean } | null = null;
  private onCameraChangeCb: ((cam: { lat: number; lon: number; distance: number; tilt: number }) => void) | null = null;
  private disposed = false;
  private dirty = true;

  private cardImgs = new Map<string, HTMLImageElement>();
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
    const gl = this.glRenderer.getContext();
    const dbgInfo = gl.getExtension("WEBGL_debug_renderer_info");
    const rendererStr = dbgInfo ? String(gl.getParameter(dbgInfo.UNMASKED_RENDERER_WEBGL) || "") : "";
    const isSoftwareWebGL = /swiftshader|llvmpipe|software/i.test(rendererStr);
    this.glRenderer.setPixelRatio(isSoftwareWebGL ? 1 : Math.min(2, window.devicePixelRatio || 1));

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color("#02050d");

    this.camera = new THREE.PerspectiveCamera(38, 9 / 16, 0.2, 220);

    // Subtle deep-space starfield
    const starCount = 1600;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const r = 55 + Math.random() * 65;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = r * Math.cos(phi);
      starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    this.scene.add(
      new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: "#e2e8f0", size: 0.22, transparent: true, opacity: 0.78 }),
      ),
    );

    const hemi = new THREE.HemisphereLight("#bae6fd", "#091224", 1.38);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight("#ffffff", 1.68);
    sun.position.set(16, 14, 24);
    this.scene.add(sun);
    const rim = new THREE.DirectionalLight("#38bdf8", 0.65);
    rim.position.set(-18, -6, -12);
    this.scene.add(rim);

    // 4K 4096x2048 Dynamic World Canvas + Land Elevation Bump Map
    this.earthCanvas = document.createElement("canvas");
    this.earthCanvas.width = 4096;
    this.earthCanvas.height = 2048;
    this.earthCtx = this.earthCanvas.getContext("2d")!;

    this.baseMapCanvas = document.createElement("canvas");
    this.baseMapCanvas.width = 4096;
    this.baseMapCanvas.height = 2048;

    this.baseMapStatesCanvas = document.createElement("canvas");
    this.baseMapStatesCanvas.width = 4096;
    this.baseMapStatesCanvas.height = 2048;

    const bumpCanvas = document.createElement("canvas");
    bumpCanvas.width = 2048;
    bumpCanvas.height = 1024;
    this.bumpTexture = new THREE.CanvasTexture(bumpCanvas);

    this.earthTexture = new THREE.CanvasTexture(this.earthCanvas);
    this.earthTexture.colorSpace = THREE.SRGBColorSpace;
    this.earthTexture.anisotropy = Math.min(8, this.glRenderer.capabilities.getMaxAnisotropy());

    const earthGeo = new THREE.SphereGeometry(EARTH_RADIUS, 96, 64);
    const earthMat = new THREE.MeshStandardMaterial({
      map: this.earthTexture,
      bumpMap: this.bumpTexture,
      bumpScale: 0.08,
      roughness: 0.72,
      metalness: 0.06,
    });
    this.earthMesh = new THREE.Mesh(earthGeo, earthMat);
    this.scene.add(this.earthMesh);

    // Atmospheric Fresnel Blue Glow Rim (DeSantaNews curved planet glow)
    const atmosGeo = new THREE.SphereGeometry(EARTH_RADIUS * 1.028, 72, 48);
    const atmosMat = new THREE.ShaderMaterial({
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
          float rim = pow(1.0 - max(0.0, dot(N, V)), 2.5);
          gl_FragColor = vec4(0.22, 0.62, 1.0, rim * 0.95);
        }
      `,
      side: THREE.FrontSide,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    });
    this.scene.add(new THREE.Mesh(atmosGeo, atmosMat));

    // Outer Halo Bloom
    const outerAtmos = new THREE.Mesh(
      new THREE.SphereGeometry(EARTH_RADIUS * 1.09, 64, 36),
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
            float rim = pow(max(0.0, -dot(normalize(vNormal), normalize(vViewPos))), 2.0);
            gl_FragColor = vec4(0.1, 0.48, 0.98, (1.0 - rim) * 0.36);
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
      this.dirty = true;
    }
  }

  public async loadCountries(): Promise<CountryData[]> {
    if (this.countries.length > 0) return this.countries;
    const res = await fetch("/data/countries-lite.json");
    if (!res.ok) throw new Error(`Failed to load world geometry (${res.status})`);
    this.countries = (await res.json()) as CountryData[];
    this.countriesByIso.clear();
    for (const c of this.countries) {
      if (c.c) this.countriesByIso.set(c.c.toUpperCase(), c);
    }
    this.buildBaseWorldMap();
    this.lastHighlightSig = "__force__";
    this.dirty = true;
    return this.countries;
  }

  public async loadStates(): Promise<StateData[]> {
    if (this.states.length > 0) return this.states;
    const res = await fetch("/data/states-lite.json");
    if (!res.ok) throw new Error(`Failed to load state geometry (${res.status})`);
    this.states = (await res.json()) as StateData[];
    this.statesById.clear();
    for (const s of this.states) {
      this.statesById.set(s.id.toUpperCase(), s);
    }
    if (this.countries.length > 0) {
      this.paintStateBordersOntoMap();
    }
    this.lastHighlightSig = "__force__";
    this.dirty = true;
    return this.states;
  }

  public setShowStateBorders(show: boolean): void {
    if (this.showStateBorders === show) return;
    this.showStateBorders = show;
    this.lastHighlightSig = "__force__";
    this.dirty = true;
  }

  private paintBaseOceanOnly(): void {
    const ctx = this.earthCtx;
    const W = this.earthCanvas.width;
    const H = this.earthCanvas.height;
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#041634");
    grad.addColorStop(0.5, "#0a3269");
    grad.addColorStop(1, "#04142c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    this.earthTexture.needsUpdate = true;
  }

  private buildBaseWorldMap(): void {
    const ctx = this.baseMapCanvas.getContext("2d")!;
    const W = this.baseMapCanvas.width;
    const H = this.baseMapCanvas.height;

    // Deep high-contrast satellite ocean gradient + subtle vignette bands
    const oceanGrad = ctx.createLinearGradient(0, 0, 0, H);
    oceanGrad.addColorStop(0, "#04132b");
    oceanGrad.addColorStop(0.22, "#07224d");
    oceanGrad.addColorStop(0.5, "#0b3975");
    oceanGrad.addColorStop(0.78, "#07224d");
    oceanGrad.addColorStop(1, "#031026");
    ctx.fillStyle = oceanGrad;
    ctx.fillRect(0, 0, W, H);

    // Faint cartographic coordinate grid
    ctx.strokeStyle = "rgba(148, 197, 255, 0.06)";
    ctx.lineWidth = 1.2;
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

    // Coastal shallow turquoise bathymetry shelf glow
    ctx.save();
    ctx.strokeStyle = "rgba(56, 189, 248, 0.28)";
    ctx.lineWidth = 11;
    ctx.lineJoin = "round";
    for (const country of this.countries) {
      for (const ring of country.r) {
        drawPolygonPath(ctx, ring, W, H);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Rich satellite terrain latitude biomes + crisp smoothed white national borders
    ctx.save();
    const landGrad = ctx.createLinearGradient(0, 0, 0, H);
    landGrad.addColorStop(0.0, "#e2e8f0"); // High Arctic snow
    landGrad.addColorStop(0.16, "#3a5c44"); // Boreal forest
    landGrad.addColorStop(0.28, "#476a45"); // Temperate
    landGrad.addColorStop(0.37, "#7c724c"); // Arid subtropics
    landGrad.addColorStop(0.5, "#31633c"); // Equatorial rainforest
    landGrad.addColorStop(0.64, "#746b48"); // Southern drylands
    landGrad.addColorStop(0.84, "#3b5f43");
    landGrad.addColorStop(0.95, "#e2e8f0"); // Antarctica
    ctx.fillStyle = landGrad;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 2.0;
    ctx.lineJoin = "round";

    for (const country of this.countries) {
      for (const ring of country.r) {
        drawPolygonPath(ctx, ring, W, H);
        ctx.fill();
        ctx.stroke();
      }
    }
    ctx.restore();

    // Populate bump map canvas so continents rise cleanly above ocean plane under lighting
    const bumpCanvas = this.bumpTexture.image as HTMLCanvasElement;
    const bCtx = bumpCanvas.getContext("2d")!;
    bCtx.fillStyle = "#202020";
    bCtx.fillRect(0, 0, bumpCanvas.width, bumpCanvas.height);
    bCtx.fillStyle = "#b0b0b0";
    for (const country of this.countries) {
      for (const ring of country.r) {
        drawPolygonPath(bCtx, ring, bumpCanvas.width, bumpCanvas.height);
        bCtx.fill();
      }
    }
    this.bumpTexture.needsUpdate = true;

    if (this.states.length > 0) {
      this.paintStateBordersOntoMap();
    } else {
      const sCtx = this.baseMapStatesCanvas.getContext("2d")!;
      sCtx.drawImage(this.baseMapCanvas, 0, 0);
    }

    this.earthCtx.drawImage(
      this.showStateBorders && this.states.length > 0 ? this.baseMapStatesCanvas : this.baseMapCanvas,
      0,
      0,
    );
    this.earthTexture.needsUpdate = true;
  }

  private paintStateBordersOntoMap(): void {
    const sCtx = this.baseMapStatesCanvas.getContext("2d")!;
    const W = this.baseMapStatesCanvas.width;
    const H = this.baseMapStatesCanvas.height;
    sCtx.drawImage(this.baseMapCanvas, 0, 0);

    sCtx.save();
    sCtx.strokeStyle = "rgba(255, 255, 255, 0.24)";
    sCtx.lineWidth = 1.0;
    sCtx.lineJoin = "round";
    for (const st of this.states) {
      for (const ring of st.r) {
        if (ring.length < 3) continue;
        drawPolygonPath(sCtx, ring, W, H, 0, 1);
        sCtx.stroke();
      }
    }
    sCtx.restore();
  }

  private applyHighlights(highlights: CountryHighlight[]): void {
    const sig = `${this.showStateBorders ? 1 : 0}|${highlights.map((h) => `${h.iso}:${h.style}`).join("|")}`;
    if (sig === this.lastHighlightSig || this.countries.length === 0) return;
    this.lastHighlightSig = sig;

    const ctx = this.earthCtx;
    const W = this.earthCanvas.width;
    const H = this.earthCanvas.height;
    ctx.drawImage(
      this.showStateBorders && this.states.length > 0 ? this.baseMapStatesCanvas : this.baseMapCanvas,
      0,
      0,
    );

    for (const hl of highlights) {
      const key = hl.iso.toUpperCase();
      const country = hl.kind === "state" ? undefined : this.countriesByIso.get(key);
      const state = country ? undefined : this.statesById.get(key);
      const rings = country?.r ?? state?.r;
      if (!rings) continue;

      const flagIso = resolveHighlightFlagIso(hl);
      for (const ring of rings) {
        if (ring.length < 3) continue;
        ctx.save();
        const box = drawPolygonPath(ctx, ring, W, H, 0, state ? 1 : 2);
        ctx.clip();
        const bw = Math.max(8, box.maxX - box.minX);
        const bh = Math.max(8, box.maxY - box.minY);
        fillCountryPolygon(ctx, flagIso, hl.style, box.minX, box.minY, bw, bh);
        ctx.restore();

        // Crisp highlighted border glow
        ctx.save();
        drawPolygonPath(ctx, ring, W, H, 0, state ? 1 : 2);
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = state ? 3.4 : 4.2;
        ctx.shadowColor = state ? "rgba(52, 211, 153, 0.95)" : "rgba(56, 189, 248, 0.95)";
        ctx.shadowBlur = 10;
        ctx.stroke();
        ctx.restore();
      }
    }
    this.earthTexture.needsUpdate = true;
  }

  private clearDynamicMeshes(): void {
    for (const item of this.cachedArcs) {
      this.dynamicGroup.remove(item.group);
      item.group.traverse((child) => {
        if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
        const mat = (child as THREE.Mesh).material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else if (mat) mat.dispose();
      });
    }
    this.cachedArcs = [];
  }

  private ensureArcMeshes(arcs: FlightArc[]): void {
    const sig = arcs
      .map((a) => `${a.id}:${a.fromLat},${a.fromLon}->${a.toLat},${a.toLon}:${a.vehicle}:${a.color}:${a.contrail}`)
      .join("|");
    if (sig === this.lastArcSig) return;
    this.lastArcSig = sig;
    this.clearDynamicMeshes();

    for (const arc of arcs) {
      const p0 = latLonToVec3(arc.fromLat, arc.fromLon, EARTH_RADIUS * 1.006);
      const p1 = latLonToVec3(arc.toLat, arc.toLon, EARTH_RADIUS * 1.006);
      const chordDist = p0.distanceTo(p1);
      const peakLift = Math.min(2.6, Math.max(0.45, chordDist * 0.25));

      const pts: THREE.Vector3[] = [];
      const steps = 64;
      for (let i = 0; i <= steps; i++) {
        const s = i / steps;
        const v = new THREE.Vector3().lerpVectors(p0, p1, s).normalize();
        const lift = arc.vehicle === "ship" ? 0.05 : Math.sin(s * Math.PI) * peakLift + 0.05;
        pts.push(v.multiplyScalar(EARTH_RADIUS + lift));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const group = new THREE.Group();

      // Persistent glowing dotted trajectory curve
      const tubeGeo = new THREE.TubeGeometry(curve, 56, 0.032, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: arc.color,
        transparent: true,
        opacity: 0.45,
      });
      group.add(new THREE.Mesh(tubeGeo, tubeMat));

      // Persistent endpoint beacon rings (pulsed smoothly via scale!)
      const rings: THREE.Mesh[] = [];
      for (const endPos of [p0, p1]) {
        const ringGeo = new THREE.RingGeometry(0.11, 0.22, 28);
        const ringMat = new THREE.MeshBasicMaterial({
          color: arc.color,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        const n = endPos.clone().normalize();
        ring.position.copy(n.clone().multiplyScalar(EARTH_RADIUS + 0.055));
        ring.lookAt(n.clone().multiplyScalar(EARTH_RADIUS + 2));
        group.add(ring);
        rings.push(ring);
      }

      // Reusable 24-segment dynamic contrail ribbon (zero allocation per frame!)
      const trailCount = 24;
      const trailPositions = new Float32Array(trailCount * 3);
      const trailGeo = new THREE.BufferGeometry();
      trailGeo.setAttribute("position", new THREE.BufferAttribute(trailPositions, 3));
      const trailLine = new THREE.Line(
        trailGeo,
        new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.9 }),
      );
      trailLine.visible = arc.contrail;
      group.add(trailLine);

      // Persistent sculpted 3D Fighter Jet / Stealth / Ship / Missile
      const vehicle = createVehicleMesh(arc.vehicle, arc.color);
      group.add(vehicle);

      this.dynamicGroup.add(group);
      this.cachedArcs.push({
        arc,
        curve,
        group,
        rings,
        vehicle,
        trailLine,
        trailPositions,
      });
    }
  }

  private updateArcTransforms(cueProgress: number, camDist: number, timeSec: number): void {
    const vehicleScale = THREE.MathUtils.clamp((camDist - EARTH_RADIUS) * 0.068, 0.42, 1.18);
    const pulse = 1 + Math.sin(timeSec * 5.2) * 0.22;

    for (const item of this.cachedArcs) {
      const travel = THREE.MathUtils.clamp(cueProgress * 0.94, 0.01, 0.98);
      item.curve.getPointAt(travel, _curPos);
      item.curve.getPointAt(Math.min(1, travel + 0.018), _nextPos);

      item.vehicle.position.copy(_curPos);
      item.vehicle.up.copy(_curPos).normalize();
      item.vehicle.lookAt(_nextPos);
      item.vehicle.scale.setScalar(vehicleScale);

      for (const r of item.rings) r.scale.setScalar(pulse);

      if (item.arc.contrail) {
        const startU = Math.max(0, travel - 0.36);
        const segs = item.trailPositions.length / 3;
        for (let k = 0; k < segs; k++) {
          const u = startU + (travel - startU) * (k / (segs - 1));
          item.curve.getPointAt(u, _worldPt);
          item.trailPositions[k * 3] = _worldPt.x;
          item.trailPositions[k * 3 + 1] = _worldPt.y;
          item.trailPositions[k * 3 + 2] = _worldPt.z;
        }
        item.trailLine.geometry.attributes.position.needsUpdate = true;
      }
    }
  }

  public markDirty(): void {
    this.dirty = true;
  }

  public consumeDirty(): boolean {
    const d = this.dirty;
    this.dirty = false;
    return d;
  }

  public setManualCamera(lat: number, lon: number, dist: number, tilt = 0.45): void {
    this.manualOverride = true;
    this.currentLat = lat;
    this.currentLon = lon;
    this.currentDist = dist;
    this.currentTilt = tilt;
    this.dirty = true;
  }

  public getCurrentCamera(): { lat: number; lon: number; distance: number; tilt: number } {
    return {
      lat: Number(this.currentLat.toFixed(2)),
      lon: Number(this.currentLon.toFixed(2)),
      distance: Number(this.currentDist.toFixed(2)),
      tilt: Number(this.currentTilt.toFixed(2)),
    };
  }

  public setOnCameraChange(
    cb: ((cam: { lat: number; lon: number; distance: number; tilt: number }) => void) | null,
  ): void {
    this.onCameraChangeCb = cb;
  }

  public releaseManualCamera(): void {
    this.manualOverride = false;
    this.dirty = true;
  }

  public renderFrame(cues: GlobeCue[], time: number, playing: boolean): void {
    if (this.disposed || cues.length === 0) return;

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

    const cueElapsed = Math.max(0, time - cue.t);
    const cueDur = Math.max(0.5, cue.dur);
    const cueProg = THREE.MathUtils.clamp(cueElapsed / cueDur, 0, 1);

    // Subtle continuous dolly-in + gentle orbital drift inside each cue, plus silky S-curve inter-cue swoop!
    const driftLon = Math.sin(cueProg * Math.PI * 0.5) * 2.2;
    const driftDist = -cueProg * 1.1;
    let camLat = cue.lat + Math.sin(cueProg * Math.PI) * 0.6;
    let camLon = cue.lon + driftLon;
    let camDist = cue.distance + driftDist;
    let camTilt = cue.tilt;

    const transitionWindow = Math.min(1.6, cueDur * 0.36);
    if (nextCue && cueElapsed > cueDur - transitionWindow) {
      const f = THREE.MathUtils.clamp((cueElapsed - (cueDur - transitionWindow)) / transitionWindow, 0, 1);
      // Quintic smootherstep for buttery camera acceleration & deceleration
      const s = f * f * f * (f * (f * 6 - 15) + 10);
      camLat = THREE.MathUtils.lerp(camLat, nextCue.lat, s);
      let dLon = nextCue.lon - camLon;
      if (dLon > 180) dLon -= 360;
      if (dLon < -180) dLon += 360;
      camLon = camLon + dLon * s;
      // Pull out mid-flight to reveal planetary curvature while swooping!
      camDist = THREE.MathUtils.lerp(camDist, nextCue.distance, s) + Math.sin(s * Math.PI) * 4.5;
      camTilt = THREE.MathUtils.lerp(cue.tilt, nextCue.tilt, s);
    }

    if (playing || !this.manualOverride) {
      // Exponential smoothing prevents any sudden single-frame jumps when seeking or switching cues
      const dampK = playing ? 0.28 : 1;
      this.currentLat = THREE.MathUtils.lerp(this.currentLat, camLat, dampK);
      this.currentLon = THREE.MathUtils.lerp(this.currentLon, camLon, dampK);
      this.currentDist = THREE.MathUtils.lerp(this.currentDist, camDist, dampK);
      this.currentTilt = THREE.MathUtils.lerp(this.currentTilt, camTilt, dampK);
    }

    this.applyHighlights(cue.highlights);
    this.ensureArcMeshes(cue.arcs);
    const animProg = playing || cueElapsed > 0.05 ? cueProg : 0.48;
    this.updateArcTransforms(animProg, this.currentDist, time);

    // Position camera + offset look target to reveal Earth's blue atmosphere horizon in 9:16!
    _surfDir.copy(latLonToVec3(this.currentLat, this.currentLon, 1)).normalize();
    _camPos.copy(_surfDir).multiplyScalar(this.currentDist);
    _lookTarget.copy(_surfDir).multiplyScalar(EARTH_RADIUS * 0.66);
    _lookTarget.y += this.currentTilt * 3.8;

    this.camera.position.copy(_camPos);
    this.camera.up.copy(_upVec);
    this.camera.lookAt(_lookTarget);

    this.glRenderer.render(this.scene, this.camera);

    // Compose WebGL Earth + Crisp Broadcast Graphics
    const g = this.ctx;
    const cw = this.displayCanvas.width;
    const ch = this.displayCanvas.height;
    g.drawImage(this.glRenderer.domElement, 0, 0, cw, ch);

    const topGrad = g.createLinearGradient(0, 0, 0, ch * 0.14);
    topGrad.addColorStop(0, "rgba(2, 6, 23, 0.72)");
    topGrad.addColorStop(1, "rgba(2, 6, 23, 0)");
    g.fillStyle = topGrad;
    g.fillRect(0, 0, cw, ch * 0.14);

    const botGrad = g.createLinearGradient(0, ch * 0.76, 0, ch);
    botGrad.addColorStop(0, "rgba(2, 6, 23, 0)");
    botGrad.addColorStop(1, "rgba(2, 6, 23, 0.88)");
    g.fillStyle = botGrad;
    g.fillRect(0, ch * 0.76, cw, ch * 0.24);

    // Project 3D Map Marker Labels cleanly onto screen
    for (const lbl of cue.mapLabels) {
      _worldPt.copy(latLonToVec3(lbl.lat, lbl.lon, EARTH_RADIUS * 1.03));
      _toCam.copy(_camPos).sub(_worldPt).normalize();
      _surfNorm.copy(_worldPt).normalize();
      if (_toCam.dot(_surfNorm) < 0.08) continue;

      const proj = _worldPt.clone().project(this.camera);
      if (proj.z >= 1) continue;
      const sx = ((proj.x + 1) / 2) * cw;
      const sy = ((1 - proj.y) / 2) * ch;

      g.save();
      const fSize = Math.round(cw * 0.042);
      g.font = `900 ${fSize}px "Plus Jakarta Sans", "Inter", sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.lineJoin = "round";
      g.lineWidth = Math.max(5, Math.round(fSize * 0.24));
      g.strokeStyle = "rgba(2, 6, 23, 0.94)";
      g.strokeText(lbl.text.toUpperCase(), sx, sy);
      g.fillStyle = lbl.color || "#ffffff";
      g.fillText(lbl.text.toUpperCase(), sx, sy);
      g.restore();
    }

    if (cue.newsCard.enabled) {
      this.drawNewsCard(g, cue.newsCard, cw, ch);
    }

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
    const cardH = portrait ? 172 : 152;
    const margin = Math.round(cw * 0.045);

    const x = card.position.endsWith("right") ? cw - cardW - margin : margin;
    const y = card.position.startsWith("bottom")
      ? ch - cardH - (portrait ? 210 : 120)
      : Math.round(ch * (portrait ? 0.06 : 0.06));

    g.save();
    g.shadowColor = "rgba(0, 0, 0, 0.65)";
    g.shadowBlur = 24;
    g.fillStyle = "rgba(10, 14, 24, 0.94)";
    g.strokeStyle = "rgba(255, 255, 255, 0.16)";
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(x, y, cardW, cardH, 18);
    g.fill();
    g.stroke();
    g.shadowBlur = 0;

    g.fillStyle = "#ef4444";
    g.beginPath();
    g.arc(x + 24, y + 26, 6, 0, Math.PI * 2);
    g.fill();

    g.font = `800 16px "JetBrains Mono", monospace`;
    g.fillStyle = "#f8fafc";
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText((card.tag || "BREAKING UPDATE").toUpperCase().slice(0, 34), x + 38, y + 26);

    if (card.source) {
      g.font = `700 13px "JetBrains Mono", monospace`;
      g.fillStyle = "#38bdf8";
      g.textAlign = "right";
      g.fillText(card.source.toUpperCase().slice(0, 16), x + cardW - 18, y + 26);
    }

    g.strokeStyle = "rgba(255, 255, 255, 0.1)";
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x + 18, y + 46);
    g.lineTo(x + cardW - 18, y + 46);
    g.stroke();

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
        img.onload = () => {
          this.dirty = true;
        };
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
    this.dragState = { x: e.clientX, y: e.clientY, moved: false };
    this.manualOverride = true;
  };

  private onPointerMove = (e: PointerEvent) => {
    if (!this.dragState) return;
    const dx = e.clientX - this.dragState.x;
    const dy = e.clientY - this.dragState.y;
    const moved = this.dragState.moved || Math.hypot(dx, dy) > 2;
    this.dragState = { x: e.clientX, y: e.clientY, moved };
    const sens = Math.max(0.08, (this.currentDist - EARTH_RADIUS) * 0.036);
    this.currentLon -= dx * sens;
    if (this.currentLon > 180) this.currentLon -= 360;
    if (this.currentLon < -180) this.currentLon += 360;
    this.currentLat = THREE.MathUtils.clamp(this.currentLat + dy * sens, -82, 82);
    this.dirty = true;
  };

  private onPointerUp = () => {
    if (this.dragState?.moved) {
      this.onCameraChangeCb?.(this.getCurrentCamera());
    }
    this.dragState = null;
  };

  private onWheel = (e: WheelEvent) => {
    e.preventDefault();
    this.manualOverride = true;
    const factor = e.deltaY > 0 ? 1.07 : 0.93;
    this.currentDist = THREE.MathUtils.clamp(this.currentDist * factor, 12.6, 36.0);
    this.dirty = true;
    this.onCameraChangeCb?.(this.getCurrentCamera());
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
      : MediaRecorder.isTypeSupported("video/webm")
        ? "video/webm"
        : "";
    this.recordedChunks = [];
    const rec = mime
      ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 6_000_000 })
      : new MediaRecorder(stream);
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
    this.bumpTexture.dispose();
    this.earthMesh.geometry.dispose();
    (this.earthMesh.material as THREE.Material).dispose();
    this.glRenderer.dispose();
  }
}
