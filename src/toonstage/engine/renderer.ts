import * as THREE from 'three';
import type { PropPartDef, SceneData, SetId, StageObject } from '../types/studio';
import { captionAt, evaluateCamera, lastAt, poseCharacter } from './animation';
import { StudioAudio } from './audio';
import { buildCharacterGroup, preloadDefaultModels } from './characterBuilder';
import { SETS } from './constants';
import { StageEnvironment } from './environment';
import { MocapController } from './mocap';
import {
  buildCauliflowerRowGroup,
  buildPropGroup,
  buildSoilCutawayGroup,
  buildVariantPropDef,
  createSelectionRing,
  disposeObjectSubtree,
} from './propBuilder';
import { createContactShadowTexture, createProceduralHdriTexture } from './textures';

export interface EngineCallbacks {
  onTimeUpdate: (time: number) => void;
  onPlayStateChange: (playing: boolean) => void;
  onSelectObject: (id: number | null) => void;
  onContextMenuObject?: (id: number, clientX: number, clientY: number) => void;
  onSceneMutated: (scene: SceneData, commitUndo?: boolean) => void;
  onExportUpdate: (info: {
    active: boolean;
    elapsed: number;
    total: number;
    format: string;
    statusText: string;
  }) => void;
  onToast: (message: string) => void;
}

const _projVec = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class ToonStageEngine {
  private displayCanvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private glRenderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private env: StageEnvironment;
  private grid: THREE.GridHelper;
  private selectionRing: THREE.Mesh;
  private contactShadowTex: THREE.CanvasTexture;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private isSoftwareGl: boolean;

  private meshes = new Map<number, THREE.Group>();
  private motionNodes: THREE.Object3D[] = [];
  private dirty = true;
  private audio = new StudioAudio();
  public mocap = new MocapController();

  public connectMicStream(stream: MediaStream): void {
    this.audio.connectMicStream(stream);
  }

  private sceneData: SceneData;
  private propsLibrary: Record<string, PropPartDef[]>;
  private selectedId: number | null = null;
  private time = 0;
  private playing = false;
  private loopPlayback = false;
  private tall = false;
  private gridOn = true;
  private pinMode = false;
  private pins: [number, number][] = [];
  private mocapArmed = false;

  private freeCam: [number, number, number, number, number, number] | null = null;
  private lastCam: [number, number, number, number, number, number] = [0, 3.6, 13.5, 0, 1.5, 0];
  private dragState: {
    x: number;
    y: number;
    objId: number | null;
    moved: boolean;
    mutated: boolean;
    panMode?: boolean;
  } | null = null;

  private recorder: MediaRecorder | null = null;
  private exportCancelled = false;
  private rafId = 0;
  private prevNow = performance.now();
  private speechBeat = 0;
  private uiTick = 0;
  private disposed = false;
  private envCache = new Map<SetId, THREE.Texture>();
  private pmremGenerator: THREE.PMREMGenerator | null = null;
  private lastSpokenKey = '';

  private cb: EngineCallbacks;

  constructor(
    displayCanvas: HTMLCanvasElement,
    initialScene: SceneData,
    initialProps: Record<string, PropPartDef[]>,
    initialTall: boolean,
    callbacks: EngineCallbacks,
  ) {
    this.displayCanvas = displayCanvas;
    this.ctx = displayCanvas.getContext('2d')!;
    this.sceneData = initialScene;
    this.propsLibrary = initialProps;
    this.tall = initialTall;
    this.cb = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.glRenderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    this.glRenderer.outputColorSpace = THREE.SRGBColorSpace;
    this.glRenderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.glRenderer.toneMappingExposure = 1.06;
    this.glRenderer.shadowMap.enabled = !this.isSoftwareGl;
    this.glRenderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();

    const maxAniso = this.glRenderer.capabilities.getMaxAnisotropy();
    this.camera = new THREE.PerspectiveCamera(40, initialTall ? 9 / 16 : 16 / 9, 0.1, 200);
    this.env = new StageEnvironment(this.scene, maxAniso);
    this.contactShadowTex = createContactShadowTexture();

    this.grid = new THREE.GridHelper(32, 32, 0xf59e0b, 0xffffff);
    this.grid.position.y = 0.032;
    const gridMats = Array.isArray(this.grid.material) ? this.grid.material : [this.grid.material];
    gridMats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.65;
      m.depthWrite = false;
    });
    this.scene.add(this.grid);

    this.selectionRing = createSelectionRing();
    this.selectionRing.visible = false;
    this.scene.add(this.selectionRing);

    this.setAspect(initialTall);
    this.env.applySet(this.scene, initialScene.set);
    this.applyHdriEnvironment(initialScene.set);
    this.updateGridStyle(initialScene.set);
    preloadDefaultModels();
    this.rebuildObjects();
    this.attachEvents();

    if (!this.isSoftwareGl) {
      this.glRenderer.compile(this.scene, this.camera);
    }

    this.renderFrame();
    this.prevNow = performance.now();
    this.scheduleNextTick();
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.glRenderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush?.();
      const poll = () => {
        if (this.disposed) return;
        if (sync && gl.getSyncParameter(sync, gl.SYNC_STATUS) === gl.UNSIGNALED) {
          this.rafId = window.setTimeout(poll, 6);
        } else {
          if (sync) gl.deleteSync(sync);
          this.rafId = window.setTimeout(() => this.loop(), 40);
        }
      };
      this.rafId = window.setTimeout(poll, 6);
    } else {
      this.rafId = requestAnimationFrame(() => this.loop());
    }
  }

  private loop(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.prevNow) / 1000);
    this.prevNow = now;

    const totalLen = this.getDuration();
    if (this.playing) {
      this.time += dt;
      const cap = captionAt(this.sceneData.caps, this.time);
      const isRec = Boolean(this.recorder && this.recorder.state === 'recording');
      if (cap) {
        const capKey = `${cap.t.toFixed(2)}:${cap.who}:${cap.text}`;
        if (capKey !== this.lastSpokenKey) {
          this.lastSpokenKey = capKey;
          if (!isRec) {
            this.audio.speakLine(cap.text, cap.who);
          }
        }
        if (this.time - cap.t < Math.min(cap.dur ?? 2.6, cap.text.length * 0.065)) {
          this.speechBeat += dt;
          if (this.speechBeat > 0.1) {
            this.speechBeat = 0;
            this.audio.blip(cap.who);
          }
        }
      } else {
        this.lastSpokenKey = '';
      }

      if (this.recorder && this.recorder.state === 'recording') {
        this.cb.onExportUpdate({
          active: true,
          elapsed: Math.min(this.time, totalLen),
          total: totalLen,
          format: this.recorder.mimeType || 'video/webm',
          statusText: 'Recording stage video...',
        });
      }

      if (this.time >= totalLen) {
        if (this.loopPlayback && (!this.recorder || this.recorder.state !== 'recording')) {
          this.time = 0;
        } else {
          this.time = totalLen;
          this.playing = false;
          this.cb.onPlayStateChange(false);
          if (this.recorder && this.recorder.state === 'recording') {
            this.recorder.stop();
          }
        }
      }

      this.uiTick += dt;
      if (this.uiTick >= 0.04) {
        this.uiTick = 0;
        this.cb.onTimeUpdate(this.time);
      }
    }

    const isRec = Boolean(this.recorder && this.recorder.state === 'recording');
    const needsFrame =
      this.dirty ||
      this.playing ||
      this.mocap.active ||
      this.dragState !== null ||
      isRec;

    if (needsFrame) {
      this.dirty = false;
      if (this.playing) {
        this.env.update(this.time);
      }
      this.renderFrame();
    }
    this.scheduleNextTick();
  }

  public getDuration(): number {
    return this.sceneData.len || 30;
  }

  public getCurrentCamera(): [number, number, number, number, number, number] {
    return [...this.lastCam];
  }

  public syncState(
    sceneData: SceneData,
    propsLibrary: Record<string, PropPartDef[]>,
    selectedId: number | null,
    rebuild: boolean,
  ): void {
    const setChanged = this.sceneData.set !== sceneData.set;
    this.sceneData = sceneData;
    this.propsLibrary = propsLibrary;
    this.selectedId = selectedId;
    if (setChanged) {
      this.env.applySet(this.scene, sceneData.set);
      this.applyHdriEnvironment(sceneData.set);
      this.updateGridStyle(sceneData.set);
    }
    if (rebuild) {
      this.rebuildObjects();
    }
    this.dirty = true;
  }

  public setTime(t: number): void {
    this.time = Math.max(0, Math.min(this.getDuration(), t));
    this.freeCam = null;
    this.lastSpokenKey = '';
    this.audio.stopVoice();
    this.dirty = true;
    this.cb.onTimeUpdate(this.time);
  }

  public setPlaying(playing: boolean): void {
    if (playing) {
      this.audio.ensure();
      if (this.time >= this.getDuration() - 0.05) {
        this.time = 0;
      }
      this.freeCam = null;
    } else {
      this.audio.stopVoice();
    }
    this.lastSpokenKey = '';
    this.playing = playing;
    this.dirty = true;
    this.cb.onPlayStateChange(playing);
  }

  public setLoop(loop: boolean): void {
    this.loopPlayback = loop;
  }

  public setMuted(muted: boolean): void {
    this.audio.muted = muted;
    if (muted) this.audio.stopVoice();
  }

  public setAiVoice(enabled: boolean): void {
    this.audio.aiVoice = enabled;
    if (!enabled) this.audio.stopVoice();
  }

  private updateGridStyle(setId: string): void {
    const mats = Array.isArray(this.grid.material) ? this.grid.material : [this.grid.material];
    const isBright = setId === 'Beach' || setId === 'Room';
    const color = isBright ? 0x4a3520 : 0xffffff;
    const opacity = setId === 'Night' || setId === 'Studio' ? 0.42 : isBright ? 0.48 : 0.62;
    this.grid.geometry.dispose();
    const fresh = new THREE.GridHelper(32, 32, 0xf59e0b, color);
    this.grid.geometry = fresh.geometry;
    const freshMats = Array.isArray(fresh.material) ? fresh.material : [fresh.material];
    freshMats.forEach((m) => {
      m.transparent = true;
      m.opacity = opacity;
      m.depthWrite = false;
    });
    this.grid.material = fresh.material;
    mats.forEach((m) => m.dispose());
  }

  public setGrid(on: boolean): void {
    this.gridOn = on;
    this.dirty = true;
  }

  public setMocapArmed(armed: boolean): void {
    this.mocapArmed = armed;
    this.dirty = true;
  }

  public resetFreeCam(): void {
    this.freeCam = null;
    this.dirty = true;
  }

  public zoomCamera(factor: number): void {
    this.orbit(0, 0, factor);
    this.dirty = true;
  }

  public setAspect(tall: boolean): void {
    this.tall = tall;
    const w = tall ? 720 : 1280;
    const h = tall ? 1280 : 720;
    this.displayCanvas.width = w;
    this.displayCanvas.height = h;
    this.glRenderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  }

  public startPinPath(): boolean {
    const obj = this.sceneData.objs.find((o) => o.id === this.selectedId && o.char);
    if (!obj) {
      this.cb.onToast('Select a character first to pin a walk path.');
      return false;
    }
    this.pinMode = true;
    this.pins = [];
    this.setPlaying(false);
    this.freeCam = [0, 14, 10, 0, 0, 0];
    this.dirty = true;
    this.cb.onToast('Click the stage grid to drop path pins, then click Finish Path.');
    return true;
  }

  public finishPinPath(): boolean {
    this.pinMode = false;
    const walker = this.sceneData.objs.find((o) => o.id === this.selectedId && o.char);
    if (walker && this.pins.length > 1) {
      let t = Math.round(this.time * 10) / 10;
      const kept = walker.moves.filter((k) => k.t < t);
      if (kept.length === 0) {
        walker.x = this.pins[0][0];
        walker.z = this.pins[0][1];
      }
      this.pins.forEach(([x, z], i) => {
        if (i > 0) {
          const dist = Math.hypot(x - this.pins[i - 1][0], z - this.pins[i - 1][1]);
          t += Math.max(0.4, dist / 1.7);
        }
        kept.push({ t: Math.round(t * 10) / 10, x, z });
      });
      walker.moves = kept;
      if ((this.sceneData.len || 30) < t + 2) {
        this.sceneData.len = Math.ceil(t + 2);
      }
      this.cb.onSceneMutated({ ...this.sceneData, objs: [...this.sceneData.objs] }, true);
      this.cb.onToast('Walking path saved! Press Play to preview.');
    } else if (this.pins.length === 1) {
      this.cb.onToast('A path needs at least 2 pins.');
    }
    this.pins = [];
    this.freeCam = null;
    this.dirty = true;
    return false;
  }

  public cancelPinPath(): void {
    this.pinMode = false;
    this.pins = [];
    this.freeCam = null;
    this.dirty = true;
  }

  public async startExport(): Promise<void> {
    if (this.recorder && this.recorder.state === 'recording') {
      this.exportCancelled = false;
      this.recorder.stop();
      return;
    }
    if (typeof MediaRecorder === 'undefined' || !this.displayCanvas.captureStream) {
      this.cb.onToast('Video export is not supported in this browser. Try Chrome or Edge.');
      return;
    }

    this.audio.ensure();
    this.exportCancelled = false;
    const stream = this.displayCanvas.captureStream(30);
    const audioTrack = this.audio.getStreamTrack();
    if (audioTrack) stream.addTrack(audioTrack);

    const mimeType = MediaRecorder.isTypeSupported('video/mp4')
      ? 'video/mp4'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
        ? 'video/webm;codecs=vp9,opus'
        : 'video/webm';

    const chunks: Blob[] = [];
    const rec = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 6_000_000,
    });
    this.recorder = rec;

    rec.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    rec.onstop = () => {
      this.setPlaying(false);
      stream.getTracks().forEach((tr) => tr.stop());
      this.cb.onExportUpdate({
        active: false,
        elapsed: 0,
        total: this.getDuration(),
        format: mimeType,
        statusText: '',
      });
      if (this.exportCancelled) {
        this.cb.onToast('Export cancelled.');
        return;
      }
      const ext = mimeType.includes('mp4') ? 'mp4' : 'webm';
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `toon-stage-${this.tall ? 'short' : 'video'}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      this.cb.onToast('Video exported and downloaded!');
    };

    this.freeCam = null;
    this.time = 0;
    this.cb.onTimeUpdate(0);
    rec.start(250);
    this.setPlaying(true);
    this.cb.onExportUpdate({
      active: true,
      elapsed: 0,
      total: this.getDuration(),
      format: mimeType,
      statusText: 'Recording stage video...',
    });
  }

  public cancelExport(): void {
    this.exportCancelled = true;
    if (this.recorder && this.recorder.state === 'recording') {
      this.recorder.stop();
    }
  }

  public captureSnapshot(): void {
    this.renderFrame();
    const url = this.displayCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `toon-stage-frame-${this.time.toFixed(1)}s.png`;
    a.click();
    this.cb.onToast('Snapshot PNG saved.');
  }

  public rebuildObjects(): void {
    this.meshes.forEach((m) => {
      disposeObjectSubtree(m);
      this.scene.remove(m);
    });
    this.meshes.clear();
    this.motionNodes = [];

    for (const o of this.sceneData.objs) {
      let group: THREE.Group | null = null;
      if (o.char) {
        group = buildCharacterGroup(o.type, this.contactShadowTex, () => {
          this.dirty = true;
          if (!this.disposed && !this.playing) {
            requestAnimationFrame(() => {
              if (!this.disposed) this.renderFrame();
            });
          }
        });
      } else if (o.type === 'SoilCutaway' || o.type.startsWith('SoilCutaway~')) {
        group = buildSoilCutawayGroup(this.contactShadowTex);
      } else if (o.type === 'CauliflowerRow' || o.type.startsWith('CauliflowerRow~')) {
        group = buildCauliflowerRowGroup(this.contactShadowTex);
      } else {
        let def: PropPartDef[] | undefined | null = this.propsLibrary[o.type];
        if (!def && o.type.includes('~')) {
          def = buildVariantPropDef(o.type, this.propsLibrary);
        }
        if (def) {
          group = buildPropGroup(def, this.contactShadowTex);
        }
      }
      if (!group) continue;
      group.userData.id = o.id;
      group.traverse((n) => {
        if (n.userData.mo) this.motionNodes.push(n);
      });
      this.scene.add(group);
      this.meshes.set(o.id, group);
    }
    this.dirty = true;
  }

  private orbit(yawDelta: number, pitchDelta: number, zoomFactor: number): void {
    const v = this.freeCam || this.lastCam;
    const dx = v[0] - v[3];
    const dy = v[1] - v[4];
    const dz = v[2] - v[5];
    const r = Math.hypot(dx, dy, dz) || 1;
    const yaw = Math.atan2(dx, dz) + yawDelta;
    const pitch = Math.max(-0.2, Math.min(1.48, Math.asin(Math.max(-1, Math.min(1, dy / r))) + pitchDelta));
    const nr = Math.max(1.2, Math.min(45, r * zoomFactor));
    this.freeCam = [
      v[3] + Math.sin(yaw) * Math.cos(pitch) * nr,
      Math.max(0.25, v[4] + Math.sin(pitch) * nr),
      v[5] + Math.cos(yaw) * Math.cos(pitch) * nr,
      v[3],
      v[4],
      v[5],
    ];
    this.dirty = true;
  }

  public panCamera(dxPx: number, dyPx: number): void {
    const v = this.freeCam || this.lastCam;
    const vx = v[3] - v[0];
    const vy = v[4] - v[1];
    const vz = v[5] - v[2];
    const dist = Math.hypot(vx, vy, vz) || 5;
    const right = new THREE.Vector3(-vz, 0, vx).normalize();
    const speed = dist * 0.0018;
    const moveX = -right.x * dxPx * speed;
    const moveZ = -right.z * dxPx * speed;
    const moveY = dyPx * speed;
    this.freeCam = [
      v[0] + moveX,
      Math.max(0.25, v[1] + moveY),
      v[2] + moveZ,
      v[3] + moveX,
      Math.max(0, v[4] + moveY),
      v[5] + moveZ,
    ];
    this.dirty = true;
  }

  private updatePointerNdc(e: PointerEvent): void {
    const rect = this.displayCanvas.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  }

  private hitGround(): THREE.Vector3 | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hit = this.raycaster.intersectObject(this.env.getGroundMesh(), false)[0];
    return hit ? hit.point : null;
  }

  private hitObjectId(): number | null {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const list = Array.from(this.meshes.values());
    const hit = this.raycaster.intersectObjects(list, true)[0];
    if (!hit) return null;
    let node: THREE.Object3D | null = hit.object;
    while (node && node.userData.id === undefined) {
      node = node.parent;
    }
    return node ? (node.userData.id as number) : null;
  }

  private placeObject(o: StageObject, pt: THREE.Vector3): void {
    const x = Math.round(pt.x * 20) / 20;
    const z = Math.round(pt.z * 20) / 20;
    if (!o.char || (this.time < 0.05 && o.moves.length === 0)) {
      o.x = x;
      o.z = z;
    } else {
      const tNow = Math.round(this.time * 10) / 10;
      const idx = o.moves.findIndex((m) => Math.abs(m.t - tNow) < 0.2);
      if (idx >= 0) {
        o.moves[idx] = { ...o.moves[idx], t: tNow, x, z };
      } else {
        o.moves.push({ t: tNow, x, z });
      }
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    const isPan = e.button === 1 || e.button === 2 || (e.button === 0 && e.shiftKey);
    if (e.button !== 0 && !isPan) return;
    this.updatePointerNdc(e);
    if (this.pinMode && e.button === 0) {
      const pt = this.hitGround();
      if (pt) {
        this.pins.push([Math.round(pt.x * 2) / 2, Math.round(pt.z * 2) / 2]);
        this.dirty = true;
      }
      return;
    }

    const hitId = !isPan ? this.hitObjectId() : null;
    if (hitId !== null) {
      this.selectedId = hitId;
      this.cb.onSelectObject(hitId);
    }
    this.dragState = {
      x: e.clientX,
      y: e.clientY,
      objId: hitId,
      moved: false,
      mutated: false,
      panMode: isPan,
    };
    this.displayCanvas.setPointerCapture(e.pointerId);
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.dragState) return;
    const dx = e.clientX - this.dragState.x;
    const dy = e.clientY - this.dragState.y;
    if (!this.dragState.moved && Math.hypot(dx, dy) < 5) return;
    this.dragState.moved = true;

    if (this.dragState.panMode) {
      this.panCamera(dx, dy);
      this.dragState.x = e.clientX;
      this.dragState.y = e.clientY;
    } else if (this.dragState.objId !== null) {
      const obj = this.sceneData.objs.find((o) => o.id === this.dragState!.objId);
      if (obj) {
        this.updatePointerNdc(e);
        const pt = this.hitGround();
        if (pt) {
          this.placeObject(obj, pt);
          this.dragState.mutated = true;
        }
      }
    } else {
      this.orbit(-dx * 0.0075, dy * 0.006, 1);
      this.dragState.x = e.clientX;
      this.dragState.y = e.clientY;
    }
  };

  private onPointerUp = (): void => {
    if (this.dragState?.mutated) {
      this.cb.onSceneMutated({ ...this.sceneData, objs: [...this.sceneData.objs] }, true);
    }
    this.dragState = null;
    this.dirty = true;
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    this.orbit(0, 0, e.deltaY > 0 ? 1.09 : 0.91);
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
    this.updatePointerNdc(e as unknown as PointerEvent);
    const hitId = this.hitObjectId();
    if (hitId !== null) {
      this.selectedId = hitId;
      this.cb.onSelectObject(hitId);
      this.cb.onContextMenuObject?.(hitId, e.clientX, e.clientY);
    }
  };

  private attachEvents(): void {
    this.displayCanvas.addEventListener('pointerdown', this.onPointerDown);
    this.displayCanvas.addEventListener('pointermove', this.onPointerMove);
    this.displayCanvas.addEventListener('pointerup', this.onPointerUp);
    this.displayCanvas.addEventListener('wheel', this.onWheel, { passive: false });
    this.displayCanvas.addEventListener('contextmenu', this.onContextMenu);
  }

  public renderFrame(): void {
    const live = this.mocap.sample();
    const cap = captionAt(this.sceneData.caps, this.time);

    // Animate cached motion parts without expensive full scene.traverse every frame
    if (this.motionNodes.length > 0 && (this.playing || this.dirty)) {
      const moTime = this.time;
      for (let i = 0; i < this.motionNodes.length; i++) {
        const node = this.motionNodes[i];
        const mo = node.userData.mo as number | undefined;
        if (!mo) continue;
        const base = node.userData.basePos as THREE.Vector3;
        if (mo === 1) node.rotation.z = moTime * 3;
        else if (mo === 2) node.position.x = base.x + Math.sin(moTime * 3) * 0.5;
        else if (mo === 3) node.position.y = base.y + Math.sin(moTime * 5) * 0.3;
        else if (mo === 4) node.rotation.z = Math.sin(moTime * 3) * 0.8;
      }
    }

    // Update all stage objects
    for (const o of this.sceneData.objs) {
      const mesh = this.meshes.get(o.id);
      if (!mesh) continue;
      if (o.char) {
        poseCharacter(
          this.sceneData,
          o,
          mesh,
          this.time,
          Boolean(cap && cap.who === o.id),
          live,
          o.id === this.selectedId,
          this.mocapArmed,
          this.playing,
        );
      } else {
        mesh.position.set(o.x, 0, o.z);
        mesh.rotation.set(0, o.rot, 0);
        const s = o.scale ?? 1;
        mesh.scale.setScalar(s);
      }
    }

    // Selection halo ring (hidden during playback / export)
    const selObj = this.sceneData.objs.find((o) => o.id === this.selectedId);
    const selMesh = selObj ? this.meshes.get(selObj.id) : undefined;
    if (selMesh && !this.playing) {
      this.selectionRing.visible = true;
      this.selectionRing.position.set(selMesh.position.x, 0.032, selMesh.position.z);
      const scale = selObj?.char ? selMesh.scale.x * 1.05 : 1.35 * (selObj?.scale ?? 1);
      this.selectionRing.scale.setScalar(scale);
      const ringMat = this.selectionRing.material as THREE.MeshBasicMaterial;
      ringMat.color.setHex(selObj?.frozen ? 0x38bdf8 : 0xf59e0b);
    } else {
      this.selectionRing.visible = false;
    }

    const isRecording = Boolean(this.recorder && this.recorder.state === 'recording');
    this.grid.visible = this.gridOn && !isRecording;

    // Camera positioning (subject-facing aware + Shorts/16:9 adaptive framing)
    const activeShot = lastAt(this.sceneData.shots, this.time);
    const focusObj = (activeShot?.id ? this.sceneData.objs.find((o) => o.id === activeShot.id) : undefined) ?? selObj;
    const focusMesh = (activeShot?.id ? this.meshes.get(activeShot.id) : undefined) ?? selMesh;

    let cSumX = 0;
    let cSumZ = 0;
    let cCount = 0;
    for (const o of this.sceneData.objs) {
      if (!o.char) continue;
      const m = this.meshes.get(o.id);
      if (m) {
        cSumX += m.position.x;
        cSumZ += m.position.z;
        cCount++;
      }
    }

    const baseHeadY = typeof focusMesh?.userData.headY === 'number'
      ? (focusMesh.userData.headY as number)
      : focusObj?.char
        ? 1.9
        : 1.3;

    const focusPos = {
      x: focusMesh ? focusMesh.position.x : 0,
      z: focusMesh ? focusMesh.position.z : 0,
      yaw: focusMesh ? focusMesh.rotation.y : 0,
      headY: baseHeadY * (focusMesh ? focusMesh.scale.y : 1),
      scaleY: focusMesh ? focusMesh.scale.y : 1,
      centerX: cCount > 0 ? cSumX / cCount : 0,
      centerZ: cCount > 0 ? cSumZ / cCount : 0,
      aspect: this.tall ? 9 / 16 : 16 / 9,
    };

    if (this.freeCam && !this.playing) {
      this.lastCam = [...this.freeCam];
    } else {
      this.lastCam = evaluateCamera(
        this.sceneData.shots,
        this.time,
        focusPos,
        activeShot?.t ?? 0,
      );
    }

    this.camera.position.set(this.lastCam[0], this.lastCam[1], this.lastCam[2]);
    this.camera.lookAt(this.lastCam[3], this.lastCam[4], this.lastCam[5]);

    this.glRenderer.render(this.scene, this.camera);

    const g = this.ctx;
    const cw = this.displayCanvas.width;
    const ch = this.displayCanvas.height;
    g.drawImage(this.glRenderer.domElement, 0, 0, cw, ch);

    // Draw walking path preview for selected character when paused
    if (!this.playing && selObj?.char && selObj.moves.length > 0 && !this.pinMode) {
      const pts = [{ t: 0, x: selObj.x, z: selObj.z }, ...selObj.moves]
        .sort((a, b) => a.t - b.t)
        .map((k) => {
          _projVec.set(k.x, 0.08, k.z).project(this.camera);
          return [((_projVec.x + 1) / 2) * cw, ((1 - _projVec.y) / 2) * ch] as [number, number];
        });
      g.save();
      g.setLineDash([12, 10]);
      g.lineWidth = 4;
      g.strokeStyle = '#f59e0b';
      g.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1])));
      g.stroke();
      g.setLineDash([]);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '700 18px "JetBrains Mono", sans-serif';
      pts.forEach((p, i) => {
        g.fillStyle = '#f59e0b';
        g.beginPath();
        g.arc(p[0], p[1], 14, 0, Math.PI * 2);
        g.fill();
        g.lineWidth = 2.5;
        g.strokeStyle = '#18181b';
        g.stroke();
        g.fillStyle = '#18181b';
        g.fillText(String(i + 1), p[0], p[1] + 0.5);
      });
      g.restore();
    }

    // Draw Pin Path overlay when dropping pins
    if (this.pinMode && this.pins.length > 0) {
      const pts = this.pins.map(([x, z]) => {
        _projVec.set(x, 0.08, z).project(this.camera);
        return [((_projVec.x + 1) / 2) * cw, ((1 - _projVec.y) / 2) * ch] as [number, number];
      });
      g.save();
      g.strokeStyle = '#ef4444';
      g.fillStyle = '#ef4444';
      g.lineWidth = 6;
      g.beginPath();
      pts.forEach((p, idx) => (idx === 0 ? g.moveTo(p[0], p[1]) : g.lineTo(p[0], p[1])));
      g.stroke();
      g.font = '700 22px "Plus Jakarta Sans", sans-serif';
      g.textAlign = 'center';
      pts.forEach((p, i) => {
        g.beginPath();
        g.arc(p[0], p[1], 11, 0, Math.PI * 2);
        g.fill();
        const label = i === 0 ? 'Start' : i === pts.length - 1 ? 'End' : String(i + 1);
        g.fillStyle = '#ffffff';
        g.lineWidth = 4;
        g.strokeStyle = '#18181b';
        g.strokeText(label, p[0], p[1] - 20);
        g.fillText(label, p[0], p[1] - 20);
        g.fillStyle = '#ef4444';
      });
      g.restore();
    }

    // Burned-in Shorts Pointer Callout Pill & Subtitles (crisp in live preview AND exported video!)
    if (cap) {
      g.save();
      const speaker = this.sceneData.objs.find((o) => o.id === cap.who);
      const speakerMesh = speaker ? this.meshes.get(speaker.id) : undefined;
      let drewCallout = false;
      if (speakerMesh) {
        const spHeadY = typeof speakerMesh.userData.headY === 'number'
          ? (speakerMesh.userData.headY as number)
          : 1.9;
        _projVec.set(
          speakerMesh.position.x,
          (spHeadY + 0.08) * (speakerMesh.scale.y || 1),
          speakerMesh.position.z,
        ).project(this.camera);
        if (_projVec.z < 1 && _projVec.x > -0.95 && _projVec.x < 0.95 && _projVec.y > -0.9 && _projVec.y < 0.95) {
          const sx = ((_projVec.x + 1) / 2) * cw;
          const sy = ((1 - _projVec.y) / 2) * ch;
          const label = cap.text.toUpperCase();
          g.font = `800 ${this.tall ? 26 : 24}px "Plus Jakarta Sans", sans-serif`;
          const mw = g.measureText(label).width;
          const bw = Math.min(cw - 40, Math.max(140, mw + 44));
          const bh = 50;
          const bx = Math.max(bw / 2 + 12, Math.min(cw - bw / 2 - 12, sx));
          const by = Math.max(bh + 14, sy - 44);

          // Leader line + yellow anchor dot
          g.strokeStyle = '#ffffff';
          g.lineWidth = 3;
          g.beginPath();
          g.moveTo(bx, by);
          g.lineTo(sx, sy);
          g.stroke();

          g.fillStyle = '#facc15';
          g.strokeStyle = '#0f172a';
          g.lineWidth = 2;
          g.beginPath();
          g.arc(sx, sy, 6.5, 0, Math.PI * 2);
          g.fill();
          g.stroke();

          g.fillStyle = 'rgba(15, 23, 42, 0.92)';
          g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
          g.lineWidth = 2.5;
          g.beginPath();
          g.roundRect(bx - bw / 2, by - bh, bw, bh, 25);
          g.fill();
          g.stroke();

          g.fillStyle = '#f8fafc';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(label, bx, by - bh / 2);
          drewCallout = true;
        }
      }
      if (!drewCallout) {
        const fontSize = this.tall ? 46 : 44;
        g.font = `700 ${fontSize}px "Fredoka", "Plus Jakarta Sans", sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const maxWidth = cw - 110;
        const lines: string[] = [''];
        for (const word of cap.text.split(' ')) {
          const idx = lines.length - 1;
          const candidate = (lines[idx] + ' ' + word).trim();
          if (g.measureText(candidate).width > maxWidth && lines[idx]) {
            lines.push(word);
          } else {
            lines[idx] = candidate;
          }
        }
        const speakerName = speaker ? speaker.type.split('~')[0] : '';
        const startY = ch * (this.tall ? 0.8 : 0.84) - ((lines.length - 1) * (fontSize * 1.18)) / 2;

        if (speakerName) {
          const tagFont = this.tall ? 24 : 22;
          g.font = `600 ${tagFont}px "Fredoka", sans-serif`;
          const tagY = startY - fontSize * 0.82;
          g.lineWidth = 7;
          g.lineJoin = 'round';
          g.strokeStyle = '#121024';
          g.strokeText(speakerName, cw / 2, tagY);
          g.fillStyle = '#ffffff';
          g.fillText(speakerName, cw / 2, tagY);
        }

        g.font = `700 ${fontSize}px "Fredoka", "Plus Jakarta Sans", sans-serif`;
        lines.forEach((line, i) => {
          const y = startY + i * fontSize * 1.18;
          g.lineWidth = 11;
          g.lineJoin = 'round';
          g.strokeStyle = '#121024';
          g.strokeText(line, cw / 2, y);
          g.fillStyle = '#ffd84d';
          g.fillText(line, cw / 2, y);
        });
      }
      g.restore();
    }
  }

  private applyHdriEnvironment(setId: SetId): void {
    if (this.isSoftwareGl) return;
    let envTex = this.envCache.get(setId);
    if (!envTex) {
      const palette = SETS[setId] ?? SETS.Day;
      if (!this.pmremGenerator) {
        this.pmremGenerator = new THREE.PMREMGenerator(this.glRenderer);
        this.pmremGenerator.compileEquirectangularShader();
      }
      const equirect = createProceduralHdriTexture(palette);
      const rt = this.pmremGenerator.fromEquirectangular(equirect);
      equirect.dispose();
      envTex = rt.texture;
      this.envCache.set(setId, envTex);
    }
    this.scene.environment = envTex;
    this.scene.environmentIntensity = setId === 'Studio' ? 1.05 : 0.85;
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    clearTimeout(this.rafId);
    this.displayCanvas.removeEventListener('pointerdown', this.onPointerDown);
    this.displayCanvas.removeEventListener('pointermove', this.onPointerMove);
    this.displayCanvas.removeEventListener('pointerup', this.onPointerUp);
    this.displayCanvas.removeEventListener('wheel', this.onWheel);
    this.displayCanvas.removeEventListener('contextmenu', this.onContextMenu);
    this.mocap.stop();
    this.audio.dispose();
    this.meshes.forEach((m) => disposeObjectSubtree(m));
    this.contactShadowTex.dispose();
    this.envCache.forEach((tex) => tex.dispose());
    this.envCache.clear();
    this.pmremGenerator?.dispose();
    this.env.dispose();
    this.glRenderer.dispose();
  }
}
