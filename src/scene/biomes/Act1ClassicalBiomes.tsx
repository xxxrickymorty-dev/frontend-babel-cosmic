import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { SPIRAL_CONFIG } from '../../world/contracts';
import { getProceduralPBRSuite } from '../pbrTextures';
import {
  CC0_MODEL_PATHS,
  InstancedCC0GLB,
  SingleCC0GLB,
  preloadActCC0Models,
  type CC0InstanceTransform,
} from '../NatureAssets';
import {
  buildSculptedTerrainGeometry,
  createRealisticWaterMaterial,
  sampleSculptedTerrainHeight,
  type SculptedTerrainOptions,
} from '../TerrainWater';
import { ParallaxHorizonBand } from '../ParallaxBackdrop';
import { FORMA_MODEL_PATHS, preloadFloorFormaModels, useEnhancedGLTF } from '../FormaAssets';
import {
  createUnderwaterCausticsMaterial,
  createVolumetricBeamMaterial,
} from '../CosmicShaders';
import {
  BRUSHED_BRASS_HEX,
  CulledFloor,
  FH,
  InstancedFormaPavilions,
  PavilionTransform,
  SOFT_CURB_NORMAL_SCALE,
  STONE_NORMAL_SCALE,
  applyWorldBoxUVs,
  buildAnimatedWaterfallMaterial,
  buildChamferedObeliskShaftGeometry,
  buildCleanRingSlabGeometry,
  buildFeatheredMistBandMaterial,
  buildFlutedColumnShaftGeo,
  buildSculptedBookcaseFootingGeo,
  buildTaperedKelpClusterGeo,
  createGlareNodeTexture,
  createLanternFlameTexture,
  createMistBandTexture,
  createWaterRippleNormalTexture,
  isFloorNear,
  useDispose,
} from './shared';

const SEABED_TERRAIN_OPTS: SculptedTerrainOptions = {
  shape: 'ring',
  innerRadius: 1.5,
  outerRadius: 80,
  segments: 38,
  radialSegments: 64,
  baseY: -0.22,
  amplitude: 1.05,
  ridgeAmount: 0.22,
  freq: 0.075,
  octaves: 3,
  seed: 1.7,
  flatCenterRadius: 5.2,
  flatCenterFade: 4.5,
  rippleAmount: 0.22,
  rippleDir: [0.88, 0.46],
  rippleFreq: 0.62,
  shoreSlope: {
    shoreRadius: 22,
    width: 14,
    innerY: -0.2,
    outerY: 0.85,
    shoreTintColor: '#3B848E',
  },
  slopeColorLow: '#4E9DA4',
  slopeColorHigh: '#78B9BA',
  hollowColor: '#2A636E',
  steepColor: '#3D7E87',
  uvScale: 0.16,
};

function getAegeanSeabedY(x: number, z: number): number {
  return sampleSculptedTerrainHeight(SEABED_TERRAIN_OPTS, x, z);
}

/** Helper: compute exact midpoint, quaternion & length to connect two 3D points with a cylinder */
function computeSegmentTransform(
  a: [number, number, number],
  b: [number, number, number]
): { position: [number, number, number]; quaternion: THREE.Quaternion; length: number } {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const length = dir.length();
  const mid = new THREE.Vector3().addVectors(va, vb).multiplyScalar(0.5);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize()
  );
  return { position: [mid.x, mid.y, mid.z], quaternion, length };
}

/** Local procedural ashlar stone block course albedo + height-derived normal map (zero stretched plywood!) */
function createClassicalAshlarTextures(
  baseHex: string,
  mortarHex: string,
  repeatX = 4,
  repeatY = 2
): { albedo: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const size = 512;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = size;
  aCanvas.height = size;
  const aCtx = aCanvas.getContext('2d')!;

  const hCanvas = document.createElement('canvas');
  hCanvas.width = size;
  hCanvas.height = size;
  const hCtx = hCanvas.getContext('2d')!;

  aCtx.fillStyle = mortarHex;
  aCtx.fillRect(0, 0, size, size);
  hCtx.fillStyle = 'rgb(40,40,40)';
  hCtx.fillRect(0, 0, size, size);

  const baseCol = new THREE.Color(baseHex);
  const rows = 8;
  const cols = 4;
  const rowH = size / rows;
  const colW = size / cols;
  const gap = 4;

  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    const xOffset = (r % 2) * (colW * 0.5);
    for (let c = -1; c <= cols; c++) {
      const bx = c * colW + xOffset + gap * 0.5;
      const by = r * rowH + gap * 0.5;
      const bw = colW - gap;
      const bh = rowH - gap;
      const lumShift = 0.88 + rand() * 0.22;
      const col = baseCol.clone().multiplyScalar(lumShift);
      aCtx.fillStyle = `#${col.getHexString()}`;
      aCtx.fillRect(bx, by, bw, bh);

      // Subtle stone pitting & horizontal chiseling
      for (let s = 0; s < 14; s++) {
        const px = bx + rand() * bw;
        const py = by + rand() * bh;
        const alpha = 0.04 + rand() * 0.06;
        aCtx.fillStyle = rand() > 0.5 ? `rgba(255,250,240,${alpha})` : `rgba(24,20,18,${alpha})`;
        aCtx.fillRect(px, py, 8 + rand() * 18, 2 + rand() * 4);
      }

      const hVal = Math.floor(175 + rand() * 55);
      hCtx.fillStyle = `rgb(${hVal},${hVal},${hVal})`;
      hCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      hCtx.strokeStyle = 'rgb(125,125,125)';
      hCtx.lineWidth = 3;
      hCtx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    }
  }

  // Derive clean tangent-space normal map from height canvas
  const hData = hCtx.getImageData(0, 0, size, size).data;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = size;
  nCanvas.height = size;
  const nCtx = nCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(size, size);
  const strength = 2.6;
  const sampleH = (x: number, y: number) => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return hData[(wy * size + wx) * 4] / 255;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sampleH(x + 1, y) - sampleH(x - 1, y)) * strength;
      const dy = (sampleH(x, y + 1) - sampleH(x, y - 1)) * strength;
      const dz = 1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const idx = (y * size + x) * 4;
      nImg.data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((dz * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const albedo = new THREE.CanvasTexture(aCanvas);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.wrapS = THREE.RepeatWrapping;
  albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(repeatX, repeatY);
  albedo.anisotropy = 4;
  albedo.needsUpdate = true;

  const normal = new THREE.CanvasTexture(nCanvas);
  normal.colorSpace = THREE.NoColorSpace;
  normal.wrapS = THREE.RepeatWrapping;
  normal.wrapT = THREE.RepeatWrapping;
  normal.repeat.set(repeatX, repeatY);
  normal.anisotropy = 4;
  normal.needsUpdate = true;

  return { albedo, normal };
}

/** Alpha-cutout Mediterranean olive shrub leaf card texture for 2F terracotta urns */
function createOliveFoliageTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  let seed = 773;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  // Delicate woody twigs
  ctx.strokeStyle = '#5B503E';
  ctx.lineWidth = 3.5;
  for (let i = 0; i < 6; i++) {
    const ang = -Math.PI * 0.85 + (i / 5) * Math.PI * 0.7;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.88);
    ctx.quadraticCurveTo(size * 0.5 + Math.cos(ang) * 42, size * 0.56, size * 0.5 + Math.cos(ang) * 86, size * 0.34);
    ctx.stroke();
  }

  // Soft painterly lance-shaped silvery-sage olive leaves
  const palette = ['#4D6144', '#5E7454', '#6F8664', '#829A76', '#3F5239'];
  for (let i = 0; i < 120; i++) {
    const r = Math.pow(rand(), 0.6) * 88;
    const a = rand() * Math.PI * 2;
    const lx = size * 0.5 + Math.cos(a) * r;
    const ly = size * 0.5 + Math.sin(a) * r * 0.74;
    if (ly > size * 0.92 || ly < size * 0.1) continue;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate((rand() - 0.5) * 2.8);
    ctx.fillStyle = palette[i % palette.length];
    ctx.beginPath();
    ctx.ellipse(0, 0, 14 + rand() * 8, 4.5 + rand() * 3, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural woven Homeric Greek linen sail texture with terracotta meander/stripe border */
function createGreekSailTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#EFE8D4');
  bg.addColorStop(0.55, '#E4DCBF');
  bg.addColorStop(1, '#AEBBB6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(120, 108, 86, 0.16)';
  ctx.lineWidth = 1;
  for (let i = 0; i < w; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
  }
  for (let j = 0; j < h; j += 8) {
    ctx.beginPath();
    ctx.moveTo(0, j);
    ctx.lineTo(w, j);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(84, 74, 58, 0.28)';
  ctx.lineWidth = 2;
  for (const sx of [64, 128, 192]) {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, h);
    ctx.stroke();
  }

  ctx.fillStyle = '#9E3E2E';
  ctx.fillRect(0, 18, w, 12);
  ctx.fillRect(0, 56, w, 8);
  ctx.fillRect(0, h - 46, w, 12);
  ctx.strokeStyle = '#9E3E2E';
  ctx.lineWidth = 3;
  for (let x = 8; x < w - 16; x += 24) {
    ctx.strokeRect(x, 34, 16, 16);
    ctx.beginPath();
    ctx.moveTo(x + 4, 42);
    ctx.lineTo(x + 12, 42);
    ctx.lineTo(x + 12, 48);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(158, 62, 46, 0.58)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.52, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(158, 62, 46, 0.3)';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.52, 16, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Sunlit radial Snell's window glow overhead for 1F Aegean ocean */
function createSnellsWindowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size * 0.5, size * 0.5, 4, size * 0.5, size * 0.5, size * 0.48);
  grad.addColorStop(0.0, 'rgba(244, 255, 255, 0.98)');
  grad.addColorStop(0.2, 'rgba(182, 248, 252, 0.82)');
  grad.addColorStop(0.48, 'rgba(84, 198, 214, 0.38)');
  grad.addColorStop(0.76, 'rgba(32, 126, 148, 0.12)');
  grad.addColorStop(1.0, 'rgba(18, 76, 94, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = `rgba(225, 254, 255, ${0.16 - i * 0.02})`;
    ctx.lineWidth = 2 + (i % 2);
    ctx.beginPath();
    ctx.ellipse(size * 0.5 + Math.sin(i * 1.9) * 8, size * 0.5 + Math.cos(i * 1.5) * 6, 18 + i * 16, 14 + i * 12, i * 0.3, 0, Math.PI * 2);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Fine engraved astronomical zodiac / armillary ring band texture on alpha */
function createZodiacBandTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, 'rgba(245, 204, 122, 0.0)');
  bg.addColorStop(0.14, 'rgba(245, 204, 122, 0.58)');
  bg.addColorStop(0.24, 'rgba(220, 176, 92, 0.22)');
  bg.addColorStop(0.76, 'rgba(220, 176, 92, 0.22)');
  bg.addColorStop(0.86, 'rgba(245, 204, 122, 0.58)');
  bg.addColorStop(1.0, 'rgba(245, 204, 122, 0.0)');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(255, 224, 152, 0.94)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 18);
  ctx.lineTo(w, 18);
  ctx.moveTo(0, h - 18);
  ctx.lineTo(w, h - 18);
  ctx.stroke();

  for (let i = 0; i < 120; i++) {
    const x = (i / 120) * w;
    const major = i % 10 === 0;
    const mid = i % 5 === 0;
    ctx.strokeStyle = major ? 'rgba(255, 232, 168, 0.98)' : 'rgba(242, 200, 118, 0.68)';
    ctx.lineWidth = major ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x, major ? 44 : mid ? 34 : 28);
    ctx.moveTo(x, h - 18);
    ctx.lineTo(x, h - (major ? 44 : mid ? 34 : 28));
    ctx.stroke();
    if (major) {
      ctx.beginPath();
      ctx.arc(x + 42, h * 0.5, 11, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 31, h * 0.5);
      ctx.lineTo(x + 53, h * 0.5);
      ctx.moveTo(x + 42, h * 0.5 - 11);
      ctx.lineTo(x + 42, h * 0.5 + 11);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Aspect-compensated Milky Way nebula + crisp circular starfield for 4F cylindrical vault */
function createDanteMilkyWayTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#070A18');
  grad.addColorStop(0.3, '#0E142B');
  grad.addColorStop(0.56, '#1B1A30');
  grad.addColorStop(0.76, '#281A1F');
  grad.addColorStop(1.0, '#5C3110');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft diagonal Milky Way dust nebula patches
  ctx.save();
  ctx.translate(w * 0.5, h * 0.34);
  ctx.rotate(-0.14);
  for (let i = 0; i < 28; i++) {
    const px = ((i * 79) % w) - w * 0.5;
    const py = Math.sin(i * 1.9) * 28;
    const rad = 60 + (i % 4) * 34;
    const ng = ctx.createRadialGradient(px, py, 4, px, py, rad);
    ng.addColorStop(0, i % 3 === 0 ? 'rgba(224, 190, 146, 0.22)' : 'rgba(136, 152, 208, 0.18)');
    ng.addColorStop(0.5, 'rgba(72, 78, 128, 0.08)');
    ng.addColorStop(1, 'rgba(12, 14, 28, 0.0)');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Aspect-compensated crisp circular star pinpoints (rx = ry * 0.9 with repeat(3, 1))
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i++) {
    const sx = rand() * w;
    const sy = rand() * h * 0.72;
    const ry = rand() < 0.07 ? 2.1 : rand() < 0.28 ? 1.35 : 0.85;
    const rx = ry * 0.92;
    const alpha = 0.32 + rand() * 0.68;
    ctx.fillStyle = rand() < 0.32 ? `rgba(255, 224, 168, ${alpha})` : `rgba(222, 236, 255, ${alpha})`;
    ctx.beginPath();
    ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 1F · 荷马 · 爱琴深海 (Elevated rigged Forma trireme, exact rigging endpoints, sunlit god-rays, grounded ruins & dry-rail-safe bubbles) */
export const Floor01HomerSea: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const triremeRaw = useEnhancedGLTF(FORMA_MODEL_PATHS.triremeHull1f);
  const triremeHull = useMemo(() => {
    const clone = triremeRaw.clone(true);
    clone.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const name = (obj.name || '').toLowerCase();
      // Hide exported plaster sail slab so our woven Homeric Greek meander sail renders cleanly without UV tiling
      const isSail =
        name.includes('sail') ||
        mats.some((m) => (m?.name || '').toLowerCase().includes('plaster_sail'));
      if (isSail) {
        obj.visible = false;
      } else {
        obj.castShadow = false;
        obj.receiveShadow = true;
        // Deepen trireme oak hull & warm bronze ram contrast against pale sunlit mist behind bow
        const nextMats = mats.map((m) => {
          if (!(m instanceof THREE.MeshStandardMaterial)) return m;
          const mc = m.clone();
          const mn = (mc.name || '').toLowerCase();
          if (mn.includes('oak')) {
            mc.color.set('#3A2316');
            mc.emissive.set('#0B0502');
            mc.emissiveIntensity = 0.22;
            mc.roughness = 0.84;
            mc.envMapIntensity = 0.24;
            mc.fog = false;
          } else if (mn.includes('bronze')) {
            mc.color.set('#CC9236');
            mc.metalness = 0.88;
            mc.roughness = 0.26;
            mc.envMapIntensity = 0.62;
            mc.fog = false;
          } else {
            mc.color.multiplyScalar(0.58);
            mc.envMapIntensity = 0.26;
            mc.fog = false;
          }
          mc.needsUpdate = true;
          return mc;
        });
        obj.material = Array.isArray(obj.material) ? nextMats : nextMats[0];
      }
    });
    return clone;
  }, [triremeRaw]);

  useEffect(() => {
    preloadFloorFormaModels(1);
    preloadActCC0Models(1);
  }, []);

  const rippleNormal = useMemo(() => createWaterRippleNormalTexture(), []);
  const sailTex = useMemo(() => createGreekSailTexture(), []);
  const snellTex = useMemo(() => createSnellsWindowTexture(), []);
  const calmSandNormalScale = useMemo(() => new THREE.Vector2(0.55, 0.55), []);
  const causticsMat = useMemo(() => createUnderwaterCausticsMaterial(), []);
  const oceanSurfaceMat = useMemo(
    () =>
      createRealisticWaterMaterial({
        normalMapA: pbr.waterNormalA,
        normalMapB: pbr.waterNormalB,
        normalScale: 0.42,
        normalTiling: 0.16,
        flowDir: [0.78, 0.42],
        flowSpeed: 0.22,
        shallowColor: '#4CBAC4',
        deepColor: '#0E4A60',
        absorptionColor: '#136072',
        shoreMode: 'inward',
        shoreRadius: 10.5,
        depthStart: 0.0,
        depthEnd: 34.0,
        waveHeight: 0.26,
        waveFreq: 0.22,
        waveSpeed: 0.92,
        waveChop: 0.20,
        foamColor: '#E2F8FA',
        foamAmount: 0.28,
        foamWidth: 2.2,
        whitecapAmount: 0.18,
        skyHorizon: '#C8F4F8',
        skyZenith: '#72DCE6',
        reflectTint: '#D8F8FA',
        envIntensity: 0.62,
        fresnelPower: 2.6,
        fresnelBias: 0.08,
        sunDir: [-0.42, 0.72, 0.54],
        sunColor: '#F4FFFF',
        sparkleIntensity: 0.34,
        sparkleSharpness: 48,
        fogColor: '#3B9CA8',
        fogStart: 36,
        fogEnd: 78,
        opacity: 0.74,
        shallowAlpha: 0.44,
        doubleSided: true,
      }),
    [pbr.waterNormalA, pbr.waterNormalB]
  );
  const beamMat = useMemo(() => createVolumetricBeamMaterial('#DCF9FF', 0.085, 2.3), []);
  const beamWideMat = useMemo(() => createVolumetricBeamMaterial('#9CF0F8', 0.055, 2.7), []);

  const bubblesRef = useRef<THREE.InstancedMesh>(null);
  const kelpRef = useRef<THREE.InstancedMesh>(null);
  const fishRef = useRef<THREE.InstancedMesh>(null);
  const amphoraeRef = useRef<THREE.InstancedMesh>(null);

  const bubbleCount = 96;
  const kelpCount = 60;
  const fishCount = 44;
  const amphoraCount = 14;

  const {
    seabedGeo,
    causticsGeo,
    kelpGeo,
    footingGeo,
    flutedColGeo,
    sailGeo,
    amphoraGeo,
    fishGeo,
    bubbleGeo,
    riggingSegments,
  } = useMemo(() => {
    const sGeo = buildSculptedTerrainGeometry(SEABED_TERRAIN_OPTS);

    const cGeo = new THREE.RingGeometry(1.5, 36, 56, 20);
    cGeo.rotateX(-Math.PI / 2);
    const cPos = cGeo.attributes.position;
    const cUv = cGeo.attributes.uv;
    for (let i = 0; i < cPos.count; i++) {
      const x = cPos.getX(i);
      const z = cPos.getZ(i);
      cPos.setY(i, getAegeanSeabedY(x, z) + 0.055);
      cUv.setXY(i, x / 72 + 0.5, z / 72 + 0.5);
    }
    cUv.needsUpdate = true;
    cGeo.computeVertexNormals();

    const slGeo = new THREE.PlaneGeometry(3.8, 3.2, 12, 12);
    const slPos = slGeo.attributes.position;
    for (let i = 0; i < slPos.count; i++) {
      const lx = slPos.getX(i);
      const ly = slPos.getY(i);
      const v = (ly + 1.6) / 3.2;
      const billow = Math.sin(v * Math.PI) * 0.78 + Math.cos(lx * 0.85) * 0.18;
      const fray = v < 0.2 ? Math.sin(lx * 4.5) * 0.26 * (0.2 - v) * 5.0 : 0;
      slPos.setXYZ(i, lx, ly + fray, billow);
    }
    slGeo.computeVertexNormals();

    const aPts = [
      new THREE.Vector2(0.0, -0.45),
      new THREE.Vector2(0.09, -0.34),
      new THREE.Vector2(0.24, -0.05),
      new THREE.Vector2(0.26, 0.14),
      new THREE.Vector2(0.11, 0.28),
      new THREE.Vector2(0.1, 0.44),
      new THREE.Vector2(0.14, 0.48),
      new THREE.Vector2(0.09, 0.48),
    ];
    const amGeo = new THREE.LatheGeometry(aPts, 14);
    amGeo.computeVertexNormals();

    const fShape = new THREE.Shape();
    fShape.moveTo(0.32, 0);
    fShape.quadraticCurveTo(0.07, 0.13, -0.2, 0.035);
    fShape.lineTo(-0.38, 0.14);
    fShape.lineTo(-0.3, 0);
    fShape.lineTo(-0.38, -0.14);
    fShape.lineTo(-0.2, -0.035);
    fShape.quadraticCurveTo(0.07, -0.13, 0.32, 0);
    const fiGeo = new THREE.ShapeGeometry(fShape, 8);
    fiGeo.rotateY(Math.PI * 0.5);

    const fGeo = buildSculptedBookcaseFootingGeo(
      SPIRAL_CONFIG.ribbonRadius - 0.36,
      SPIRAL_CONFIG.ribbonRadius + 0.4,
      -5,
      36,
      40
    );

    // Exact endpoint-to-endpoint trireme rigging stays & yardarm braces (ZERO floating antennas!)
    const mastTop: [number, number, number] = [0.06, 5.75, -0.14];
    const yardLeft: [number, number, number] = [-1.96, 5.02, -0.55];
    const yardRight: [number, number, number] = [2.04, 5.02, 0.28];
    const rigs = [
      computeSegmentTransform(mastTop, [0, 1.38, -3.15]), // forestay
      computeSegmentTransform(mastTop, [0, 2.38, 3.18]),  // backstay
      computeSegmentTransform([0.04, 5.2, -0.14], [-0.92, 1.24, -0.15]), // port shroud
      computeSegmentTransform([0.04, 5.2, -0.14], [0.92, 1.24, -0.15]),  // starboard shroud
      computeSegmentTransform(mastTop, yardLeft),  // port lift
      computeSegmentTransform(mastTop, yardRight), // starboard lift
    ];

    return {
      seabedGeo: sGeo,
      causticsGeo: cGeo,
      kelpGeo: buildTaperedKelpClusterGeo(),
      footingGeo: fGeo,
      flutedColGeo: buildFlutedColumnShaftGeo(0.42, 0.34, 14, 10),
      sailGeo: slGeo,
      amphoraGeo: amGeo,
      fishGeo: fiGeo,
      bubbleGeo: new THREE.SphereGeometry(1, 10, 8),
      riggingSegments: rigs,
    };
  }, []);

  useDispose([
    causticsMat,
    oceanSurfaceMat,
    beamMat,
    beamWideMat,
    sailTex,
    snellTex,
    seabedGeo,
    causticsGeo,
    kelpGeo,
    footingGeo,
    flutedColGeo,
    sailGeo,
    amphoraGeo,
    fishGeo,
    bubbleGeo,
  ]);

  const {
    heroReefTransforms,
    coastBoulderTransforms,
    brazierTransforms1f,
    wellTransforms1f,
  } = useMemo(() => {
    // 6 Poly Haven photogrammetry mossy rock outcrops right in the hero Aegean foreground (replaces smooth grey blobs!)
    const heroAngles: Array<{ a: number; r: number; h: number; sxz: number; rot: number; col: string }> = [
      { a: 3.16, r: 10.6, h: 1.55, sxz: 1.22, rot: 0.4, col: '#84B4AE' },
      { a: 3.36, r: 11.9, h: 1.95, sxz: 1.18, rot: 1.7, col: '#70A09E' },
      { a: 2.94, r: 12.6, h: 1.38, sxz: 1.25, rot: 2.9, col: '#89B6B0' },
      { a: 2.18, r: 13.8, h: 1.85, sxz: 1.16, rot: 4.2, col: '#6E9EA0' },
      { a: 2.66, r: 14.8, h: 1.68, sxz: 1.12, rot: 5.1, col: '#7AA8A5' },
      { a: 3.68, r: 13.6, h: 1.74, sxz: 1.15, rot: 0.9, col: '#69989B' },
    ];
    const heroRocks: CC0InstanceTransform[] = heroAngles.map((hr) => {
      const x = Math.cos(hr.a) * hr.r;
      const z = Math.sin(hr.a) * hr.r;
      return {
        position: [x, getAegeanSeabedY(x, z) - 0.16, z],
        height: hr.h,
        scaleXZ: hr.sxz,
        rotationY: hr.rot,
        color: hr.col,
      };
    });

    // 32 lightweight CC0 coast boulders scattering the full seabed ring
    const bCols = ['#74A4A0', '#5E8E8D', '#80ACA6', '#4E7D83'];
    const boulders: CC0InstanceTransform[] = Array.from({ length: 32 }, (_, i) => {
      const a = (i / 32) * Math.PI * 2 + (i % 3) * 0.11;
      const r = 10.2 + (i % 6) * 2.0;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const h = 0.72 + (i % 4) * 0.34;
      return {
        position: [x, getAegeanSeabedY(x, z) - h * 0.18, z],
        height: h,
        scaleXZ: 1.1 + (i % 3) * 0.18,
        rotationY: a + i * 0.7,
        tiltX: ((i % 5) - 2) * 0.05,
        tiltZ: (((i + 2) % 5) - 2) * 0.04,
        color: bCols[i % bCols.length],
      };
    });

    // Submerged classical Greek braziers & wellheads framing temple ruin courts
    const brzs: CC0InstanceTransform[] = [2.14, 2.74, 3.06, 3.55].map((a, i) => {
      const r = 14.5 + (i % 2) * 1.4;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      return {
        position: [x, getAegeanSeabedY(x, z) - 0.08, z],
        height: 1.45,
        rotationY: -a + Math.PI * 0.5,
        color: '#8CB4B0',
      };
    });
    const wells: CC0InstanceTransform[] = [2.04, 3.24].map((a) => {
      const r = 16.4;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      return {
        position: [x, getAegeanSeabedY(x, z) - 0.08, z],
        height: 1.25,
        rotationY: -a,
        color: '#95B8B2',
      };
    });

    return {
      heroReefTransforms: heroRocks,
      coastBoulderTransforms: boulders,
      brazierTransforms1f: brzs,
      wellTransforms1f: wells,
    };
  }, []);

  const ruinTransforms: PavilionTransform[] = useMemo(() => {
    const degs = [22, 68, 122, 168, 208, 286, 338];
    return degs.map((deg, i) => {
      const a = (deg * Math.PI) / 180;
      const r = i === 2 || i === 3 ? 19.6 : 16.5 + (i % 3) * 1.2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const groundY = getAegeanSeabedY(x, z);
      const yLift = i === 2 || i === 3 ? 0.42 : -0.95;
      return {
        position: [x, groundY + yLift, z],
        rotation: [(i % 2 === 0 ? 1 : -1) * 0.04, -a + 0.4 + i * 0.2, (i % 3 === 0 ? -1 : 1) * 0.032],
        scale: i === 2 || i === 3 ? 1.56 : 1.4,
      };
    });
  }, []);

  // Push bubbles strictly OUTSIDE staircase radius (>= 9.2m) so zero bubbles appear atop the dry handrail!
  const bubbleSeeds = useMemo(
    () =>
      Array.from({ length: bubbleCount }, (_, i) => ({
        r: 9.2 + ((i * 37) % 100) * 0.14,
        theta: (i * 2.39996) % (Math.PI * 2),
        y: (i * 0.43) % (FH - 0.9),
        speed: 0.24 + (i % 6) * 0.055,
        scale: 0.02 + (i % 5) * 0.008,
        wobble: i * 1.13,
      })),
    []
  );

  const kelpSeeds = useMemo(
    () =>
      Array.from({ length: kelpCount }, (_, i) => {
        const a = (i / kelpCount) * Math.PI * 2 + (i % 3) * 0.09;
        const r = 11.4 + (i % 6) * 1.85;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        return { x, z, a, baseY: getAegeanSeabedY(x, z) - 0.24, h: 1.75 + (i % 5) * 0.36, phase: i * 0.65 };
      }),
    []
  );

  const fishSeeds = useMemo(
    () =>
      Array.from({ length: fishCount }, (_, i) => ({
        angle0: 1.95 + (i % 20) * 0.06,
        radius: 12.0 + (i % 6) * 0.95,
        yBase: 3.1 + (i % 8) * 0.46,
        speed: 0.105 + (i % 4) * 0.02,
        phase: i * 0.72,
        scale: 0.95 + (i % 4) * 0.26,
      })),
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (kelpRef.current) {
      const cols = [
        new THREE.Color('#1B5E54'),
        new THREE.Color('#287266'),
        new THREE.Color('#1D534B'),
        new THREE.Color('#307E6F'),
      ];
      for (let i = 0; i < kelpCount; i++) {
        kelpRef.current.setColorAt(i, cols[i % cols.length]);
      }
      if (kelpRef.current.instanceColor) kelpRef.current.instanceColor.needsUpdate = true;
    }
    if (amphoraeRef.current) {
      for (let i = 0; i < amphoraCount; i++) {
        const a = 2.0 + (i / amphoraCount) * Math.PI * 1.45;
        const r = 11.4 + (i % 4) * 1.45;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const gy = getAegeanSeabedY(x, z);
        dummy.position.set(x, gy + 0.18, z);
        dummy.rotation.set(i % 3 === 0 ? 1.15 : 0.24, a + i * 0.9, i % 2 === 0 ? 0.35 : -0.25);
        dummy.scale.setScalar(0.95 + (i % 3) * 0.2);
        dummy.updateMatrix();
        amphoraeRef.current.setMatrixAt(i, dummy.matrix);
      }
      amphoraeRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [dummy]);

  useFrame((state, delta) => {
    if (!isFloorNear(0, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    causticsMat.uniforms.uTime.value = t;
    oceanSurfaceMat.uniforms.uTime.value = t;

    if (bubblesRef.current) {
      for (let i = 0; i < bubbleCount; i++) {
        const b = bubbleSeeds[i];
        b.y += b.speed * dt;
        if (b.y > FH - 0.9) b.y = 0.25;
        const wob = Math.sin(t * 1.6 + b.wobble) * 0.08;
        dummy.position.set(
          Math.cos(b.theta + t * 0.04) * b.r + wob,
          b.y,
          Math.sin(b.theta + t * 0.04) * b.r
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.scale * (0.9 + Math.sin(t * 2.2 + b.wobble) * 0.14));
        dummy.updateMatrix();
        bubblesRef.current.setMatrixAt(i, dummy.matrix);
      }
      bubblesRef.current.instanceMatrix.needsUpdate = true;
    }
    if (kelpRef.current) {
      for (let i = 0; i < kelpCount; i++) {
        const k = kelpSeeds[i];
        const lean = Math.sin(t * 0.85 + k.phase) * 0.11;
        dummy.position.set(k.x, k.baseY, k.z);
        dummy.rotation.set(lean, -k.a, lean * 0.65);
        dummy.scale.set(1.06, k.h, 1.06);
        dummy.updateMatrix();
        kelpRef.current.setMatrixAt(i, dummy.matrix);
      }
      kelpRef.current.instanceMatrix.needsUpdate = true;
    }
    if (fishRef.current) {
      for (let i = 0; i < fishCount; i++) {
        const f = fishSeeds[i];
        const a = f.angle0 + t * f.speed;
        const rr = f.radius + Math.sin(t * 0.6 + f.phase) * 0.65;
        const fy = f.yBase + Math.sin(t * 1.15 + f.phase) * 0.28;
        dummy.position.set(Math.cos(a) * rr, fy, Math.sin(a) * rr);
        dummy.rotation.set(0, -a + Math.sin(t * 6.5 + f.phase) * 0.12, 0);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        fishRef.current.setMatrixAt(i, dummy.matrix);
      }
      fishRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  // Converging turquoise Tyndall shafts positioned behind/above trireme hull so bow oak stays crisp & high-contrast
  const beams = useMemo(
    () => [
      { pos: [-14.2, 6.2, 10.2] as [number, number, number], rot: [0.16, 0.2, 0.18] as [number, number, number], topR: 1.5, botR: 3.6, wide: true },
      { pos: [-16.0, 6.6, 12.2] as [number, number, number], rot: [0.12, 0.3, -0.06] as [number, number, number], topR: 1.0, botR: 2.7, wide: false },
      { pos: [-10.8, 6.2, 13.0] as [number, number, number], rot: [0.22, -0.1, -0.22] as [number, number, number], topR: 1.15, botR: 2.9, wide: false },
      { pos: [-7.4, 5.8, 7.6] as [number, number, number], rot: [0.28, 0.25, -0.3] as [number, number, number], topR: 1.35, botR: 3.3, wide: true },
      { pos: [-18.4, 6.4, 9.6] as [number, number, number], rot: [0.14, 0.15, 0.28] as [number, number, number], topR: 1.2, botR: 3.0, wide: false },
      { pos: [4.8, FH * 0.45, -4.4] as [number, number, number], rot: [0.22, 0.1, -0.16] as [number, number, number], topR: 1.15, botR: 3.0, wide: true },
    ],
    []
  );

  // Shifted slightly left & lifted cleanly so hull, oars, ram & sternpost silhouette shine above the credenza rail!
  const shipA = 2.46;
  const shipX = Math.cos(shipA) * 15.8;
  const shipZ = Math.sin(shipA) * 15.8;
  const shipY = getAegeanSeabedY(shipX, shipZ);

  return (
    <CulledFloor floorIdx={0}>
      <mesh geometry={seabedGeo} receiveShadow>
        <meshStandardMaterial
          normalMap={rippleNormal}
          normalScale={calmSandNormalScale}
          vertexColors
          color="#FFFFFF"
          roughness={0.86}
        />
      </mesh>
      <mesh geometry={footingGeo} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness}
          color="#C2CECA"
          roughness={0.94}
        />
      </mesh>

      {/* Hero Homeric Greek Trireme (watertight Forma hull/deck/ram/aplustre + woven meander sail & exact rigging) */}
      <group position={[shipX, shipY + 3.2, shipZ]} rotation={[0.04, -shipA + 0.58, -0.05]} scale={1.04}>
        {/* Solid resting kelp/coral seabed mound beneath hull keel so elevated hero ship reads anchored underwater */}
        <mesh position={[0, -0.85, 0]} scale={[2.1, 1.35, 3.8]}>
          <dodecahedronGeometry args={[1.0, 1]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#1E4A56" roughness={0.96} />
        </mesh>
        {/* Forma GLB hull (+X bronze ram rotated +PI/2 -> -Z prow, base y=0 seated into reef mound) */}
        <primitive object={triremeHull} position={[0, -0.18, 0]} rotation={[0, Math.PI * 0.5, 0]} scale={0.68} />
        {[-1.5, -0.7, 0.1, 0.9, 1.7].map((oz, oi) =>
          [-1, 1].map((side) => (
            <mesh
              key={`oar-${oi}-${side}`}
              position={[side * 1.85, 0.65 - (oi % 2) * 0.24, oz]}
              rotation={[0.08, side * 0.22, side * 1.18]}
            >
              <cylinderGeometry args={[0.028, 0.042, 2.9, 6]} />
              <meshStandardMaterial color="#4D3624" roughness={0.80} metalness={0.14} fog={false} />
            </mesh>
          ))
        )}
        <mesh position={[0, 3.35, -0.15]} rotation={[0.02, 0, 0]}>
          <cylinderGeometry args={[0.085, 0.15, 5.2, 10]} />
          <meshStandardMaterial color="#342317" roughness={0.90} fog={false} />
        </mesh>
        <mesh position={[0.04, 5.02, -0.14]} rotation={[0, -0.2, Math.PI * 0.5]}>
          <cylinderGeometry args={[0.055, 0.065, 4.3, 8]} />
          <meshStandardMaterial color="#3E2B1D" roughness={0.88} fog={false} />
        </mesh>
        {riggingSegments.map((seg, ri) => (
          <mesh key={`rig-${ri}`} position={seg.position} quaternion={seg.quaternion}>
            <cylinderGeometry args={[0.015, 0.015, seg.length, 5]} />
            <meshStandardMaterial color="#1B2324" roughness={0.95} fog={false} />
          </mesh>
        ))}
        <mesh geometry={sailGeo} position={[0.06, 3.45, -0.25]} rotation={[0.05, 0.2, 0.04]}>
          <meshStandardMaterial
            map={sailTex}
            color="#E8E1CA"
            emissive="#16424C"
            emissiveIntensity={0.22}
            roughness={0.9}
            transparent
            opacity={0.94}
            side={THREE.DoubleSide}
            fog={false}
          />
        </mesh>
      </group>

      {[
        { deg: 120, h: 6.4 },
        { deg: 168, h: 6.0 },
        { deg: 224, h: 5.2 },
        { deg: 266, h: 4.4 },
      ].map((c, idx) => {
        const a = (c.deg * Math.PI) / 180;
        const r = idx < 2 ? 15.8 : 13.8;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const gy = getAegeanSeabedY(x, z);
        return (
          <group key={`sunken-col-${idx}`} position={[x, gy - 0.72, z]} rotation={[0.02 * (idx - 1), -a, 0.018]}>
            <mesh position={[0, 0.4, 0]} receiveShadow>
              <boxGeometry args={[1.65, 1.3, 1.65]} />
              <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#82ACA8" roughness={0.95} />
            </mesh>
            <mesh geometry={flutedColGeo} position={[0, 0.9, 0]} scale={[1, c.h, 1]} receiveShadow>
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={STONE_NORMAL_SCALE}
                color="#A6C4BE"
                roughness={0.91}
              />
            </mesh>
            <mesh position={[0, 0.9 + c.h + 0.14, 0]}>
              <boxGeometry args={[1.05, 0.24, 1.05]} />
              <meshStandardMaterial map={pbr.travertineAlbedo} color="#92B8B2" roughness={0.92} />
            </mesh>
            {idx === 0 && (
              <mesh position={[0, 0.9 + c.h + 0.38, 0]} rotation={[0, 0.14, 0.02]}>
                <boxGeometry args={[1.06, 0.36, 1.38]} />
                <meshStandardMaterial map={pbr.travertineAlbedo} color="#9BBDB8" roughness={0.93} />
              </mesh>
            )}
          </group>
        );
      })}

      {ruinTransforms.map((rt, i) => {
        const s = rt.scale ?? 1;
        return (
          <mesh
            key={`ruin-pier-${i}`}
            position={[rt.position[0], rt.position[1] - 1.35, rt.position[2]]}
            rotation={[0, rt.rotation?.[1] ?? 0, 0]}
            receiveShadow
          >
            <boxGeometry args={[s * 4.45, 3.0, s * 3.1]} />
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal}
              normalScale={STONE_NORMAL_SCALE}
              color="#76A4A2"
              roughness={0.96}
            />
          </mesh>
        );
      })}
      <InstancedFormaPavilions transforms={ruinTransforms} tintHex="#7EB6B4" hideStele />

      <mesh geometry={causticsGeo}>
        <primitive object={causticsMat} attach="material" />
      </mesh>
      <mesh position={[0, FH - 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[76, 64]} />
        <primitive object={oceanSurfaceMat} attach="material" />
      </mesh>
      <mesh position={[-11.8, FH - 0.18, 9.6]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[26, 26]} />
        <meshBasicMaterial
          map={snellTex}
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          opacity={0.48}
        />
      </mesh>
      {beams.map((b, i) => (
        <mesh key={i} position={b.pos} rotation={b.rot}>
          <cylinderGeometry args={[b.topR, b.botR, FH * 1.15, 28, 1, true]} />
          <primitive object={b.wide ? beamWideMat : beamMat} attach="material" />
        </mesh>
      ))}
      {/* Real Poly Haven photogrammetry mossy rock reef formations (replaces smooth sphere blobs!) */}
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.ph_rock_moss_01}
        transforms={heroReefTransforms}
        normalizeHeight={1}
        castShadow={false}
        receiveShadow
        materialOptions={{
          tintColor: '#96C0BA',
          roughnessMin: 0.78,
          emissive: '#103640',
          emissiveIntensity: 0.18,
        }}
      />
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.coast_boulder}
        transforms={coastBoulderTransforms}
        normalizeHeight={1}
        castShadow={false}
        receiveShadow
        materialOptions={{
          tintColor: '#8FB9B4',
          roughnessMin: 0.82,
          emissive: '#0D303A',
          emissiveIntensity: 0.16,
        }}
      />
      {/* Classical Greek ruin braziers & wellheads seated on sculpted seabed */}
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.greek_ruin_brazier}
        transforms={brazierTransforms1f}
        normalizeHeight={1}
        castShadow={false}
        receiveShadow
        materialOptions={{ tintColor: '#94BCB6', roughnessMin: 0.74 }}
      />
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.greek_well}
        transforms={wellTransforms1f}
        normalizeHeight={1}
        castShadow={false}
        receiveShadow
        materialOptions={{ tintColor: '#9BBDB8', roughnessMin: 0.84 }}
      />
      <instancedMesh ref={amphoraeRef} args={[amphoraGeo, undefined, amphoraCount]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial color="#966A50" roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={kelpRef} args={[kelpGeo, undefined, kelpCount]} frustumCulled={false}>
        <meshStandardMaterial color="#A8DFD6" emissive="#0B3538" emissiveIntensity={0.35} roughness={0.52} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={fishRef} args={[fishGeo, undefined, fishCount]} frustumCulled={false}>
        <meshStandardMaterial
          color="#D2F2FA"
          emissive="#1C687D"
          emissiveIntensity={0.42}
          metalness={0.58}
          roughness={0.26}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
      <instancedMesh ref={bubblesRef} args={[bubbleGeo, undefined, bubbleCount]} frustumCulled={false}>
        <meshStandardMaterial color="#D8F8FC" transparent opacity={0.24} roughness={0.14} metalness={0.1} depthWrite={false} />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 2F · 索福克勒斯 · 剧场 (Open-air propylaea sky, 48-col ashlar colonnade, handled amphorae, alpha olive cards & sculpted bronze masks) */
export const Floor02SophoclesTheater: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const ashlar = useMemo(() => createClassicalAshlarTextures('#D8CFBE', '#9E9382', 12, 2), []);
  const stepAshlar = useMemo(() => createClassicalAshlarTextures('#ECE4D4', '#C4B8A4', 2, 1), []);
  const oliveTex = useMemo(() => createOliveFoliageTexture(), []);
  const flameTex = useMemo(() => createLanternFlameTexture(), []);

  useEffect(() => {
    preloadActCC0Models(1);
  }, []);

  const hillsideOpts = useMemo<SculptedTerrainOptions>(
    () => ({
      shape: 'ring',
      innerRadius: 21.8,
      outerRadius: 58,
      segments: 20,
      radialSegments: 56,
      baseY: 2.8,
      amplitude: 5.4,
      ridgeAmount: 0.35,
      freq: 0.052,
      octaves: 3,
      seed: 2.9,
      shoreSlope: {
        shoreRadius: 25.0,
        width: 7.0,
        innerY: 2.2,
        outerY: 6.4,
        shoreTintColor: '#B8AC96',
      },
      slopeColorLow: '#C4B89E',
      slopeColorHigh: '#DDD4C0',
      hollowColor: '#9C9482',
      steepColor: '#8B8172',
      uvScale: 0.14,
    }),
    []
  );
  const hillsideGeo = useMemo(() => buildSculptedTerrainGeometry(hillsideOpts), [hillsideOpts]);

  const { pineTransforms2f, brazierTransforms2f, wellTransforms2f } = useMemo(() => {
    const pines: CC0InstanceTransform[] = [1.85, 2.12, 2.34, 2.58, 2.84, 3.12, 3.65, 4.35, 5.15, 5.85].map(
      (a, i) => {
        const r = 25.8 + (i % 3) * 3.4;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        return {
          position: [x, sampleSculptedTerrainHeight(hillsideOpts, x, z) - 0.35, z],
          height: 11.2 + (i % 4) * 1.4,
          scaleXZ: 1.05,
          rotationY: -a + i * 1.1,
        };
      }
    );
    const brzs: CC0InstanceTransform[] = [2.36, 2.74, 3.65, 5.2].map((a) => ({
      position: [Math.cos(a) * 13.9, 0.85, Math.sin(a) * 13.9],
      height: 1.45,
      rotationY: -a + Math.PI * 0.5,
    }));
    const wells: CC0InstanceTransform[] = [2.08, 2.86].map((a) => ({
      position: [Math.cos(a) * 16.8, 1.65, Math.sin(a) * 16.8],
      height: 1.25,
      rotationY: -a,
    }));
    return { pineTransforms2f: pines, brazierTransforms2f: brzs, wellTransforms2f: wells };
  }, [hillsideOpts]);

  const colRef = useRef<THREE.InstancedMesh>(null);
  const capRef = useRef<THREE.InstancedMesh>(null);
  const plinthRef = useRef<THREE.InstancedMesh>(null);
  const upperColRef = useRef<THREE.InstancedMesh>(null);
  const upperCapRef = useRef<THREE.InstancedMesh>(null);
  const urnRef = useRef<THREE.InstancedMesh>(null);
  const stepUrnRef = useRef<THREE.InstancedMesh>(null);
  const obPlinthRef = useRef<THREE.InstancedMesh>(null);
  const obShaftRef = useRef<THREE.InstancedMesh>(null);
  const obTipRef = useRef<THREE.InstancedMesh>(null);
  const flamesRef = useRef<Array<THREE.Mesh | null>>([]);

  const upperColCount = 48;

  const {
    stepRings,
    mainSlabGeo,
    skeneCorniceGeo,
    galleryBackWallGeo,
    galleryCorniceGeo,
    galleryFriezeGeo,
    obeliskShaftGeo,
    obeliskPlinthGeo,
    obeliskTipGeo,
    flutedColGeo,
    capGeo,
    plinthGeo,
    urnGeo,
    maskFaceGeo,
    pavilionTransforms,
    maskCols,
    obelisks,
    braziers,
    stepUrnPositions,
  } = useMemo(() => {
    const tiers = [0, 1, 2, 3, 4].map((tier) => ({
      y: tier * 0.85,
      geo: buildCleanRingSlabGeometry(13.2 + tier * 1.45, 14.8 + tier * 1.45, 0.92, 0.04, 0, Math.PI * 2, 56, 0.14),
    }));
    const mGeo = buildCleanRingSlabGeometry(8.2, 13.6, 0.52, 0.035, 0, Math.PI * 2, 56, 0.12);
    // Clean narrow open-air entablature lintel spanning atop the 4 hero fluted columns (zero solid backing blocking sky!)
    const corniceGeo = buildCleanRingSlabGeometry(15.42, 16.56, 0.68, 0.04, 2.295, 2.765, 28, 0.14);

    // Deeper shaded ashlar gallery wall contrasting bright sunlit 48-column colonnade
    const gWall = new THREE.CylinderGeometry(22.8, 22.8, 5.4, 64, 1, true);
    const gFrieze = buildCleanRingSlabGeometry(20.9, 23.1, 0.65, 0.04, 0, Math.PI * 2, 64, 0.14);
    const gCornice = buildCleanRingSlabGeometry(20.4, 23.5, 0.5, 0.06, 0, Math.PI * 2, 64, 0.14);

    // Terracotta amphora urn WITH twin curved handles & flared rim collar
    const uPts = [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.24, 0),
      new THREE.Vector2(0.18, 0.16),
      new THREE.Vector2(0.36, 0.45),
      new THREE.Vector2(0.39, 0.7),
      new THREE.Vector2(0.28, 0.82),
      new THREE.Vector2(0.42, 0.92),
      new THREE.Vector2(0.34, 0.94),
    ];
    const body = new THREE.LatheGeometry(uPts, 16).toNonIndexed();
    const parts: THREE.BufferGeometry[] = [body];
    for (const side of [-1, 1]) {
      const handle = new THREE.TorusGeometry(0.17, 0.032, 6, 12, Math.PI * 1.15);
      handle.rotateZ(side === -1 ? Math.PI * 0.45 : -Math.PI * 0.55);
      handle.translate(side * 0.36, 0.72, 0);
      parts.push(handle.toNonIndexed());
      handle.dispose();
    }
    const uGeo = mergeGeometries(parts)!;
    for (const p of parts) p.dispose();

    const mfGeo = new THREE.SphereGeometry(0.36, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.48);
    mfGeo.rotateX(Math.PI * 0.5);
    mfGeo.scale(0.9, 1.16, 0.38);

    const pavDegs = [22, 82, 142, 202, 262, 322];
    const pTransforms: PavilionTransform[] = pavDegs.map((deg) => {
      const a = (deg * Math.PI) / 180;
      return {
        position: [Math.cos(a) * 19.8, 3.4, Math.sin(a) * 19.8],
        rotation: [0, -a + Math.PI * 0.5, 0],
        scale: 1.24,
      };
    });

    const mCols = [12, 72, 132, 145, 158, 192, 252, 312].map((deg, idx) => {
      const a = (deg * Math.PI) / 180;
      return { a, idx, r: 16.0 };
    });

    const obs = [52, 112, 172, 232, 292, 352].map((deg) => {
      const a = (deg * Math.PI) / 180;
      return { pos: [Math.cos(a) * 12.2, 0, Math.sin(a) * 12.2] as [number, number, number], rotY: -a };
    });

    const brz = [2.36, 2.74, 3.65, 5.2].map((a) => ({
      pos: [Math.cos(a) * 13.9, 0.85, Math.sin(a) * 13.9] as [number, number, number],
      phase: a * 3.1,
    }));

    // Moved a=2.24 -> 2.06 so zero urn clips the 2.26 doorway!
    const sUrns = [
      { a: 1.98, r: 18.6, y: 2.55, s: 1.12 },
      { a: 2.06, r: 19.8, y: 3.4, s: 1.05 },
      { a: 2.86, r: 18.6, y: 2.55, s: 1.1 },
    ];

    return {
      stepRings: tiers,
      mainSlabGeo: mGeo,
      skeneCorniceGeo: corniceGeo,
      galleryBackWallGeo: gWall,
      galleryCorniceGeo: gCornice,
      galleryFriezeGeo: gFrieze,
      obeliskShaftGeo: buildChamferedObeliskShaftGeometry(0.32, 0.18, 4.1, 0.28),
      obeliskPlinthGeo: new THREE.BoxGeometry(0.82, 0.32, 0.82),
      obeliskTipGeo: new THREE.CylinderGeometry(0, 0.24, 0.52, 4),
      flutedColGeo: buildFlutedColumnShaftGeo(0.42, 0.34, 16, 12),
      capGeo: new THREE.BoxGeometry(1.08, 0.28, 1.08),
      plinthGeo: new THREE.BoxGeometry(1.06, 0.36, 1.06),
      urnGeo: uGeo,
      maskFaceGeo: mfGeo,
      pavilionTransforms: pTransforms,
      maskCols: mCols,
      obelisks: obs,
      braziers: brz,
      stepUrnPositions: sUrns,
    };
  }, []);

  useDispose([
    ashlar.albedo,
    ashlar.normal,
    stepAshlar.albedo,
    stepAshlar.normal,
    oliveTex,
    hillsideGeo,
    ...stepRings.map((r) => r.geo),
    mainSlabGeo,
    skeneCorniceGeo,
    galleryBackWallGeo,
    galleryCorniceGeo,
    galleryFriezeGeo,
    obeliskShaftGeo,
    obeliskPlinthGeo,
    obeliskTipGeo,
    flutedColGeo,
    capGeo,
    plinthGeo,
    urnGeo,
    maskFaceGeo,
  ]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    maskCols.forEach((mc, i) => {
      const x = Math.cos(mc.a) * mc.r;
      const z = Math.sin(mc.a) * mc.r;
      const rotY = -mc.a + Math.PI * 0.5;

      if (plinthRef.current) {
        dummy.position.set(x, 1.83, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        plinthRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (colRef.current) {
        dummy.position.set(x, 2.0, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(0.92, 4.3, 0.92);
        dummy.updateMatrix();
        colRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (capRef.current) {
        dummy.position.set(x, 6.38, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        capRef.current.setMatrixAt(i, dummy.matrix);
      }

      const ux = x + Math.cos(rotY) * 1.15;
      const uz = z - Math.sin(rotY) * 1.15;
      if (urnRef.current) {
        // Skip urns directly behind the sweeping right stair curve (a ~ 3.0..3.9 rad) so zero vases clip stair risers!
        const skipClipped = mc.a > 2.9 && mc.a < 3.95;
        dummy.position.set(ux, skipClipped ? -40 : 1.65, uz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        urnRef.current.setMatrixAt(i, dummy.matrix);
      }
    });
    if (plinthRef.current) plinthRef.current.instanceMatrix.needsUpdate = true;
    if (colRef.current) colRef.current.instanceMatrix.needsUpdate = true;
    if (capRef.current) capRef.current.instanceMatrix.needsUpdate = true;
    if (urnRef.current) urnRef.current.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < upperColCount; i++) {
      const a = (i / upperColCount) * Math.PI * 2;
      const x = Math.cos(a) * 21.35;
      const z = Math.sin(a) * 21.35;
      const rotY = -a + Math.PI * 0.5;
      if (upperColRef.current) {
        dummy.position.set(x, 3.6, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(0.84, 4.95, 0.84);
        dummy.updateMatrix();
        upperColRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (upperCapRef.current) {
        dummy.position.set(x, 8.58, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(0.96, 0.9, 0.96);
        dummy.updateMatrix();
        upperCapRef.current.setMatrixAt(i, dummy.matrix);
      }
    }
    if (upperColRef.current) upperColRef.current.instanceMatrix.needsUpdate = true;
    if (upperCapRef.current) upperCapRef.current.instanceMatrix.needsUpdate = true;

    stepUrnPositions.forEach((u, i) => {
      if (stepUrnRef.current) {
        dummy.position.set(Math.cos(u.a) * u.r, u.y, Math.sin(u.a) * u.r);
        dummy.rotation.set(0, -u.a, 0);
        dummy.scale.setScalar(u.s);
        dummy.updateMatrix();
        stepUrnRef.current.setMatrixAt(i, dummy.matrix);
      }
    });
    if (stepUrnRef.current) stepUrnRef.current.instanceMatrix.needsUpdate = true;

    obelisks.forEach((ob, i) => {
      if (obPlinthRef.current) {
        dummy.position.set(ob.pos[0], 0.16, ob.pos[2]);
        dummy.rotation.set(0, ob.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        obPlinthRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (obShaftRef.current) {
        dummy.position.set(ob.pos[0], 0.32, ob.pos[2]);
        dummy.rotation.set(0, ob.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        obShaftRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (obTipRef.current) {
        dummy.position.set(ob.pos[0], 4.65, ob.pos[2]);
        dummy.rotation.set(0, ob.rotY + Math.PI / 4, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        obTipRef.current.setMatrixAt(i, dummy.matrix);
      }
    });
    if (obPlinthRef.current) obPlinthRef.current.instanceMatrix.needsUpdate = true;
    if (obShaftRef.current) obShaftRef.current.instanceMatrix.needsUpdate = true;
    if (obTipRef.current) obTipRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy, maskCols, obelisks, stepUrnPositions]);

  useFrame((state) => {
    if (!isFloorNear(1, 0.85)) return;
    const t = state.clock.elapsedTime;
    flamesRef.current.forEach((m, i) => {
      if (!m) return;
      const p = braziers[i]?.phase ?? i;
      const flicker = 0.88 + Math.sin(t * 7.5 + p) * 0.14 + Math.cos(t * 13.0 + p) * 0.06;
      m.scale.set(flicker * 0.9, flicker * 1.18, 1);
      m.lookAt(state.camera.position);
    });
  });

  return (
    <CulledFloor floorIdx={1}>
      <mesh geometry={mainSlabGeo} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness}
          color="#EDE6D8"
          roughness={0.94}
        />
      </mesh>
      {stepRings.map((ring, idx) => (
        <mesh key={`amph-${idx}`} geometry={ring.geo} position={[0, ring.y, 0]} receiveShadow>
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal}
            normalScale={SOFT_CURB_NORMAL_SCALE}
            color={idx % 2 === 0 ? '#E8DFCE' : '#DCD2BE'}
            roughness={0.94}
          />
        </mesh>
      ))}

      {/* Warm shaded Roman cream travertine upper gallery wall contrasting crisp sunlit 48-column colonnade */}
      <mesh geometry={galleryBackWallGeo} position={[0, 6.2, 0]} receiveShadow>
        <meshStandardMaterial
          map={ashlar.albedo}
          normalMap={ashlar.normal}
          normalScale={STONE_NORMAL_SCALE}
          color="#C9BCA8"
          roughness={0.96}
          side={THREE.BackSide}
        />
      </mesh>
      <mesh geometry={galleryFriezeGeo} position={[0, 8.75, 0]} receiveShadow>
        <meshStandardMaterial map={stepAshlar.albedo} normalMap={stepAshlar.normal} color="#DED4C0" roughness={0.92} />
      </mesh>
      <mesh geometry={galleryCorniceGeo} position={[0, 9.25, 0]} receiveShadow>
        <meshStandardMaterial map={stepAshlar.albedo} normalMap={stepAshlar.normal} color="#F2EBDC" roughness={0.9} />
      </mesh>
      <instancedMesh ref={upperColRef} args={[flutedColGeo, undefined, upperColCount]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={stepAshlar.albedo} normalMap={stepAshlar.normal} color="#F6EFE2" roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={upperCapRef} args={[capGeo, undefined, upperColCount]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={stepAshlar.albedo} color="#EAE1CF" roughness={0.9} />
      </instancedMesh>

      {/* Recessed paneled oak doorway niches framed cleanly with molded travertine pilasters */}
      {[1.92, 2.26, 2.84].map((da, di) => (
        <group key={`door-${di}`} position={[Math.cos(da) * 22.45, 5.2, Math.sin(da) * 22.45]} rotation={[0, -da - Math.PI * 0.5, 0]}>
          <mesh>
            <boxGeometry args={[1.6, 2.8, 0.18]} />
            <meshStandardMaterial color="#4A3424" roughness={0.92} />
          </mesh>
          {/* Vertical paneled door muntins + brass ring */}
          {[-0.45, 0, 0.45].map((dx, xi) => (
            <mesh key={xi} position={[dx, 0, 0.1]}>
              <boxGeometry args={[0.06, 2.65, 0.06]} />
              <meshStandardMaterial color="#2D1E14" roughness={0.9} />
            </mesh>
          ))}
          <mesh position={[-0.22, -0.05, 0.14]}>
            <torusGeometry args={[0.09, 0.02, 6, 12]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} metalness={0.82} roughness={0.34} />
          </mesh>
          <mesh position={[0, 0, -0.08]}>
            <boxGeometry args={[1.98, 3.12, 0.22]} />
            <meshStandardMaterial map={stepAshlar.albedo} color="#E2D8C4" roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.62, 0.08]}>
            <boxGeometry args={[2.22, 0.26, 0.36]} />
            <meshStandardMaterial map={stepAshlar.albedo} color="#F2EBDC" roughness={0.9} />
          </mesh>
        </group>
      ))}

      {/* Clean open-air entablature lintel spanning the 4 hero columns (bright cerulean sky shines through!) */}
      <mesh geometry={skeneCorniceGeo} position={[0, 6.72, 0]} receiveShadow>
        <meshStandardMaterial map={stepAshlar.albedo} normalMap={stepAshlar.normal} color="#F0E8D8" roughness={0.9} />
      </mesh>
      <InstancedFormaPavilions transforms={pavilionTransforms} hideStele />

      <instancedMesh ref={plinthRef} args={[plinthGeo, undefined, maskCols.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={stepAshlar.albedo} color="#E2D8C6" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={colRef} args={[flutedColGeo, undefined, maskCols.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={stepAshlar.albedo} normalMap={stepAshlar.normal} color="#F4ECE0" roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={capRef} args={[capGeo, undefined, maskCols.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={stepAshlar.albedo} color="#ECE2D0" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={urnRef} args={[urnGeo, undefined, maskCols.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial color="#BA7550" roughness={0.84} />
      </instancedMesh>
      <instancedMesh ref={stepUrnRef} args={[urnGeo, undefined, stepUrnPositions.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial color="#AC6A48" roughness={0.84} />
      </instancedMesh>

      {/* Skip olive foliage card for any urn tucked behind the stair curve */}
      {maskCols.map((mc, i) => {
        if (mc.a > 2.9 && mc.a < 3.95) return null;
        const x = Math.cos(mc.a) * mc.r;
        const z = Math.sin(mc.a) * mc.r;
        const rotY = -mc.a + Math.PI * 0.5;
        return (
          <group
            key={`olive-${i}`}
            position={[x + Math.cos(rotY) * 1.15, 2.74, z - Math.sin(rotY) * 1.15]}
          >
            {[0, 1.05, 2.1].map((ang, ai) => (
              <mesh key={ai} rotation={[0.08 * (ai - 1), ang + i * 0.6, 0]} scale={[1.28, 1.18, 1]}>
                <planeGeometry args={[1, 1]} />
                <meshStandardMaterial
                  map={oliveTex}
                  alphaTest={0.28}
                  transparent
                  roughness={0.92}
                  side={THREE.DoubleSide}
                />
              </mesh>
            ))}
          </group>
        );
      })}

      {/* Sculpted classical Hellenic antique-bronze tragic/comic mask medallions mounted cleanly on entablature lintel */}
      {[
        { a: 2.36, tragic: true },
        { a: 2.68, tragic: false },
      ].map((m, mi) => (
        <group
          key={`frieze-mask-${mi}`}
          position={[Math.cos(m.a) * 15.32, 6.72, Math.sin(m.a) * 15.32]}
          rotation={[0, -m.a - Math.PI * 0.5, 0]}
          scale={1.18}
        >
          <mesh position={[0, 0, 0.1]}>
            <torusGeometry args={[0.45, 0.048, 8, 28]} />
            <meshStandardMaterial color="#B59044" roughness={0.34} metalness={0.8} />
          </mesh>
          <mesh geometry={maskFaceGeo} position={[0, 0, 0.05]}>
            <meshStandardMaterial color="#C8A252" emissive="#2A1D08" emissiveIntensity={0.2} roughness={0.38} metalness={0.78} />
          </mesh>
          {[-0.125, 0.125].map((bx, bi) => (
            <mesh key={bi} position={[bx, 0.12, 0.2]} rotation={[0, 0, (bi === 0 ? 1 : -1) * (m.tragic ? 0.24 : -0.14)]}>
              <boxGeometry args={[0.14, 0.032, 0.045]} />
              <meshStandardMaterial color="#9C7A36" roughness={0.34} metalness={0.8} />
            </mesh>
          ))}
          <mesh position={[0, 0.015, 0.22]} rotation={[0.16, 0, 0]}>
            <boxGeometry args={[0.044, 0.18, 0.058]} />
            <meshStandardMaterial color="#D4B062" roughness={0.3} metalness={0.82} />
          </mesh>
          {[-0.125, 0.125].map((ex, ei) => (
            <mesh key={ei} position={[ex, 0.05, 0.194]} rotation={[0, 0, (ei === 0 ? 1 : -1) * (m.tragic ? 0.14 : -0.06)]} scale={[1.32, 0.52, 0.5]}>
              <circleGeometry args={[0.042, 12]} />
              <meshStandardMaterial color="#382816" roughness={0.92} />
            </mesh>
          ))}
          <group position={[0, -0.15, 0.19]} rotation={[0, 0, m.tragic ? Math.PI : 0]}>
            <mesh scale={[1.14, 0.58, 0.5]}>
              <circleGeometry args={[0.068, 14, 0, Math.PI]} />
              <meshStandardMaterial color="#382816" roughness={0.92} />
            </mesh>
            <mesh scale={[1.14, 0.58, 0.6]}>
              <torusGeometry args={[0.068, 0.018, 6, 14, Math.PI]} />
              <meshStandardMaterial color="#B59044" roughness={0.34} metalness={0.78} />
            </mesh>
          </group>
        </group>
      ))}

      {/* Sculpted Mediterranean stony hillside framing the amphitheater colonnade */}
      <mesh geometry={hillsideGeo} receiveShadow>
        <meshStandardMaterial
          map={pbr.terrainCliffAlbedo}
          normalMap={pbr.terrainCliffNormal}
          roughnessMap={pbr.terrainCliffRoughness}
          normalScale={STONE_NORMAL_SCALE}
          vertexColors
          color="#FFFFFF"
          roughness={0.94}
        />
      </mesh>
      {/* Real CC0 Scots pine Mediterranean skyline trees crowning the amphitheater hillside */}
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.scots_pine}
        transforms={pineTransforms2f}
        normalizeHeight={1}
        castShadow={false}
        receiveShadow
        materialOptions={{
          tintColor: '#98A886',
          doubleSideFoliage: true,
          alphaToCoverage: true,
          roughnessMin: 0.85,
        }}
      />
      {/* Real CC0 Greek ruin braziers (glowing flame sprites aligned overhead!) & courtyard wellheads */}
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.greek_ruin_brazier}
        transforms={brazierTransforms2f}
        normalizeHeight={1}
        castShadow={false}
        receiveShadow
        materialOptions={{ roughnessMin: 0.72 }}
      />
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.greek_well}
        transforms={wellTransforms2f}
        normalizeHeight={1}
        castShadow={false}
        receiveShadow
        materialOptions={{ roughnessMin: 0.84 }}
      />
      {braziers.map((b, i) => (
        <group key={`brazier-${i}`} position={b.pos}>
          <mesh position={[0, 1.38, 0]}>
            <sphereGeometry args={[0.24, 10, 6]} />
            <meshStandardMaterial color="#FFB85C" emissive="#FF7A1C" emissiveIntensity={1.55} roughness={0.5} />
          </mesh>
          <mesh
            ref={(el) => {
              flamesRef.current[i] = el;
            }}
            position={[0, 1.72, 0]}
          >
            <planeGeometry args={[0.78, 0.96]} />
            <meshBasicMaterial
              map={flameTex}
              transparent
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}

      <instancedMesh ref={obPlinthRef} args={[obeliskPlinthGeo, undefined, obelisks.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={stepAshlar.albedo} color="#DFD7C8" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={obShaftRef} args={[obeliskShaftGeo, undefined, obelisks.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={stepAshlar.albedo} normalMap={stepAshlar.normal} normalScale={STONE_NORMAL_SCALE} color="#EFE8DA" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={obTipRef} args={[obeliskTipGeo, undefined, obelisks.length]} frustumCulled={false}>
        <meshStandardMaterial color="#C8A85A" roughnessMap={pbr.brassRoughness} roughness={0.36} metalness={0.78} />
      </instancedMesh>
    </CulledFloor>
  );
};

const CALLIGRAPHY_SCROLL_SPECS = [
  { url: '/textures/calligraphy_scroll_1.webp', aspect: 354 / 1024 },
  { url: '/textures/calligraphy_scroll_2.webp', aspect: 332 / 1024 },
] as const;

/** 3F · 李白 · 蜀道云山 (Authentic CC0 china_pavilion, china_stone_bridge, scots_pine perched on cliff_face crags + calligraphy scrolls & roaring waterfalls) */
export const Floor03LiBaiMountains: React.FC = () => {
  useEffect(() => {
    preloadActCC0Models(1);
  }, []);

  const scrollTextures = useMemo(() => {
    const loader = new THREE.TextureLoader();
    return CALLIGRAPHY_SCROLL_SPECS.map(({ url }) => {
      const tex = loader.load(url);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      tex.magFilter = THREE.LinearFilter;
      return tex;
    });
  }, []);
  const mistBandTex = useMemo(() => createMistBandTexture(), []);
  const flameTex = useMemo(() => createLanternFlameTexture(), []);
  const waterfallMat = useMemo(() => buildAnimatedWaterfallMaterial('#F8FCFF'), []);
  const mistMats = useMemo(
    () => [
      buildFeatheredMistBandMaterial('#F2ECE0', 0.38),
      buildFeatheredMistBandMaterial('#EAE2D4', 0.32),
      buildFeatheredMistBandMaterial('#FBF4E4', 0.24),
    ],
    []
  );

  const { craneGeo } = useMemo(() => {
    const cParts: THREE.BufferGeometry[] = [];
    const bodyShape = new THREE.Shape();
    bodyShape.moveTo(0, -0.34);
    bodyShape.quadraticCurveTo(0.11, 0, 0.03, 0.42);
    bodyShape.lineTo(0.015, 0.72);
    bodyShape.lineTo(0, 0.88);
    bodyShape.lineTo(-0.015, 0.72);
    bodyShape.lineTo(-0.03, 0.42);
    bodyShape.quadraticCurveTo(-0.11, 0, 0, -0.34);
    const body = new THREE.ExtrudeGeometry(bodyShape, { depth: 0.04, bevelEnabled: false, curveSegments: 8 });
    body.rotateX(Math.PI * 0.5);
    cParts.push(body.toNonIndexed());
    body.dispose();

    for (const side of [-1, 1]) {
      const wing = new THREE.Shape();
      wing.moveTo(0, 0.14);
      wing.quadraticCurveTo(side * 0.46, 0.38, side * 1.18, 0.06);
      wing.quadraticCurveTo(side * 0.94, -0.14, side * 0.46, -0.16);
      wing.quadraticCurveTo(side * 0.18, -0.12, 0, -0.16);
      wing.closePath();
      const wGeo = new THREE.ExtrudeGeometry(wing, { depth: 0.014, bevelEnabled: false, curveSegments: 10 });
      wGeo.rotateX(Math.PI * 0.5);
      wGeo.rotateZ(side * 0.22);
      wGeo.translate(0, 0.04, 0.04);
      cParts.push(wGeo.toNonIndexed());
      wGeo.dispose();
    }
    const mergedCrane = mergeGeometries(cParts)!;
    for (const p of cParts) p.dispose();

    return {
      craneGeo: mergedCrane,
    };
  }, []);

  const cranesRef = useRef<THREE.InstancedMesh>(null);
  const sprayPtsRef = useRef<THREE.Points>(null);
  const craneCount = 12;

  // Real CC0 cliff_face crag clusters rising out of the ink cloud sea beneath pavilions & mountain pines
  const cliffFaceTransforms3f = useMemo<CC0InstanceTransform[]>(
    () => [
      { position: [Math.cos(2.56) * 16.5, -5.2, Math.sin(2.56) * 16.5], height: 7.8, scaleXZ: 1.12, rotationY: -2.56 + Math.PI * 0.5, color: '#8A9AA2' },
      { position: [Math.cos(2.48) * 17.8, -5.8, Math.sin(2.48) * 17.8], height: 7.2, scaleXZ: 1.05, rotationY: -2.48 + Math.PI * 0.42, color: '#788993' },
      { position: [Math.cos(2.04) * 15.6, -3.2, Math.sin(2.04) * 15.6], height: 6.2, scaleXZ: 0.96, rotationY: -2.04 + Math.PI * 0.55, color: '#8898A0' },
      { position: [Math.cos(1.78) * 17.6, -4.4, Math.sin(1.78) * 17.6], height: 7.2, scaleXZ: 1.08, rotationY: -1.78 + Math.PI * 0.48, color: '#7E8F98' },
      { position: [Math.cos(2.96) * 14.0, -1.6, Math.sin(2.96) * 14.0], height: 7.0, scaleXZ: 0.92, rotationY: -2.96 + Math.PI * 0.5, color: '#758690' },
      { position: [Math.cos(2.84) * 19.6, -3.4, Math.sin(2.84) * 19.6], height: 8.6, scaleXZ: 1.18, rotationY: -2.84 + Math.PI * 0.52, color: '#84949E' },
      { position: [Math.cos(4.18) * 17.2, -5.8, Math.sin(4.18) * 17.2], height: 7.6, scaleXZ: 1.12, rotationY: -4.18 + Math.PI * 0.5, color: '#7F9099' },
      { position: [Math.cos(4.9) * 17.4, -4.2, Math.sin(4.9) * 17.4], height: 7.4, scaleXZ: 1.08, rotationY: -4.9 + Math.PI * 0.5, color: '#8596A0' },
    ],
    []
  );

  // Real CC0 Scots pines perched atop the cliff_face crags (replacing flat stick ink pines!)
  const scotsPineTransforms3f = useMemo<CC0InstanceTransform[]>(
    () => [
      { position: [Math.cos(2.04) * 15.2, 2.35, Math.sin(2.04) * 15.2], height: 6.2, scaleXZ: 1.04, rotationY: -2.04 + 1.1 },
      { position: [Math.cos(1.78) * 17.4, 2.25, Math.sin(1.78) * 17.4], height: 7.6, scaleXZ: 1.08, rotationY: -1.78 + 2.2 },
      { position: [Math.cos(2.96) * 13.8, 4.95, Math.sin(2.96) * 13.8], height: 6.4, scaleXZ: 0.98, rotationY: -2.96 + 0.8 },
      { position: [Math.cos(2.84) * 19.4, 4.45, Math.sin(2.84) * 19.4], height: 7.8, scaleXZ: 1.12, rotationY: -2.84 + 1.9 },
      { position: [Math.cos(3.8) * 16.4, 1.4, Math.sin(3.8) * 16.4], height: 6.8, scaleXZ: 1.05, rotationY: -3.8 + 0.5 },
      { position: [Math.cos(4.9) * 17.2, 2.6, Math.sin(4.9) * 17.2], height: 7.2, scaleXZ: 1.06, rotationY: -4.9 + 1.5 },
    ],
    []
  );

  const { sprayGeo, sprayMat } = useMemo(() => {
    const n = 42;
    const pos = new Float32Array(n * 3);
    const pavX = Math.cos(2.56) * 16.4;
    const pavZ = Math.sin(2.56) * 16.4;
    for (let i = 0; i < n; i++) {
      pos[i * 3] = pavX + ((i * 1.73) % 4.6) - 2.3;
      pos[i * 3 + 1] = 0.2 + ((i * 0.41) % 4.2);
      pos[i * 3 + 2] = pavZ + ((i * 2.19) % 4.6) - 2.3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      map: mistBandTex,
      color: '#F4F0E6',
      size: 1.9,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      sizeAttenuation: true,
    });
    return { sprayGeo: g, sprayMat: m };
  }, [mistBandTex]);

  useDispose([
    ...scrollTextures,
    waterfallMat,
    ...mistMats,
    craneGeo,
    sprayGeo,
    sprayMat,
  ]);

  // Lifted hero cranes cleanly above the pagoda finial (y = 8.4..9.4)!
  const craneSeeds = useMemo(
    () => [
      { angle0: 2.34, r: 17.5, y: 8.6, speed: 0.22, phase: 0.2, hero: true },
      { angle0: 2.48, r: 18.8, y: 9.25, speed: 0.19, phase: 1.8, hero: true },
      { angle0: 2.68, r: 18.0, y: 8.45, speed: 0.24, phase: 3.1, hero: true },
      { angle0: 2.42, r: 20.0, y: 9.1, speed: 0.18, phase: 4.5, hero: true },
      ...Array.from({ length: craneCount - 4 }, (_, i) => ({
        angle0: 1.85 + i * 0.48,
        r: 16.8 + (i % 4) * 2.1,
        y: 7.4 + (i % 3) * 1.1,
        speed: 0.085 + (i % 3) * 0.014,
        phase: i * 1.1,
        hero: false,
      })),
    ],
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state) => {
    if (!isFloorNear(2, 0.85)) return;
    const t = state.clock.elapsedTime;
    waterfallMat.uniforms.uTime.value = t;
    mistMats[0].uniforms.uTime.value = t;
    mistMats[1].uniforms.uTime.value = t * 0.8;
    mistMats[2].uniforms.uTime.value = t * 0.45;
    if (sprayPtsRef.current) {
      sprayPtsRef.current.position.y = Math.sin(t * 0.7) * 0.32;
      sprayPtsRef.current.rotation.y = Math.sin(t * 0.35) * 0.025;
    }

    if (cranesRef.current) {
      for (let i = 0; i < craneCount; i++) {
        const c = craneSeeds[i];
        const a = c.hero ? c.angle0 + Math.sin(t * c.speed + c.phase) * 0.14 : c.angle0 + t * c.speed;
        const bob = Math.sin(t * 1.5 + c.phase) * 0.22;
        const bank = Math.sin(t * 2.4 + c.phase) * 0.14;
        dummy.position.set(Math.cos(a) * c.r, c.y + bob, Math.sin(a) * c.r);
        dummy.rotation.set(0, -a + (c.hero ? Math.PI * 0.5 : Math.PI), bank);
        dummy.scale.setScalar(c.hero ? 1.14 : 0.92 + (i % 3) * 0.16);
        dummy.updateMatrix();
        cranesRef.current.setMatrixAt(i, dummy.matrix);
      }
      cranesRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const bannerAngles = [1.68, 2.16, 2.94, 4.35];

  return (
    <CulledFloor floorIdx={2}>
      {/* Softer atmospheric Xuan-paper Shanshui karst parallax peaks */}
      <ParallaxHorizonBand
        textureUrl="/textures/backdrops/backdrop_3f_shanshui.webp"
        floorIdx={2}
        radius={30}
        height={22}
        yOffset={3.2}
        opacity={0.78}
        tintHex="#EFE8DA"
        repeatX={2}
        parallaxY={0.95}
        parallaxRot={0.04}
      />
      <ParallaxHorizonBand
        textureUrl="/textures/backdrops/backdrop_3f_shanshui.webp"
        floorIdx={2}
        radius={46}
        height={30}
        yOffset={6.8}
        opacity={0.5}
        tintHex="#E2E5DF"
        repeatX={2}
        parallaxY={0.55}
        parallaxRot={-0.025}
      />
      <mesh position={[0, 0.35, 0]}>
        <cylinderGeometry args={[14.2, 14.2, 4.6, 28, 1, true]} />
        <primitive object={mistMats[0]} attach="material" />
      </mesh>
      <mesh position={[0, 2.2, 0]}>
        <cylinderGeometry args={[20.5, 20.5, 6.2, 28, 1, true]} />
        <primitive object={mistMats[1]} attach="material" />
      </mesh>
      <mesh position={[0, 8.4, 0]}>
        <cylinderGeometry args={[50.0, 50.0, 10.5, 28, 1, true]} />
        <primitive object={mistMats[2]} attach="material" />
      </mesh>

      {/* Authentic CC0 china_pavilion perched on real cliff_face crags rising out of the ink cloud sea */}
      {[
        { ang: 2.56, r: 16.4, y: 1.65, h: 7.4 },
        { ang: 4.18, r: 17.2, y: 0.85, h: 6.8 },
      ].map((p, pIdx) => (
        <group
          key={`pavilion-${pIdx}`}
          position={[Math.cos(p.ang) * p.r, p.y, Math.sin(p.ang) * p.r]}
          rotation={[0, -p.ang + Math.PI * 0.5, 0]}
        >
          <mesh position={[0, -0.45, 2.35]}>
            <planeGeometry args={[7.4, 3.2]} />
            <meshBasicMaterial map={mistBandTex} color="#F6EFE2" transparent opacity={0.62} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          <SingleCC0GLB
            url={CC0_MODEL_PATHS.china_pavilion}
            normalizeHeight={p.h}
            castShadow={false}
            receiveShadow
            materialOptions={{ roughnessMin: 0.72, tintColor: '#E8E4DA' }}
          />
          <mesh position={[0, 3.1, 0]}>
            <sphereGeometry args={[0.24, 12, 10]} />
            <meshStandardMaterial color="#FFE2B0" emissive="#FFAA48" emissiveIntensity={1.35} roughness={0.4} />
          </mesh>
          <mesh position={[0, 3.1, 0.28]}>
            <planeGeometry args={[1.15, 1.15]} />
            <meshBasicMaterial
              map={flameTex}
              transparent
              opacity={0.55}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[2.85, 0.35, -0.25]} rotation={[0.04, 0, -0.04]}>
            <planeGeometry args={[2.05, 13.0]} />
            <primitive object={waterfallMat} attach="material" />
          </mesh>
          <mesh position={[2.85, -4.4, 0.1]}>
            <planeGeometry args={[4.8, 2.8]} />
            <meshBasicMaterial map={mistBandTex} color="#F2EDE2" transparent opacity={0.55} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
      {/* Authentic CC0 Chinese stone arch bridge spanning the roaring gorge left of hero pavilion */}
      <SingleCC0GLB
        url={CC0_MODEL_PATHS.china_stone_bridge}
        position={[Math.cos(2.26) * 16.8, 1.25, Math.sin(2.26) * 16.8]}
        rotation={[0, -2.26 + Math.PI * 0.5, 0]}
        normalizeHeight={2.6}
        castShadow={false}
        receiveShadow
        materialOptions={{ roughnessMin: 0.85, tintColor: '#D5D2C8' }}
      />

      {/* Clear unobstructed Left-Cliff & Right-Under-Stair roaring waterfalls */}
      <group position={[Math.cos(1.92) * 18.8, 3.2, Math.sin(1.92) * 18.8]} rotation={[0, -1.92 - Math.PI * 0.5, 0]}>
        <mesh>
          <planeGeometry args={[2.3, 9.4]} />
          <primitive object={waterfallMat} attach="material" />
        </mesh>
        <mesh position={[0, -3.8, 0.3]}>
          <planeGeometry args={[5.2, 3.0]} />
          <meshBasicMaterial map={mistBandTex} color="#F4EEE2" transparent opacity={0.68} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
      {/* Crisp unobstructed dark ink-slate waterfall gorge + swirling mist clearly BELOW scroll roller */}
      <group position={[Math.cos(3.08) * 16.0, -0.6, Math.sin(3.08) * 16.0]} rotation={[0, -3.08 - Math.PI * 0.5, 0]}>
        <mesh position={[0.05, -0.6, 0.08]}>
          <planeGeometry args={[2.6, 9.2]} />
          <meshBasicMaterial color="#DCECF2" transparent opacity={0.42} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0.05, -0.6, 0.16]}>
          <planeGeometry args={[2.3, 9.4]} />
          <primitive object={waterfallMat} attach="material" />
        </mesh>
        <mesh position={[0, -4.1, 0.5]}>
          <planeGeometry args={[7.0, 3.4]} />
          <meshBasicMaterial map={mistBandTex} color="#F6F1E6" transparent opacity={0.78} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Real CC0 cliff_face crags & scots_pine mountain trees */}
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.cliff_face}
        transforms={cliffFaceTransforms3f}
        normalizeHeight={1}
        castShadow={false}
        receiveShadow
        materialOptions={{ tintColor: '#8A9AA2', roughnessMin: 0.88 }}
      />
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.scots_pine}
        transforms={scotsPineTransforms3f}
        normalizeHeight={1}
        castShadow={false}
        receiveShadow
        materialOptions={{
          tintColor: '#667E76',
          doubleSideFoliage: true,
          alphaToCoverage: true,
          roughnessMin: 0.86,
        }}
      />
      <instancedMesh ref={cranesRef} args={[craneGeo, undefined, craneCount]} frustumCulled={false}>
        <meshStandardMaterial color="#38444C" roughness={0.76} side={THREE.DoubleSide} />
      </instancedMesh>
      <points ref={sprayPtsRef} geometry={sprayGeo} material={sprayMat} frustumCulled={false} />

      {/* Lifted scroll on right slightly higher & clear of lower mist waterfall */}
      {bannerAngles.map((a, idx) => {
        const specIdx = idx % CALLIGRAPHY_SCROLL_SPECS.length;
        const scrollH = 4.1;
        const scrollW = scrollH * CALLIGRAPHY_SCROLL_SPECS[specIdx].aspect;
        const yOff = idx === 2 ? 3.85 : 2.55 + (idx % 2) * 0.45;
        return (
          <group
            key={`scroll-banner-${idx}`}
            position={[Math.cos(a) * 14.3, yOff, Math.sin(a) * 14.3]}
            rotation={[0, -a - Math.PI * 0.5, 0]}
          >
            {/* Outer warm silk border BEHIND the calligraphy artwork (z = -0.04) */}
            <mesh position={[0, 0, -0.04]}>
              <planeGeometry args={[scrollW + 0.24, scrollH + 0.36]} />
              <meshStandardMaterial color="#E6DDD0" roughness={0.95} side={THREE.DoubleSide} />
            </mesh>
            {/* Calligraphy scroll artwork facing camera (+Z) */}
            <mesh position={[0, 0, 0.01]}>
              <planeGeometry args={[scrollW, scrollH]} />
              <meshStandardMaterial map={scrollTextures[specIdx]} roughness={0.94} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, scrollH / 2 + 0.16, 0.02]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.044, 0.044, scrollW + 0.48, 10]} />
              <meshStandardMaterial color="#7D623E" roughness={0.45} metalness={0.55} />
            </mesh>
            <mesh position={[0, -scrollH / 2 - 0.16, 0.02]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.052, 0.052, scrollW + 0.5, 10]} />
              <meshStandardMaterial color="#3A3026" roughness={0.5} metalness={0.35} />
            </mesh>
            <mesh position={[0, -scrollH * 0.45, 0.18]}>
              <planeGeometry args={[scrollW + 1.8, 1.8]} />
              <meshBasicMaterial map={mistBandTex} color="#F2ECE0" transparent opacity={0.48} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          </group>
        );
      })}
    </CulledFloor>
  );
};

/** 4F · 但丁 · 九重神曲 (Aspect-fixed Milky Way, ashlar Nine Circles colonnades, clear armillaries, star-node constellations & golden ember chasm) */
export const Floor04DanteParadiso: React.FC = () => {
  const ashlar = useMemo(() => createClassicalAshlarTextures('#6A666E', '#2A2830', 8, 2), []);
  const zodiacTex = useMemo(() => createZodiacBandTexture(), []);
  const milkyWayTex = useMemo(() => createDanteMilkyWayTexture(), []);
  const mistBandTex = useMemo(() => createMistBandTexture(), []);
  const starTex = useMemo(() => createGlareNodeTexture(), []);

  const heroArmillaryRef = useRef<THREE.Group>(null);
  const abyssArmillaryRef = useRef<THREE.Group>(null);
  const upperRingRef = useRef<THREE.Mesh>(null);
  const embersRef = useRef<THREE.Points>(null);

  const upperColRef = useRef<THREE.InstancedMesh>(null);
  const lowerColRef = useRef<THREE.InstancedMesh>(null);
  const upperArchRef = useRef<THREE.InstancedMesh>(null);
  const lowerArchRef = useRef<THREE.InstancedMesh>(null);

  const upperTiers = useMemo(
    () => [
      { r: 16.4, y: 2.35, cols: 36, h: 3.1 },
      { r: 21.8, y: 5.85, cols: 44, h: 3.5 },
      { r: 27.6, y: 9.25, cols: 52, h: 3.6 },
    ],
    []
  );
  const lowerTiers = useMemo(
    () => [
      { r: 15.6, y: -2.4, cols: 32, h: 2.8 },
      { r: 12.8, y: -5.6, cols: 26, h: 2.7 },
      { r: 10.2, y: -8.6, cols: 22, h: 2.5 },
    ],
    []
  );

  const totalUpperCols = upperTiers.reduce((s, t) => s + t.cols, 0);
  const totalLowerCols = lowerTiers.reduce((s, t) => s + t.cols, 0);

  const {
    tierDeckGeos,
    lowerDeckGeos,
    colGeo,
    archCapGeo,
    emberGeo,
    emberMat,
    constellationGeo,
    constellationMat,
    constellationNodes,
  } = useMemo(() => {
    const uDecks = upperTiers.map((t) => {
      const d = buildCleanRingSlabGeometry(t.r - 0.78, t.r + 1.1, 0.56, 0.04, 0, Math.PI * 2, 64, 0.16);
      applyWorldBoxUVs(d, 0.25);
      return d;
    });
    const lDecks = lowerTiers.map((t) => {
      const d = buildCleanRingSlabGeometry(t.r - 0.72, t.r + 0.95, 0.48, 0.04, 0, Math.PI * 2, 56, 0.16);
      applyWorldBoxUVs(d, 0.25);
      return d;
    });

    const cGeo = buildFlutedColumnShaftGeo(0.26, 0.21, 10, 10);
    const aShape = new THREE.Shape();
    aShape.moveTo(-1.42, 0);
    aShape.lineTo(1.42, 0);
    aShape.lineTo(1.42, 1.38);
    aShape.lineTo(-1.42, 1.38);
    aShape.closePath();
    const archHole = new THREE.Path();
    archHole.absarc(0, 0.0, 0.88, 0, Math.PI, false);
    archHole.lineTo(-0.88, 0);
    archHole.lineTo(0.88, 0);
    aShape.holes.push(archHole);
    const acGeo = new THREE.ExtrudeGeometry(aShape, { depth: 0.46, bevelEnabled: false, curveSegments: 10 });
    acGeo.translate(0, 0, -0.23);
    applyWorldBoxUVs(acGeo, 0.4);

    const n = 110;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = 2.0 + ((i * 2.39996) % 2.1);
      const r = 9.0 + (i % 7) * 1.15;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = -8.2 + ((i * 0.67) % 16.0);
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const eGeo = new THREE.BufferGeometry();
    eGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const eMat = new THREE.PointsMaterial({
      map: starTex,
      color: '#FFD07E',
      size: 0.36,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });

    const pts: number[] = [];
    const nodeSet: [number, number, number][] = [];
    const clusters = [
      [
        [2.74, 24.5, 10.6], [2.83, 25.0, 12.1], [2.94, 24.4, 12.7], [3.06, 24.0, 11.4], [2.94, 24.4, 12.7], [3.01, 24.6, 14.2],
      ],
    ];
    clusters.forEach((cl) => {
      for (let i = 0; i < cl.length; i++) {
        const p = cl[i];
        nodeSet.push([Math.cos(p[0]) * p[1], p[2], Math.sin(p[0]) * p[1]]);
      }
      for (let i = 0; i < cl.length - 1; i++) {
        const p0 = cl[i];
        const p1 = cl[i + 1];
        pts.push(
          Math.cos(p0[0]) * p0[1], p0[2], Math.sin(p0[0]) * p0[1],
          Math.cos(p1[0]) * p1[1], p1[2], Math.sin(p1[0]) * p1[1]
        );
      }
    });
    const conGeo = new THREE.BufferGeometry();
    conGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const conMat = new THREE.LineBasicMaterial({
      color: '#F8DA9A',
      transparent: true,
      opacity: 0.65,
    });

    return {
      tierDeckGeos: uDecks,
      lowerDeckGeos: lDecks,
      colGeo: cGeo,
      archCapGeo: acGeo,
      emberGeo: eGeo,
      emberMat: eMat,
      constellationGeo: conGeo,
      constellationMat: conMat,
      constellationNodes: nodeSet,
    };
  }, [upperTiers, lowerTiers, starTex]);

  useDispose([
    ashlar.albedo,
    ashlar.normal,
    zodiacTex,
    milkyWayTex,
    ...tierDeckGeos,
    ...lowerDeckGeos,
    colGeo,
    archCapGeo,
    emberGeo,
    emberMat,
    constellationGeo,
    constellationMat,
  ]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    let idx = 0;
    upperTiers.forEach((t) => {
      for (let i = 0; i < t.cols; i++) {
        const a = (i / t.cols) * Math.PI * 2;
        const rotY = -a + Math.PI * 0.5;
        if (upperColRef.current) {
          dummy.position.set(Math.cos(a) * t.r, t.y + 0.35, Math.sin(a) * t.r);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, t.h, 1);
          dummy.updateMatrix();
          upperColRef.current.setMatrixAt(idx, dummy.matrix);
        }
        if (upperArchRef.current) {
          const midA = a + Math.PI / t.cols;
          dummy.position.set(Math.cos(midA) * t.r, t.y + t.h - 0.1, Math.sin(midA) * t.r);
          dummy.rotation.set(0, -midA + Math.PI * 0.5, 0);
          dummy.scale.set((2 * Math.PI * t.r) / (t.cols * 2.82), 1.0, 1.0);
          dummy.updateMatrix();
          upperArchRef.current.setMatrixAt(idx, dummy.matrix);
        }
        idx++;
      }
    });
    if (upperColRef.current) upperColRef.current.instanceMatrix.needsUpdate = true;
    if (upperArchRef.current) upperArchRef.current.instanceMatrix.needsUpdate = true;

    idx = 0;
    lowerTiers.forEach((t) => {
      for (let i = 0; i < t.cols; i++) {
        const a = (i / t.cols) * Math.PI * 2;
        const rotY = -a + Math.PI * 0.5;
        if (lowerColRef.current) {
          dummy.position.set(Math.cos(a) * t.r, t.y + 0.25, Math.sin(a) * t.r);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(0.95, t.h, 0.95);
          dummy.updateMatrix();
          lowerColRef.current.setMatrixAt(idx, dummy.matrix);
        }
        if (lowerArchRef.current) {
          const midA = a + Math.PI / t.cols;
          dummy.position.set(Math.cos(midA) * t.r, t.y + t.h - 0.15, Math.sin(midA) * t.r);
          dummy.rotation.set(0, -midA + Math.PI * 0.5, 0);
          dummy.scale.set((2 * Math.PI * t.r) / (t.cols * 2.82), 0.92, 0.92);
          dummy.updateMatrix();
          lowerArchRef.current.setMatrixAt(idx, dummy.matrix);
        }
        idx++;
      }
    });
    if (lowerColRef.current) lowerColRef.current.instanceMatrix.needsUpdate = true;
    if (lowerArchRef.current) lowerArchRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy, upperTiers, lowerTiers]);

  useFrame((state, delta) => {
    if (!isFloorNear(3, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    if (heroArmillaryRef.current) heroArmillaryRef.current.rotation.y += dt * 0.09;
    if (abyssArmillaryRef.current) abyssArmillaryRef.current.rotation.y -= dt * 0.07;
    if (upperRingRef.current) upperRingRef.current.rotation.z = t * 0.035;
    if (embersRef.current) {
      embersRef.current.rotation.y = t * 0.015;
      embersRef.current.position.y = Math.sin(t * 0.38) * 0.35;
    }
  });

  return (
    <CulledFloor floorIdx={3}>
      <mesh position={[0, 4.0, 0]}>
        <cylinderGeometry args={[38, 38, 36, 48, 1, true]} />
        <meshBasicMaterial map={milkyWayTex} side={THREE.BackSide} fog={false} />
      </mesh>
      <lineSegments geometry={constellationGeo} material={constellationMat} />
      {/* Glowing star node sprites at every constellation vertex */}
      {constellationNodes.map((pos, ni) => (
        <sprite key={`cstar-${ni}`} position={pos} scale={[1.1, 1.1, 1]}>
          <spriteMaterial
            map={starTex}
            color="#FFE8A8"
            transparent
            opacity={0.92}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </sprite>
      ))}

      {/* Warm incandescent ember-gold abyssal depth glow under the sweeping right stair arch */}
      <mesh position={[0, -9.8, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[28, 48]} />
        <meshBasicMaterial color="#9E5218" transparent opacity={0.9} />
      </mesh>
      <mesh position={[Math.cos(2.96) * 12.2, -5.8, Math.sin(2.96) * 12.2]} rotation={[-Math.PI * 0.5, 0, 0]}>
        <planeGeometry args={[22, 22]} />
        <meshBasicMaterial
          map={starTex}
          color="#FFB64A"
          transparent
          opacity={0.86}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <pointLight
        position={[Math.cos(2.96) * 12.4, -4.6, Math.sin(2.96) * 12.4]}
        color="#FFA63E"
        intensity={5.5}
        distance={22}
        decay={1.8}
      />

      {upperTiers.map((t, i) => (
        <group key={`utier-${i}`} position={[0, t.y, 0]}>
          <mesh geometry={tierDeckGeos[i]} receiveShadow>
            <meshStandardMaterial
              map={ashlar.albedo}
              normalMap={ashlar.normal}
              normalScale={STONE_NORMAL_SCALE}
              color={i === 0 ? '#747078' : i === 1 ? '#666370' : '#585662'}
              roughness={0.92}
            />
          </mesh>
          <mesh geometry={tierDeckGeos[i]} position={[0, t.h + 1.05, 0]} receiveShadow>
            <meshStandardMaterial
              map={ashlar.albedo}
              normalMap={ashlar.normal}
              color={i === 0 ? '#827B7E' : '#6D6B75'}
              roughness={0.9}
            />
          </mesh>
          {i === 0 && (
            <mesh position={[0, 0.42, 0]}>
              <cylinderGeometry args={[t.r - 0.65, t.r - 0.65, 0.24, 48, 1, true]} />
              <meshBasicMaterial
                map={mistBandTex}
                color="#FFC468"
                transparent
                opacity={0.09}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
                side={THREE.DoubleSide}
              />
            </mesh>
          )}
        </group>
      ))}
      <instancedMesh ref={upperColRef} args={[colGeo, undefined, totalUpperCols]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={ashlar.albedo} normalMap={ashlar.normal} color="#78757E" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={upperArchRef} args={[archCapGeo, undefined, totalUpperCols]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={ashlar.albedo} normalMap={ashlar.normal} color="#686670" roughness={0.92} />
      </instancedMesh>

      {lowerTiers.map((t, i) => (
        <group key={`ltier-${i}`} position={[0, t.y, 0]}>
          <mesh geometry={lowerDeckGeos[i]} receiveShadow>
            <meshStandardMaterial
              map={ashlar.albedo}
              normalMap={ashlar.normal}
              color={i === 0 ? '#7E6E5E' : i === 1 ? '#8A6A4E' : '#A07040'}
              emissive={i === 2 ? '#7C4214' : '#3C220A'}
              emissiveIntensity={i === 2 ? 0.72 : 0.36}
              roughness={0.92}
            />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={lowerColRef} args={[colGeo, undefined, totalLowerCols]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial
          map={ashlar.albedo}
          color="#94785C"
          emissive="#4E2C0E"
          emissiveIntensity={0.34}
          roughness={0.9}
        />
      </instancedMesh>
      <instancedMesh ref={lowerArchRef} args={[archCapGeo, undefined, totalLowerCols]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial
          map={ashlar.albedo}
          color="#806A56"
          emissive="#3C220C"
          emissiveIntensity={0.28}
          roughness={0.92}
        />
      </instancedMesh>

      {/* Hero Armillary Astrolabe #1 pulled cleanly clear inside open upper-left sky vault (ZERO stone clipping!) */}
      <group
        ref={heroArmillaryRef}
        position={[Math.cos(2.04) * 12.6, 8.2, Math.sin(2.04) * 12.6]}
        rotation={[0.38, -0.5, 0.24]}
        scale={0.56}
      >
        <mesh>
          <sphereGeometry args={[0.38, 16, 14]} />
          <meshBasicMaterial color="#FFE6A8" />
        </mesh>
        <mesh>
          <planeGeometry args={[2.8, 2.8]} />
          <meshBasicMaterial map={starTex} color="#FFCE78" transparent opacity={0.86} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        {[1.6, 2.35, 3.25].map((r, ri) => (
          <mesh key={ri} rotation={[ri * 0.72, ri * 0.55, ri * 0.35]}>
            <torusGeometry args={[r, 0.044, 10, 64]} />
            <meshStandardMaterial
              color={BRUSHED_BRASS_HEX}
              emissive="#FFBA58"
              emissiveIntensity={0.88}
              roughness={0.25}
              metalness={0.9}
            />
          </mesh>
        ))}
        <mesh rotation={[0.42, 0, -0.18]}>
          <cylinderGeometry args={[3.9, 3.9, 0.65, 56, 1, true]} />
          <meshBasicMaterial map={zodiacTex} transparent opacity={0.86} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Overhead sweeping zodiac ring clearly ABOVE all colonnade tiers (zero stone clipping!) */}
      <mesh
        ref={upperRingRef}
        position={[Math.cos(2.58) * 15.2, 10.6, Math.sin(2.58) * 15.2]}
        rotation={[1.22, 0.42, -0.45]}
      >
        <cylinderGeometry args={[3.2, 3.2, 0.46, 64, 1, true]} />
        <meshBasicMaterial map={zodiacTex} transparent opacity={0.72} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      <group
        ref={abyssArmillaryRef}
        position={[Math.cos(2.96) * 14.2, -5.8, Math.sin(2.96) * 14.2]}
        rotation={[0.55, 0.3, -0.25]}
      >
        {[1.9, 2.75, 3.65].map((r, ri) => (
          <mesh key={ri} rotation={[ri * 0.65, ri * 0.45, 0.2]}>
            <torusGeometry args={[r, 0.044, 10, 56]} />
            <meshBasicMaterial color="#FFCC72" transparent opacity={0.78} blending={THREE.AdditiveBlending} />
          </mesh>
        ))}
      </group>

      <points ref={embersRef} geometry={emberGeo} material={emberMat} frustumCulled={false} />
    </CulledFloor>
  );
};
