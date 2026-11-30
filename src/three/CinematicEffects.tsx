import { useEffect, useMemo } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { useStore } from "../store";

/**
 * Adds studio HDRI PBR reflections (RoomEnvironment), ACES Filmic tone mapping,
 * and optional Unreal Bloom post-processing for glowing energy / lights.
 */
export function CinematicEffects() {
  const { gl, scene, camera, size } = useThree();
  const bloomEnabled = useStore((s) => s.bloomEnabled);
  const bloomStrength = useStore((s) => s.bloomStrength);
  const hdriEnabled = useStore((s) => s.hdriEnabled);

  // 1. Studio HDRI Environment Reflections (offline PMREM RoomEnvironment)
  useEffect(() => {
    gl.toneMapping = THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.05;

    if (!hdriEnabled) {
      scene.environment = null;
      return;
    }

    let pmrem: THREE.PMREMGenerator | null = null;
    let rt: THREE.WebGLRenderTarget | null = null;
    try {
      pmrem = new THREE.PMREMGenerator(gl);
      const envScene = new RoomEnvironment();
      rt = pmrem.fromScene(envScene, 0.04);
      scene.environment = rt.texture;
      envScene.dispose();
    } catch (e) {
      console.warn("RoomEnvironment setup skipped:", e);
    }

    return () => {
      if (scene.environment && rt && scene.environment === rt.texture) {
        scene.environment = null;
      }
      rt?.dispose();
      pmrem?.dispose();
    };
  }, [gl, scene, hdriEnabled]);

  // 2. Post-processing Composer with Unreal Bloom
  const composerSetup = useMemo(() => {
    if (!bloomEnabled) return null;
    try {
      const composer = new EffectComposer(gl);
      const renderPass = new RenderPass(scene, camera);
      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.max(1, size.width), Math.max(1, size.height)),
        bloomStrength,
        0.55,
        0.78,
      );
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);
      return { composer, bloomPass };
    } catch (e) {
      console.warn("Bloom composer init failed:", e);
      return null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gl, scene, camera, bloomEnabled]);

  useEffect(() => {
    if (!composerSetup) return;
    composerSetup.composer.setSize(Math.max(1, size.width), Math.max(1, size.height));
    composerSetup.bloomPass.setSize(Math.max(1, size.width), Math.max(1, size.height));
  }, [composerSetup, size.width, size.height]);

  useEffect(() => {
    if (!composerSetup) return;
    composerSetup.bloomPass.strength = bloomStrength;
  }, [composerSetup, bloomStrength]);

  useEffect(() => {
    return () => {
      composerSetup?.composer.dispose();
    };
  }, [composerSetup]);

  useFrame(() => {
    if (composerSetup && bloomEnabled) {
      composerSetup.composer.render();
    }
  }, bloomEnabled ? 1 : 0);

  return null;
}
