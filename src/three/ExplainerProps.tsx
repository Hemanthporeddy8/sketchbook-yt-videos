import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";

/** Animated glowing 3D Energy / Electron Flow beam (great for electricity, solar, fluid explainers). */
export function EnergyFlowMesh({ color = "#38bdf8", intensity = 1.8 }: { color?: string; intensity?: number }) {
  const orbsRef = useRef<THREE.Group>(null);
  const count = 8;

  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(-1.4, 0.25, 0),
        new THREE.Vector3(-0.5, 0.55, 0.2),
        new THREE.Vector3(0.5, -0.15, -0.2),
        new THREE.Vector3(1.4, 0.25, 0),
      ]),
    [],
  );

  const tubeGeo = useMemo(() => new THREE.TubeGeometry(curve, 48, 0.045, 12, false), [curve]);

  useFrame(({ clock }) => {
    const g = orbsRef.current;
    if (!g) return;
    const t = clock.elapsedTime * 0.45;
    for (let i = 0; i < g.children.length; i++) {
      const child = g.children[i];
      const u = (t + i / count) % 1;
      const pt = curve.getPointAt(u);
      child.position.copy(pt);
    }
  });

  return (
    <group>
      <mesh geometry={tubeGeo}>
        <meshStandardMaterial
          color={color}
          emissive={color}
          emissiveIntensity={intensity * 0.5}
          transparent
          opacity={0.45}
          roughness={0.2}
        />
      </mesh>
      <group ref={orbsRef}>
        {Array.from({ length: count }).map((_, i) => (
          <mesh key={i}>
            <sphereGeometry args={[0.095, 16, 12]} />
            <meshStandardMaterial
              color="#ffffff"
              emissive={color}
              emissiveIntensity={intensity * 1.4}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** Sleek 3D Glowing Explainer Callout Arrow. */
export function Arrow3DMesh({ color = "#facc15", emissive = true, intensity = 1.6 }: { color?: string; emissive?: boolean; intensity?: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!ref.current) return;
    ref.current.position.y = Math.sin(clock.elapsedTime * 3) * 0.06;
  });

  return (
    <group ref={ref}>
      {/* Shaft */}
      <mesh position={[-0.25, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.08, 0.08, 0.9, 16]} />
        <meshStandardMaterial
          color={color}
          emissive={emissive ? color : "#000000"}
          emissiveIntensity={emissive ? intensity : 0}
          roughness={0.3}
          metalness={0.2}
          toneMapped={!emissive}
        />
      </mesh>
      {/* Head */}
      <mesh position={[0.35, 0, 0]} rotation={[0, 0, -Math.PI / 2]} castShadow>
        <coneGeometry args={[0.22, 0.45, 20]} />
        <meshStandardMaterial
          color={color}
          emissive={emissive ? color : "#000000"}
          emissiveIntensity={emissive ? intensity * 1.2 : 0}
          roughness={0.25}
          metalness={0.3}
          toneMapped={!emissive}
        />
      </mesh>
    </group>
  );
}

/** Multi-layer 3D Solar Panel Cutaway with glowing silicon layer & photon sparks. */
export function SolarCellMesh({ color = "#1d4ed8", intensity = 1.6 }: { color?: string; intensity?: number }) {
  const sparksRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    const g = sparksRef.current;
    if (!g) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < g.children.length; i++) {
      const m = g.children[i];
      const phase = (t * 0.9 + i * 0.25) % 1;
      m.position.y = 0.85 - phase * 0.72;
      const s = phase > 0.85 ? 1.5 : 1.0;
      m.scale.setScalar(s);
    }
  });

  return (
    <group>
      {/* Aluminum Outer Frame */}
      <mesh position={[0, 0, 0]} castShadow receiveShadow>
        <boxGeometry args={[2.1, 0.14, 1.4]} />
        <meshStandardMaterial color="#94a3b8" metalness={0.85} roughness={0.25} />
      </mesh>
      {/* Bottom N-Type Silicon Layer */}
      <mesh position={[0, 0.06, 0]} castShadow>
        <boxGeometry args={[1.92, 0.05, 1.22]} />
        <meshStandardMaterial color="#0f172a" roughness={0.4} metalness={0.5} />
      </mesh>
      {/* Glowing P-N Junction Energy Layer */}
      <mesh position={[0, 0.1, 0]}>
        <boxGeometry args={[1.9, 0.025, 1.2]} />
        <meshStandardMaterial
          color="#38bdf8"
          emissive="#38bdf8"
          emissiveIntensity={intensity}
          toneMapped={false}
        />
      </mesh>
      {/* Top Photovoltaic Grid Cell */}
      <mesh position={[0, 0.14, 0]} castShadow>
        <boxGeometry args={[1.92, 0.04, 1.22]} />
        <meshStandardMaterial color={color} metalness={0.7} roughness={0.18} />
      </mesh>
      {/* Tempered Glass Top Layer */}
      <mesh position={[0, 0.19, 0]}>
        <boxGeometry args={[1.96, 0.02, 1.26]} />
        <meshPhysicalMaterial color="#e0f2fe" transparent opacity={0.32} roughness={0.05} metalness={0.1} />
      </mesh>
      {/* Incoming Glowing Sunlight Photons */}
      <group ref={sparksRef}>
        {[-0.6, -0.2, 0.2, 0.6].map((x, i) => (
          <mesh key={i} position={[x, 0.5, (i % 2 === 0 ? 0.22 : -0.22)]}>
            <sphereGeometry args={[0.055, 12, 10]} />
            <meshStandardMaterial
              color="#fef08a"
              emissive="#facc15"
              emissiveIntensity={intensity * 1.5}
              toneMapped={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}
