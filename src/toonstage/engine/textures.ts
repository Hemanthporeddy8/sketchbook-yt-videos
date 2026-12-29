import * as THREE from 'three';
import type { SetId, SetPalette } from '../types/studio';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(canvas: HTMLCanvasElement, repeat = 1, maxAniso = 4): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 18, 30, 0.44)');
  grad.addColorStop(0.55, 'rgba(15, 18, 30, 0.16)');
  grad.addColorStop(1, 'rgba(15, 18, 30, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSkyTexture(palette: SetPalette): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 512);
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, palette.skyTop);
  grad.addColorStop(0.46, palette.skyHorizon);
  grad.addColorStop(0.58, palette.fog);
  grad.addColorStop(1.0, palette.groundAccent);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return tex;
}

export function createGroundTexture(setId: SetId, palette: SetPalette, maxAniso: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 512);
  ctx.fillStyle = palette.ground;
  ctx.fillRect(0, 0, 512, 512);

  // Deterministic pseudo-random generator for clean repeatable textures
  let seed = setId.charCodeAt(0) * 997 + setId.charCodeAt(1) * 31;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  if (setId === 'Room') {
    // Warm wooden floorboards
    const plankH = 64;
    for (let y = 0; y < 512; y += plankH) {
      ctx.fillStyle = y % 128 === 0 ? palette.ground : palette.groundAccent;
      ctx.globalAlpha = 0.45 + rand() * 0.25;
      ctx.fillRect(0, y, 512, plankH - 2);
      ctx.globalAlpha = 0.14;
      ctx.fillStyle = '#3d2210';
      ctx.fillRect(0, y + plankH - 2, 512, 2);
      const seamX = Math.floor(rand() * 380) + 60;
      ctx.fillRect(seamX, y, 2, plankH);
      // subtle wood grain lines
      ctx.globalAlpha = 0.08;
      for (let g = 0; g < 6; g++) {
        ctx.fillRect(0, y + 6 + rand() * (plankH - 12), 512, 1.5);
      }
    }
    ctx.globalAlpha = 1;
    return finalizeTexture(c, 8, maxAniso);
  }

  if (setId === 'Studio') {
    // Subtle dark cyclorama stage tiles
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 2;
    for (let i = 0; i <= 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, 512);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, i);
      ctx.lineTo(512, i);
      ctx.stroke();
    }
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.06)';
      ctx.fillRect(rand() * 512, rand() * 512, 4, 4);
    }
    return finalizeTexture(c, 10, maxAniso);
  }

  if (setId === 'Beach') {
    // Soft wind-rippled sand
    ctx.fillStyle = palette.groundAccent;
    for (let y = 0; y < 512; y += 32) {
      ctx.globalAlpha = 0.22;
      ctx.beginPath();
      ctx.moveTo(0, y);
      for (let x = 0; x <= 512; x += 64) {
        ctx.lineTo(x, y + Math.sin(x * 0.024 + y * 0.05) * 6);
      }
      ctx.lineTo(512, y + 10);
      ctx.lineTo(0, y + 10);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 0.16;
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = rand() > 0.5 ? '#ffffff' : '#9c783c';
      ctx.fillRect(rand() * 512, rand() * 512, 2, 2);
    }
    ctx.globalAlpha = 1;
    return finalizeTexture(c, 10, maxAniso);
  }

  if (setId === 'Paddy') {
    // Realistic paddy soil & grass clumps
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#3f6212' : '#84cc16';
      ctx.globalAlpha = 0.25;
      ctx.beginPath();
      ctx.arc(rand() * 512, rand() * 512, 18 + rand() * 44, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = rand() > 0.4 ? '#4d7c0f' : '#a3e635';
      ctx.fillRect(rand() * 512, rand() * 512, 2.5, 11);
    }
    ctx.globalAlpha = 1;
    return finalizeTexture(c, 12, maxAniso);
  }

  // Meadow / stylized grass / sunset turf / night ground
  for (let i = 0; i < 24; i++) {
    ctx.fillStyle = i % 2 === 0 ? palette.groundAccent : '#ffffff';
    ctx.globalAlpha = i % 2 === 0 ? 0.28 : 0.05;
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 36 + rand() * 75;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 0.22;
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = rand() > 0.45 ? palette.groundAccent : '#d8f5a2';
    if (setId === 'Night') ctx.fillStyle = rand() > 0.5 ? '#1b2c36' : '#3d5c6b';
    if (setId === 'Sunset') ctx.fillStyle = rand() > 0.5 ? '#875731' : '#d6a46d';
    const x = rand() * 512;
    const y = rand() * 512;
    ctx.fillRect(x, y, 3, 9);
  }
  ctx.globalAlpha = 1;
  return finalizeTexture(c, 10, maxAniso);
}
