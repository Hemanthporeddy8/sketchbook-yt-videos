import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RotateCcw } from 'lucide-react';
import { createContactShadowTexture } from '../engine/textures';
import type { PropPartDef, PropShape } from '../types/studio';

interface SandboxPreviewProps {
  parts: PropPartDef[];
  livePiece: PropPartDef | null;
}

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

function createShapeGeo(shape: PropShape): THREE.BufferGeometry {
  if (shape === 'ball') return new THREE.SphereGeometry(0.5, 22, 16);
  if (shape === 'tube') return new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
  if (shape === 'gear') {
    const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
    g.rotateX(Math.PI / 2);
    return g;
  }
  if (shape === 'cone') return new THREE.ConeGeometry(0.5, 1, 20);
  return new THREE.BoxGeometry(1, 1, 1);
}

/**
 * Builds a prop group using geometries and materials strictly owned by this
 * WebGL context (never sharing GPU buffers with the main stage renderer).
 */
function buildIsolatedPropGroup(
  defs: PropPartDef[],
  shadowTex: THREE.CanvasTexture,
): THREE.Group {
  const group = new THREE.Group();
  let maxSpan = 0.9;

  for (const p of defs) {
    const [shape, w, h, d, x, y, z, color, motionMode = 0] = p;
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.65,
      metalness: 0.08,
    });
    const mesh = new THREE.Mesh(createShapeGeo(shape), mat);
    mesh.scale.set(w, h, d);
    mesh.position.set(x, y, z);

    if (shape === 'gear') {
      for (let i = 0; i < 8; i++) {
        const q = (i * Math.PI) / 4;
        const tooth = new THREE.Mesh(
          new THREE.BoxGeometry(1, 1, 1),
          new THREE.MeshStandardMaterial({ color, roughness: 0.65, metalness: 0.08 }),
        );
        tooth.scale.set(0.18, 0.18, 1);
        tooth.position.set(Math.cos(q) * 0.52, Math.sin(q) * 0.52, 0);
        tooth.rotation.z = q;
        mesh.add(tooth);
      }
    }

    const mo = Number(motionMode) || 0;
    if (mo > 0) {
      mesh.userData.mo = mo;
      mesh.userData.basePos = mesh.position.clone();
    }

    group.add(mesh);
    const span = Math.max(Math.abs(x) + w * 0.5, Math.abs(z) + d * 0.5);
    if (span > maxSpan) maxSpan = span;
  }

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(maxSpan * 2.25, maxSpan * 2.25),
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  group.add(shadow);

  return group;
}

function disposeIsolatedGroup(group: THREE.Group): void {
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.geometry.dispose();
      if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
      else mesh.material.dispose();
    }
  });
}

export const SandboxPreview: React.FC<SandboxPreviewProps> = ({ parts, livePiece }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const stateRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    propRoot: THREE.Group | null;
    shadowTex: THREE.CanvasTexture;
    yaw: number;
    pitch: number;
    dist: number;
    targetY: number;
  } | null>(null);

  const dragRef = useRef<{ x: number; y: number } | null>(null);

  const updateCamera = () => {
    const st = stateRef.current;
    if (!st) return;
    const { camera, yaw, pitch, dist, targetY } = st;
    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * dist,
      targetY + Math.sin(pitch) * dist,
      Math.cos(yaw) * Math.cos(pitch) * dist,
    );
    camera.lookAt(0, targetY, 0);
  };

  // Mount standalone sandbox renderer once
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const isSoftGl = detectSoftwareGl();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: !isSoftGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      return;
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#1a1e28');

    const camera = new THREE.PerspectiveCamera(38, 16 / 10, 0.1, 60);

    // Three-point studio lighting for crisp prop readability
    const hemi = new THREE.HemisphereLight('#d8e6ff', '#2b2d38', 0.95);
    scene.add(hemi);

    const key = new THREE.DirectionalLight('#fff4e0', 1.65);
    key.position.set(5, 7, 6);
    scene.add(key);

    const rim = new THREE.DirectionalLight('#fbbf24', 0.75);
    rim.position.set(-5, 4, -5);
    scene.add(rim);

    // Pedestal + subtle sandbox grid
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(2.8, 3.0, 0.14, 32),
      new THREE.MeshStandardMaterial({
        color: '#252a38',
        roughness: 0.78,
        metalness: 0.12,
      }),
    );
    pedestal.position.y = -0.07;
    scene.add(pedestal);

    const grid = new THREE.GridHelper(5.2, 10, 0xf59e0b, 0x5b647c);
    grid.position.y = 0.005;
    const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
    mats.forEach((m) => {
      m.transparent = true;
      m.opacity = 0.45;
      m.depthWrite = false;
    });
    scene.add(grid);

    const shadowTex = createContactShadowTexture();

    stateRef.current = {
      scene,
      camera,
      renderer,
      propRoot: null,
      shadowTex,
      yaw: 0.55,
      pitch: 0.36,
      dist: 6.2,
      targetY: 0.85,
    };
    updateCamera();

    const resize = () => {
      const w = Math.max(120, container.clientWidth);
      const h = Math.max(120, container.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    let disposed = false;

    const renderTick = () => {
      if (disposed || !stateRef.current) return;
      const st = stateRef.current;
      const t = performance.now() / 1000;
      if (st.propRoot) {
        st.propRoot.traverse((node) => {
          const mo = node.userData.mo as number | undefined;
          if (!mo) return;
          const base = node.userData.basePos as THREE.Vector3;
          if (mo === 1) node.rotation.z = t * 3;
          else if (mo === 2) node.position.x = base.x + Math.sin(t * 3) * 0.5;
          else if (mo === 3) node.position.y = base.y + Math.sin(t * 5) * 0.3;
          else if (mo === 4) node.rotation.z = Math.sin(t * 3) * 0.8;
        });
      }
      st.renderer.render(st.scene, st.camera);
      if (isSoftGl) {
        rafId = window.setTimeout(renderTick, 55);
      } else {
        rafId = requestAnimationFrame(renderTick);
      }
    };
    renderTick();

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(rafId);
      ro.disconnect();
      if (stateRef.current?.propRoot) {
        disposeIsolatedGroup(stateRef.current.propRoot);
      }
      pedestal.geometry.dispose();
      (pedestal.material as THREE.Material).dispose();
      grid.geometry.dispose();
      mats.forEach((m) => m.dispose());
      shadowTex.dispose();
      renderer.dispose();
      stateRef.current = null;
    };
  }, []);

  // Rebuild sandbox mesh whenever parts or livePiece changes (never touches main stage!)
  useEffect(() => {
    const st = stateRef.current;
    if (!st) return;
    if (st.propRoot) {
      disposeIsolatedGroup(st.propRoot);
      st.scene.remove(st.propRoot);
      st.propRoot = null;
    }
    const all = livePiece ? [...parts, livePiece] : [...parts];
    if (all.length === 0) return;
    const grp = buildIsolatedPropGroup(all, st.shadowTex);
    st.scene.add(grp);
    st.propRoot = grp;
  }, [parts, livePiece]);

  const handlePointerDown = (e: React.PointerEvent) => {
    dragRef.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const st = stateRef.current;
    if (!dragRef.current || !st) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current = { x: e.clientX, y: e.clientY };
    st.yaw -= dx * 0.012;
    st.pitch = Math.max(0.05, Math.min(1.42, st.pitch + dy * 0.01));
    updateCamera();
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const st = stateRef.current;
    if (!st) return;
    st.dist = Math.max(2.4, Math.min(14, st.dist * (e.deltaY > 0 ? 1.1 : 0.91)));
    updateCamera();
  };

  const handleResetView = () => {
    const st = stateRef.current;
    if (!st) return;
    st.yaw = 0.55;
    st.pitch = 0.36;
    st.dist = 6.2;
    updateCamera();
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full h-44 rounded-lg overflow-hidden border border-neutral-200 dark:border-white/10 bg-[#1a1e28] select-none"
    >
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
        className="w-full h-full block cursor-grab active:cursor-grabbing touch-none"
      />
      <div className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded bg-black/55 text-[10px] font-medium text-amber-300 border border-white/10">
        Sandbox Only
      </div>
      <button
        type="button"
        onClick={handleResetView}
        className="absolute top-2 right-2 w-6 h-6 inline-flex items-center justify-center rounded bg-black/55 text-neutral-200 hover:text-white hover:bg-black/75 border border-white/10 cursor-pointer"
        title="Reset sandbox view"
        aria-label="Reset sandbox view"
      >
        <RotateCcw className="w-3 h-3" />
      </button>
      <div className="pointer-events-none absolute bottom-1.5 left-2 right-2 text-[10px] text-neutral-300/80 flex items-center justify-between">
        <span>Drag to orbit · Scroll to zoom</span>
        <span className="font-mono-num">{parts.length} locked</span>
      </div>
    </div>
  );
};
