import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { getProceduralPBRSuite } from '../pbrTextures';
import {
  CC0_MODEL_PATHS,
  InstancedCC0GLB,
  InstancedNatureGLB,
  NATURE_MODEL_PATHS,
  type CC0InstanceTransform,
  type NatureInstanceTransform,
} from '../NatureAssets';
import {
  buildSculptedTerrainGeometry,
  createRealisticWaterMaterial,
  sampleSculptedTerrainHeight,
  type SculptedTerrainOptions,
} from '../TerrainWater';
import {
  buildCurvedFoliageCardGeo,
  buildRealisticSakuraPineTrunkGeo,
  createBotanicalCardMaterial,
  generateShorelineReedMatrices,
} from '../RealisticFoliage';
import { ParallaxHorizonBand } from '../ParallaxBackdrop';
import { FORMA_MODEL_PATHS, preloadFloorFormaModels, useEnhancedGLTF } from '../FormaAssets';
import {
  createHokusaiWaveMaterial,
  createVolumetricBeamMaterial,
  createVolumetricCloudDomeMaterial,
} from '../CosmicShaders';
import {
  createFresnelWaterMaterial,
  useLocalReflectionProbe,
} from '../LocalReflections';
import {
  BRUSHED_BRASS_HEX,
  CulledFloor,
  InstancedFormaPavilions,
  PavilionTransform,
  STONE_NORMAL_SCALE,
  buildFeatheredMistBandMaterial,
  createGlareNodeTexture,
  createLanternFlameTexture,
  createPetalAlphaTexture,
  createSeaFoamRingTexture,
  createSoftGlowTexture,
  createTudorTimberPlasterTexture,
  isFloorNear,
  useDispose,
} from './shared';

/** Smooth soft-edged lighthouse Fresnel volumetric beam (zero harsh triangle edges) */
function createSoftLighthouseBeamMaterial(colorHex = '#FFE6A8', opacity = 0.24): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec3 n = normalize(vNormalV);
        vec3 v = normalize(vViewPos);
        // Edge-softening grazing falloff eliminates hard cylinder silhouette edges (NaN-safe pow!)
        float edge = pow(max(abs(dot(n, v)), 1e-4), 1.75);
        // Smooth radial fade from lantern lens (vUv.y = 1) outward to open sea (vUv.y = 0)
        float distFade = smoothstep(0.0, 0.72, vUv.y) * smoothstep(1.0, 0.9, vUv.y);
        float nearBoost = mix(0.22, 1.0, pow(max(vUv.y, 1e-4), 1.5));
        float alpha = clamp(edge * distFade * nearBoost * uOpacity, 0.0, 1.0);
        gl_FragColor = vec4(clamp(uColor, vec3(0.0), vec3(2.5)), alpha);
      }
    `,
  });
}

/** Dramatic billowing storm cloud horizon backdrop texture for 8F Hugo tempest */
function createStormCloudBackdropTex(): THREE.CanvasTexture {
  const W = 1024;
  const H = 384;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);

  const hash = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const vnoise = (x: number, y: number, px: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const x0 = ((ix % px) + px) % px;
    const x1 = (((ix + 1) % px) + px) % px;
    const a = hash(x0, iy);
    const b = hash(x1, iy);
    const cc = hash(x0, iy + 1);
    const d = hash(x1, iy + 1);
    return a + (b - a) * ux + (cc - a) * uy + (a - b - cc + d) * ux * uy;
  };

  const img = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    const vy = y / H;
    // Seamless top/bottom feather fade into sky/horizon
    const vMask = Math.min(1, vy / 0.16) * Math.min(1, (1 - vy) / 0.24);
    for (let x = 0; x < W; x++) {
      const ux = (x / W) * 6;
      const n1 = vnoise(ux, vy * 3.5 + 1.2, 6);
      const n2 = vnoise(ux * 2 + 3.1, vy * 7.0 + 0.5, 12);
      const n3 = vnoise(ux * 4 + 1.7, vy * 14.0 + 2.3, 24);
      const billow = n1 * 0.52 + n2 * 0.31 + n3 * 0.17;
      const cloudMask = Math.max(0, Math.min(1, (billow - 0.22) * 1.95)) * vMask;
      // High-drama Hugo storm contrast: brooding charcoal undersides vs crisp moonlit silver-blue breaks
      const lightBreak = Math.max(0, Math.min(1, (n2 * 0.82 + (1 - vy) * 0.48 - 0.44) * 2.5));
      const r = Math.round(16 + billow * 26 + lightBreak * 102);
      const g = Math.round(24 + billow * 34 + lightBreak * 112);
      const b = Math.round(34 + billow * 44 + lightBreak * 124);
      const idx = (y * W + x) * 4;
      img.data[idx] = Math.min(255, r);
      img.data[idx + 1] = Math.min(255, g);
      img.data[idx + 2] = Math.min(255, b);
      img.data[idx + 3] = Math.round(Math.max(0, Math.min(1, cloudMask * 0.92)) * 255);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Continuous weathered coastal stone plaster texture with subtle horizontal coursing (ZERO vertical stripes!) */
function createLighthouseMasonryTex(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;

  const hash = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const vnoise = (x: number, y: number, px: number, py: number) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const x0 = ((ix % px) + px) % px;
    const x1 = (((ix + 1) % px) + px) % px;
    const y0 = ((iy % py) + py) % py;
    const y1 = (((iy + 1) % py) + py) % py;
    const a = hash(x0, y0);
    const b = hash(x1, y0);
    const cc = hash(x0, y1);
    const d = hash(x1, y1);
    return a + (b - a) * ux + (cc - a) * uy + (a - b - cc + d) * ux * uy;
  };

  // Continuous seamlessly-wrapping weathered lime-plaster base with blotchy dampness & salt patina
  const img = ctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    const vy = y / S;
    // Slight darkening near top gallery drip line & lower splash zone
    const topDamp = Math.exp(-Math.pow(vy / 0.14, 2)) * 0.18;
    const botDamp = Math.exp(-Math.pow((1 - vy) / 0.18, 2)) * 0.22;
    for (let x = 0; x < S; x++) {
      const ux = x / S;
      const n1 = vnoise(ux * 6, vy * 6, 6, 6);
      const n2 = vnoise(ux * 14, vy * 14, 14, 14);
      const n3 = vnoise(ux * 32, vy * 32, 32, 32);
      const mottle = n1 * 0.55 + n2 * 0.28 + n3 * 0.17;
      // Soft rust/ochre salt bloom patches where plaster has aged
      const patch = Math.max(0, n1 - 0.58) * 1.4;
      const stain = (topDamp + botDamp) * (0.65 + n2 * 0.7);
      const baseLum = 204 + (mottle - 0.5) * 34 - stain * 76;
      const idx = (y * S + x) * 4;
      img.data[idx] = Math.max(60, Math.min(242, Math.round(baseLum + patch * 14)));
      img.data[idx + 1] = Math.max(58, Math.min(238, Math.round(baseLum - 5 - patch * 2)));
      img.data[idx + 2] = Math.max(54, Math.min(228, Math.round(baseLum - 15 - patch * 18)));
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Subtle irregular horizontal granite masonry courses peeking faintly through weathered stucco
  const rows = 14;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    const ry = r * rh;
    ctx.strokeStyle = `rgba(92, 84, 74, ${0.10 + (r % 3) * 0.035})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, ry);
    ctx.lineTo(S, ry);
    ctx.stroke();

    const off = (r % 2) * 32 + ((r * 17) % 18);
    for (let x = -32; x < S + 32; x += 64) {
      const n = hash(x, r * 3.7);
      if (n > 0.35) {
        // Faint exposed stone block behind worn limewash
        ctx.fillStyle = n > 0.7 ? 'rgba(138, 128, 114, 0.14)' : 'rgba(222, 214, 198, 0.10)';
        ctx.fillRect(x + off + 2, ry + 2, 60, rh - 4);
      }
      ctx.strokeStyle = 'rgba(84, 76, 68, 0.11)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x + off, ry);
      ctx.lineTo(x + off, ry + rh);
      ctx.stroke();
    }
  }

  // Only 3–4 very soft organic rust/moisture trails (broad, irregular, low-alpha — NEVER uniform stripes!)
  const trails = [0.16, 0.43, 0.74, 0.89];
  for (let i = 0; i < trails.length; i++) {
    const tx = trails[i] * S;
    const tw = 24 + i * 7;
    const grad = ctx.createRadialGradient(tx, 26, 4, tx, S * 0.36, S * 0.36);
    grad.addColorStop(0, i % 2 === 0 ? 'rgba(98, 72, 52, 0.22)' : 'rgba(66, 68, 66, 0.18)');
    grad.addColorStop(0.55, 'rgba(88, 74, 62, 0.08)');
    grad.addColorStop(1, 'rgba(80, 72, 64, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(tx - tw * 1.4, 0, tw * 2.8, S * 0.72);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Soft continuous wind-blown chimney smoke ribbon texture for 8F cottage */
function createChimneySmokePlumeTex(): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, W, H);
  // Single unbroken diagonal smoke stream tapering off cleanly at left edge
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const x = W * (0.94 - t * 0.86);
    const y = H * (0.82 - t * 0.58) + Math.sin(t * 7.2) * 8;
    const rad = 10 + t * 38;
    const alpha = (1 - t * 0.82) * 0.16;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rad);
    g.addColorStop(0, `rgba(176, 192, 206, ${alpha})`);
    g.addColorStop(0.55, `rgba(124, 140, 156, ${alpha * 0.55})`);
    g.addColorStop(1, 'rgba(92, 108, 124, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Darker weathered coastal granite ashlar texture for 8F keeper's cottage walls */
function createCoastalStoneWallTex(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#4A515A';
  ctx.fillRect(0, 0, S, S);
  const rows = 9;
  const rh = S / rows;
  let seed = 881;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let r = 0; r < rows; r++) {
    let x = -(r % 2) * 20;
    while (x < S) {
      const bw = 30 + Math.floor(rand() * 28);
      const lum = 88 + Math.floor(rand() * 44);
      ctx.fillStyle = `rgb(${lum + 4}, ${lum + 2}, ${lum})`;
      ctx.fillRect(x + 2, r * rh + 2, bw - 3, rh - 3);
      ctx.fillStyle = 'rgba(255,250,240,0.06)';
      ctx.fillRect(x + 2, r * rh + 2, bw - 3, 3);
      x += bw;
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Alpha-cutout organic Edo woodblock cloud-pad pine needles for 5F */
function createUkiyoePineTex(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  // Branch stem silhouette inside pine pad
  ctx.strokeStyle = '#382E26';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(128, 224);
  ctx.quadraticCurveTo(120, 170, 92, 134);
  ctx.moveTo(122, 176);
  ctx.quadraticCurveTo(148, 150, 176, 132);
  ctx.stroke();

  const pads = [
    { x: 128, y: 92, rx: 64, ry: 34 },
    { x: 74, y: 126, rx: 56, ry: 30 },
    { x: 184, y: 128, rx: 54, ry: 28 },
    { x: 124, y: 148, rx: 70, ry: 34 },
    { x: 96, y: 74, rx: 42, ry: 22 },
  ];
  // Layered soft organic mass base before woodblock needle strokes
  pads.forEach((p, idx) => {
    const grad = ctx.createRadialGradient(p.x, p.y - 6, 4, p.x, p.y, p.rx);
    grad.addColorStop(0, idx === 4 ? '#4F7A66' : '#3A6354');
    grad.addColorStop(0.68, '#284A43');
    grad.addColorStop(1, '#1A3130');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, p.rx * 0.86, p.ry * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();
  });
  // Delicate short woodblock tufts radiating along upper rims
  pads.forEach((p) => {
    for (let i = 0; i < 42; i++) {
      const a = -Math.PI * 1.04 + (i / 41) * Math.PI * 1.08;
      const sx = p.x + Math.cos(a) * p.rx * 0.42;
      const sy = p.y + Math.sin(a) * p.ry * 0.35;
      const len = p.rx * (0.48 + ((i * 13) % 7) * 0.045);
      ctx.strokeStyle = i % 3 === 0 ? '#18302E' : i % 3 === 1 ? '#2F574B' : '#58846D';
      ctx.lineWidth = i % 4 === 0 ? 3.2 : 2.2;
      ctx.beginPath();
      ctx.moveTo(sx, sy + 6);
      ctx.lineTo(p.x + Math.cos(a) * (p.rx * 0.45 + len * 0.56), p.y + Math.sin(a) * (p.ry * 0.45 + len * 0.34));
      ctx.stroke();
    }
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Alpha-cutout painterly ukiyo-e cherry blossom cloud card for 5F */
function createUkiyoeSakuraTex(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);
  const rand = (s: number) => {
    const v = Math.sin(s * 97.3 + 41.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const palette = ['#FCEEF2', '#F8D4DE', '#F0B6C8', '#E69FB8', '#FFF6F8'];
  for (let i = 0; i < 160; i++) {
    const a = rand(i * 3.1) * Math.PI * 2;
    const rad = Math.pow(rand(i * 5.7), 0.62) * 96;
    const px = S * 0.5 + Math.cos(a) * rad * 1.12;
    const py = S * 0.5 + Math.sin(a) * rad * 0.68;
    const br = 7 + rand(i * 11.3) * 11;
    ctx.fillStyle = palette[i % palette.length];
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    ctx.ellipse(px, py, br * 1.12, br * 0.85, rand(i) * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Authentic Hokusai woodblock Mt. Fuji snow-cap texture with layered ukiyo-e tonal bands & sinuous snow tongues */
function createFujiSnowTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Layered ukiyo-e indigo-to-prussian-blue slope base matching fujiSlopeGeo seamlessly at bottom edge
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0.0, '#3C5F84');
  bg.addColorStop(0.32, '#355679');
  bg.addColorStop(0.68, '#2D496A');
  bg.addColorStop(1.0, '#2C4563');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle horizontal woodblock tonal mist bands across lower slopes
  const bandStops = [
    { y: 0.42, h: 0.14, col: 'rgba(66, 98, 130, 0.28)' },
    { y: 0.62, h: 0.16, col: 'rgba(42, 68, 98, 0.34)' },
    { y: 0.82, h: 0.18, col: 'rgba(92, 118, 144, 0.22)' },
  ];
  for (const b of bandStops) {
    const bgd = ctx.createLinearGradient(0, b.y * h, 0, (b.y + b.h) * h);
    bgd.addColorStop(0, 'rgba(44,69,99,0)');
    bgd.addColorStop(0.5, b.col);
    bgd.addColorStop(1, 'rgba(44,69,99,0)');
    ctx.fillStyle = bgd;
    ctx.fillRect(0, b.y * h, w, b.h * h);
  }

  // Soft shadow-snow under-layer (cool pale blue-grey Hokusai bokashi wash)
  const drawSnowPolygon = (yScale: number, fill: string | CanvasGradient, phase: number) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    const steps = 128;
    for (let i = steps; i >= 0; i--) {
      const t = i / steps;
      const a = t * Math.PI * 2;
      // Sinuous irregular sweeping snow tongues (wide soft lobes + narrow deep gullies)
      const lobe =
        0.16 * Math.sin(a * 5 + phase) +
        0.12 * Math.sin(a * 9 - phase * 0.7) +
        0.09 * Math.cos(a * 14 + 0.8) +
        0.05 * Math.sin(a * 23 - 0.4);
      const yNorm = Math.max(0.14, Math.min(0.68, (0.31 + lobe) * yScale));
      ctx.lineTo(t * w, yNorm * h);
    }
    ctx.closePath();
    ctx.fill();
  };

  // Cool blue-grey shadow under-snow extending slightly further than warm ivory cap
  drawSnowPolygon(1.12, 'rgba(154, 178, 198, 0.52)', 0.25);
  // Crisp warm cream-ivory Hokusai snow cap
  const snowGrad = ctx.createLinearGradient(0, 0, 0, h * 0.56);
  snowGrad.addColorStop(0.0, '#FCF8EE');
  snowGrad.addColorStop(0.45, '#F4ECE0');
  snowGrad.addColorStop(0.85, '#E4DECE');
  snowGrad.addColorStop(1.0, '#CBD6DE');
  drawSnowPolygon(1.0, snowGrad, 0.15);

  // Delicate curved blue ink ridge shadows sweeping naturally inside the snow gullies
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    const x0 = (i / 18) * w;
    const depth = 0.22 + (0.09 * Math.sin(a * 5 + 1.2) + 0.06 * Math.cos(a * 9));
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(54, 82, 114, 0.36)' : 'rgba(116, 140, 166, 0.28)';
    ctx.lineWidth = 3 + (i % 3) * 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x0, depth * h * 1.18);
    ctx.quadraticCurveTo(x0 + Math.sin(i * 2.1) * 14, depth * h * 0.65, x0 + Math.cos(i) * 8, depth * h * 0.28);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Weathered Elizabethan oak shingle roof texture + derived bump/normal map for 6F Globe canopies */
function createShingleRoofTextures(): { albedo: THREE.CanvasTexture; normal: THREE.CanvasTexture } {
  const S = 512;
  const aCanvas = document.createElement('canvas');
  aCanvas.width = aCanvas.height = S;
  const aCtx = aCanvas.getContext('2d')!;
  const hCanvas = document.createElement('canvas');
  hCanvas.width = hCanvas.height = S;
  const hCtx = hCanvas.getContext('2d')!;

  aCtx.fillStyle = '#3B2D22';
  aCtx.fillRect(0, 0, S, S);
  hCtx.fillStyle = 'rgb(30,30,30)';
  hCtx.fillRect(0, 0, S, S);

  const rows = 14;
  const rh = S / rows;
  let seed = 6091;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let r = 0; r < rows; r++) {
    const ry = r * rh;
    let x = -(r % 2) * 18;
    while (x < S) {
      const sw = 26 + Math.floor(rand() * 14);
      const tone = 0.78 + rand() * 0.36;
      const rr = Math.round(108 * tone);
      const gg = Math.round(88 * tone);
      const bb = Math.round(68 * tone);
      const g = aCtx.createLinearGradient(0, ry, 0, ry + rh);
      g.addColorStop(0, `rgb(${Math.max(20, rr - 22)}, ${Math.max(16, gg - 18)}, ${Math.max(14, bb - 14)})`);
      g.addColorStop(0.84, `rgb(${rr}, ${gg}, ${bb})`);
      g.addColorStop(1, `rgb(${Math.max(18, rr - 28)}, ${Math.max(14, gg - 22)}, ${Math.max(12, bb - 18)})`);
      aCtx.fillStyle = g;
      aCtx.fillRect(x + 1, ry + 1, sw - 2, rh - 2);

      // Subtle wood grain lines
      aCtx.fillStyle = 'rgba(28, 18, 10, 0.16)';
      aCtx.fillRect(x + 3 + rand() * (sw - 8), ry + 3, 1.5, rh - 6);

      // Bottom overlap shadow
      aCtx.fillStyle = 'rgba(18, 12, 8, 0.55)';
      aCtx.fillRect(x, ry + rh - 3, sw, 3);

      const hv = Math.round(140 + rand() * 80);
      hCtx.fillStyle = `rgb(${hv},${hv},${hv})`;
      hCtx.fillRect(x + 1, ry + 2, sw - 2, rh - 5);
      x += sw;
    }
  }

  const hData = hCtx.getImageData(0, 0, S, S).data;
  const nCanvas = document.createElement('canvas');
  nCanvas.width = nCanvas.height = S;
  const nCtx = nCanvas.getContext('2d')!;
  const nImg = nCtx.createImageData(S, S);
  const sampleH = (x: number, y: number) => hData[((((y % S) + S) % S) * S + (((x % S) + S) % S)) * 4] / 255;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = (sampleH(x + 1, y) - sampleH(x - 1, y)) * 2.4;
      const dy = (sampleH(x, y + 1) - sampleH(x, y - 1)) * 2.8;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const idx = (y * S + x) * 4;
      nImg.data[idx] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((dy * inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;
    }
  }
  nCtx.putImageData(nImg, 0, 0);

  const albedo = new THREE.CanvasTexture(aCanvas);
  albedo.wrapS = albedo.wrapT = THREE.RepeatWrapping;
  albedo.repeat.set(3, 2);
  albedo.colorSpace = THREE.SRGBColorSpace;
  albedo.anisotropy = 4;
  albedo.needsUpdate = true;

  const normal = new THREE.CanvasTexture(nCanvas);
  normal.wrapS = normal.wrapT = THREE.RepeatWrapping;
  normal.repeat.set(3, 2);
  normal.anisotropy = 4;
  normal.needsUpdate = true;
  return { albedo, normal };
}

/** Painted Elizabethan star-and-zodiac "Heavens" underside canopy texture for 6F */
function createHeavensCeilingTex(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(S / 2, S / 2, 18, S / 2, S / 2, S * 0.52);
  grad.addColorStop(0, '#1E335C');
  grad.addColorStop(0.65, '#13203C');
  grad.addColorStop(1, '#0C1428');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);

  // Concentric antique gold zodiac rings & sunburst spokes
  ctx.strokeStyle = 'rgba(222, 178, 92, 0.85)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 195, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(S / 2, S / 2, 152, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(S / 2 + Math.cos(a) * 152, S / 2 + Math.sin(a) * 152);
    ctx.lineTo(S / 2 + Math.cos(a) * 195, S / 2 + Math.sin(a) * 195);
    ctx.stroke();
  }
  // Golden stars scattered across midnight firmament
  for (let i = 0; i < 48; i++) {
    const a = i * 2.39996;
    const r = 24 + ((i * 37) % 165);
    const sx = S / 2 + Math.cos(a) * r;
    const sy = S / 2 + Math.sin(a) * r;
    ctx.fillStyle = i % 3 === 0 ? '#FFE6A2' : '#D9B15E';
    ctx.beginPath();
    ctx.arc(sx, sy, i % 4 === 0 ? 4.2 : 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Rich draped crimson velvet banner texture with vertical fold shading & antique gold Tudor border */
function createVelvetBannerTex(): THREE.CanvasTexture {
  const W = 256;
  const H = 512;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const base = ctx.createLinearGradient(0, 0, W, 0);
  base.addColorStop(0.0, '#5A1018');
  base.addColorStop(0.18, '#9E2230');
  base.addColorStop(0.32, '#5E111B');
  base.addColorStop(0.50, '#B22A3A');
  base.addColorStop(0.68, '#5E111B');
  base.addColorStop(0.82, '#9E2230');
  base.addColorStop(1.0, '#540E16');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  // Subtle vertical velvet sheen vignette
  const vg = ctx.createLinearGradient(0, 0, 0, H);
  vg.addColorStop(0, 'rgba(18, 4, 6, 0.45)');
  vg.addColorStop(0.25, 'rgba(255, 160, 120, 0.06)');
  vg.addColorStop(0.85, 'rgba(20, 4, 6, 0.25)');
  vg.addColorStop(1, 'rgba(10, 2, 4, 0.65)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  // Antique gold woven side borders & central heraldic medallion
  ctx.strokeStyle = '#D4AC58';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 16, W - 36, H - 72);
  ctx.lineWidth = 3;
  ctx.strokeRect(30, 28, W - 60, H - 96);

  ctx.save();
  ctx.translate(W / 2, H * 0.42);
  ctx.strokeStyle = '#DFB864';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, 44, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.fillStyle = '#D9B15E';
    ctx.beginPath();
    ctx.ellipse(Math.cos(a) * 24, Math.sin(a) * 24, 14, 7, a, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#FFE4A0';
  ctx.beginPath();
  ctx.arc(0, 0, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Procedural warm Elizabethan Globe interior wainscoting + candlelit casement bay texture */
function createGlobeGalleryInteriorTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Dark carved warm timber background
  ctx.fillStyle = '#331D11';
  ctx.fillRect(0, 0, w, h);

  // Soft radial candlelight pools inside twin recessed gallery arches
  for (const cx of [w * 0.27, w * 0.73]) {
    const pool = ctx.createRadialGradient(cx, h * 0.48, 8, cx, h * 0.48, 72);
    pool.addColorStop(0, '#FFD48F');
    pool.addColorStop(0.35, '#C47734');
    pool.addColorStop(0.75, '#5E3219');
    pool.addColorStop(1, 'rgba(44, 24, 14, 0)');
    ctx.fillStyle = pool;
    ctx.fillRect(0, 0, w, h);
  }

  // Warm leaded diamond-pane amber lattice windows matching 6f_hero_target.png
  ctx.strokeStyle = 'rgba(34, 18, 8, 0.58)';
  ctx.lineWidth = 2.6;
  for (let offset = -h; offset < w + h; offset += 24) {
    ctx.beginPath();
    ctx.moveTo(offset, 18);
    ctx.lineTo(offset + h * 0.65, h * 0.78);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(offset + h * 0.65, 18);
    ctx.lineTo(offset, h * 0.78);
    ctx.stroke();
  }
  // Vertical carved oak wainscoting paneling & iron transom bars
  ctx.strokeStyle = 'rgba(26, 13, 6, 0.62)';
  ctx.lineWidth = 4;
  for (let x = 0; x <= w; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  for (const ty of [74, 124]) {
    ctx.beginPath();
    ctx.moveTo(0, ty);
    ctx.lineTo(w, ty);
    ctx.stroke();
  }
  // Recessed shadow vignette at bottom sill & top arch soffit
  const bot = ctx.createLinearGradient(0, h * 0.68, 0, h);
  bot.addColorStop(0, 'rgba(20, 10, 6, 0)');
  bot.addColorStop(1, 'rgba(18, 9, 5, 0.72)');
  ctx.fillStyle = bot;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  const top = ctx.createLinearGradient(0, 0, 0, h * 0.24);
  top.addColorStop(0, 'rgba(18, 9, 5, 0.65)');
  top.addColorStop(1, 'rgba(18, 9, 5, 0)');
  ctx.fillStyle = top;
  ctx.fillRect(0, 0, w, h * 0.24);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Builds a sculpted multi-whorl pointed-petal Monet lotus blossom (matching 7f_hero_target.png) */
function buildLotusBlossomGeo(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const appendPart = (geo: THREE.BufferGeometry) => {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const uv = g.attributes.uv;
    const base = positions.length / 3;
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i), p.getY(i), p.getZ(i));
      normals.push(n.getX(i), n.getY(i), n.getZ(i));
      uvs.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
      indices.push(base + i);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  };

  // Helper: sculpted tapered boat-shaped pointed lotus petal along +Z
  const makePetal = (len: number, width: number, cup: number) => {
    const geo = new THREE.PlaneGeometry(width, len, 3, 5);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const v = Math.max(0, Math.min(1, (py + len * 0.5) / len)); // Clamp avoids -1e-17 -> NaN in Math.pow!
      const u = px / (width * 0.5);     // -1..1 across petal
      const profile = Math.sin(Math.pow(v, 0.72) * Math.PI);
      const x = px * (0.28 + 0.78 * profile);
      const z = v * len;
      const y = cup * (u * u * profile * 0.55 + Math.pow(v, 1.8) * 0.45);
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    return geo;
  };

  // Outer whorl: 10 wide gracefully splayed petals resting above water
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const pet = makePetal(0.36, 0.16, 0.08);
    pet.rotateX(-0.18);
    pet.translate(0, 0.025, 0.04);
    pet.rotateY(a);
    appendPart(pet);
  }
  // Middle whorl: 8 raised cupped petals forming luminous chalice
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.2;
    const pet = makePetal(0.30, 0.14, 0.10);
    pet.rotateX(-0.56);
    pet.translate(0, 0.045, 0.035);
    pet.rotateY(a);
    appendPart(pet);
  }
  // Inner whorl: 6 upright curling crown petals
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52;
    const pet = makePetal(0.22, 0.11, 0.10);
    pet.rotateX(-0.98);
    pet.translate(0, 0.055, 0.025);
    pet.rotateY(a);
    appendPart(pet);
  }
  // Center golden stamen cushion
  const core = new THREE.SphereGeometry(0.068, 8, 6);
  core.scale(1, 0.65, 1);
  core.translate(0, 0.085, 0);
  core.computeVertexNormals();
  appendPart(core);

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/** Builds a smooth water-worn irregular fieldstone boulder for natural pond embankments (乱石驳岸) */
function buildPondStoneBoulderGeo(): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(1, 14, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 2.8 + z * 1.9) * Math.cos(y * 2.2 - x * 1.3) * 0.14;
    const n2 = Math.cos(x * 4.7 - z * 3.9 + y * 1.8) * 0.06;
    const flatTop = y > 0.35 ? 0.72 : 1.0;
    const s = 1.0 + n1 + n2;
    pos.setXYZ(i, x * s * 1.28, y * s * 0.62 * flatTop, z * s * 0.92);
  }
  geo.computeVertexNormals();
  return geo;
}

/** 5F · 松尾芭蕉 · 浮世道 (Mt. Fuji in vista, Forma Myojin Torii, drum bridge, river lanterns, non-clipping wave bands & notched sakura) */
export const Floor05BashoUkiyoe: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const toriiRaw = useEnhancedGLTF(FORMA_MODEL_PATHS.myojinTorii5f);
  const toriiClones = useMemo(
    () =>
      [0, 1, 2].map(() => {
        const c = toriiRaw.clone(true);
        c.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = false;
            obj.receiveShadow = true;
          }
        });
        return c;
      }),
    [toriiRaw]
  );

  useEffect(() => {
    preloadFloorFormaModels(5);
  }, []);

  const waveMat = useMemo(() => createHokusaiWaveMaterial(), []);
  const petalTex = useMemo(() => createPetalAlphaTexture(), []);
  const flameTex = useMemo(() => createLanternFlameTexture(), []);
  const foamTex = useMemo(() => createSeaFoamRingTexture(), []);
  const fujiSnowTex = useMemo(() => createFujiSnowTexture(), []);
  const ukiyoePineTex = useMemo(() => createUkiyoePineTex(), []);
  const ukiyoeSakuraTex = useMemo(() => createUkiyoeSakuraTex(), []);
  const cloudBandMat = useMemo(() => buildFeatheredMistBandMaterial('#F4ECE0', 0.48), []);
  const waveCrestMistMat = useMemo(() => buildFeatheredMistBandMaterial('#2B5580', 0.34), []);
  const edoBankOpts = useMemo<SculptedTerrainOptions>(
    () => ({
      shape: 'ring',
      innerRadius: 15.8,
      outerRadius: 34.0,
      segments: 24,
      radialSegments: 72,
      baseY: -2.85,
      amplitude: 0.68,
      ridgeAmount: 0.25,
      freq: 0.11,
      octaves: 4,
      seed: 5.3,
      shoreSlope: {
        shoreRadius: 19.4,
        innerY: -0.55,
        outerY: 0.92,
        width: 3.6,
        shoreTintColor: '#6E7A72',
      },
      slopeColorLow: '#7D877E',
      slopeColorHigh: '#A2AD94',
      hollowColor: '#56605A',
      steepColor: '#586066',
      uvScale: 0.18,
    }),
    []
  );
  const edoBankGeo = useMemo(() => buildSculptedTerrainGeometry(edoBankOpts), [edoBankOpts]);
  const edoSeaRef = useRef<THREE.Mesh>(null);
  const edoSeaMat = useMemo(
    () =>
      createRealisticWaterMaterial({
        normalMapA: pbr.waterNormalA,
        normalMapB: pbr.waterNormalB,
        normalScale: 0.38,
        normalTiling: 0.16,
        flowDir: [0.85, 0.35],
        flowSpeed: 0.32,
        shallowColor: '#2B6274',
        deepColor: '#0E243B',
        absorptionColor: '#163D5C',
        shoreMode: 'inward',
        shoreRadius: 17.2,
        depthStart: 0.0,
        depthEnd: 11.5,
        waveHeight: 0.08,
        waveFreq: 0.24,
        waveSpeed: 0.96,
        waveChop: 0.20,
        foamColor: '#E8F2F8',
        foamAmount: 0.22,
        foamWidth: 1.8,
        whitecapAmount: 0.06,
        skyHorizon: '#EDE4D4',
        skyZenith: '#7FA3C2',
        foliageBounce: '#527392',
        foliageStrength: 0.14,
        reflectTint: '#E6EDF5',
        envIntensity: 0.62,
        fresnelPower: 2.8,
        fresnelBias: 0.08,
        sunDir: [-0.32, 0.55, 0.72],
        sunColor: '#FFE8B8',
        sparkleIntensity: 0.34,
        sparkleSharpness: 72,
        fogColor: '#CAD3DA',
        fogStart: 36,
        fogEnd: 82,
      }),
    [pbr.waterNormalA, pbr.waterNormalB]
  );
  useLocalReflectionProbe({
    floorIdx: 4,
    localPosition: [0, 3.2, 0],
    hideDuringCaptureRef: edoSeaRef,
    targetMaterial: edoSeaMat,
  });

  const sakuraRef = useRef<THREE.InstancedMesh>(null);
  const riverLanternsRef = useRef<THREE.Group>(null);
  const edoReedsRef = useRef<THREE.InstancedMesh>(null);
  const petalCount = 135;

  const {
    fujiSlopeGeo,
    fujiCapGeo,
    petalGeo,
    pineTrunkLeftGeo,
    pineTrunkRightGeo,
    sakuraTrunkGeo,
    boughCardGeo,
    sakuraCardGeo,
    edoReedGeo,
    edoReedData,
    edoBarkMat,
    edoPineMat,
    edoSakuraMat,
    edoReedMat,
  } = useMemo(() => {
    // Graceful concave volcanic profile for Mt. Fuji (Hokusai silhouette)
    const fPts: THREE.Vector2[] = [];
    const cPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 18; i++) {
      const t = i / 18;
      const r = 23.0 * Math.pow(Math.max(0, 1 - t), 1.56) + 2.6 * t;
      const y = t * 23.5;
      fPts.push(new THREE.Vector2(r, y));
      if (t >= 0.46) {
        cPts.push(new THREE.Vector2(r + 0.14, y + 0.08));
      }
    }
    fPts.push(new THREE.Vector2(0, 23.2));
    cPts.push(new THREE.Vector2(0, 23.48));

    const pLeft = buildRealisticSakuraPineTrunkGeo('pine', 51);
    const pRight = buildRealisticSakuraPineTrunkGeo('pine', 89);
    const skBranch = buildRealisticSakuraPineTrunkGeo('sakura', 137);

    // Flip UV.y on cap lathe so top of snow texture (y=0) maps cleanly to Mt. Fuji summit!
    const fcGeo = new THREE.LatheGeometry(cPts, 48);
    const fcUv = fcGeo.attributes.uv;
    for (let i = 0; i < fcUv.count; i++) {
      fcUv.setY(i, 1 - fcUv.getY(i));
    }
    fcUv.needsUpdate = true;

    const reedAngles = Array.from({ length: 18 }, (_, i) => 1.55 + (i / 17) * 4.2);
    const reedData = generateShorelineReedMatrices({
      angles: reedAngles,
      baseRadius: 16.4,
      baseY: -2.42,
      cardsPerClump: 3,
      scaleRange: [1.1, 1.9],
      seed: 515,
    });

    const barkMat = new THREE.MeshStandardMaterial({
      map: pbr.barkPineAlbedo,
      normalMap: pbr.barkPineNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: pbr.barkPineRoughness,
      color: '#7E6B5E',
      roughness: 0.94,
    });

    return {
      fujiSlopeGeo: new THREE.LatheGeometry(fPts, 48),
      fujiCapGeo: fcGeo,
      petalGeo: new THREE.PlaneGeometry(0.18, 0.16),
      pineTrunkLeftGeo: pLeft,
      pineTrunkRightGeo: pRight,
      sakuraTrunkGeo: skBranch,
      boughCardGeo: buildCurvedFoliageCardGeo(1.0, 0.56, 0.12, 0.10, 3, 3),
      sakuraCardGeo: buildCurvedFoliageCardGeo(1.0, 0.86, 0.14, 0.12, 3, 4),
      edoReedGeo: buildCurvedFoliageCardGeo(0.95, 1.15, 0.10, 0.08, 2, 3),
      edoReedData: reedData,
      edoBarkMat: barkMat,
      edoPineMat: createBotanicalCardMaterial(pbr.botanicalPineBough, { alphaTest: 0.25, roughness: 0.88 }),
      edoSakuraMat: createBotanicalCardMaterial(pbr.botanicalSakura, { alphaTest: 0.22, roughness: 0.86, color: '#FFF6F8' }),
      edoReedMat: createBotanicalCardMaterial(pbr.botanicalMarshReeds, { alphaTest: 0.24, roughness: 0.88 }),
    };
  }, [pbr]);

  useDispose([
    waveMat,
    edoSeaMat,
    edoBankGeo,
    cloudBandMat,
    waveCrestMistMat,
    fujiSnowTex,
    ukiyoePineTex,
    ukiyoeSakuraTex,
    fujiSlopeGeo,
    fujiCapGeo,
    petalGeo,
    pineTrunkLeftGeo,
    pineTrunkRightGeo,
    sakuraTrunkGeo,
    boughCardGeo,
    sakuraCardGeo,
    edoReedGeo,
    edoBarkMat,
    edoPineMat,
    edoSakuraMat,
    edoReedMat,
  ]);

  const petalSeeds = useMemo(
    () =>
      Array.from({ length: petalCount }, (_, i) => ({
        a: (i * 2.39996) % (Math.PI * 2),
        r: 5.8 + ((i * 19) % 100) * 0.15,
        y: (i * 0.37) % 10.2,
        speed: 0.3 + (i % 5) * 0.09,
        phase: i * 0.85,
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (!edoReedsRef.current) return;
    edoReedData.matrices.forEach((m, i) => {
      edoReedsRef.current!.setMatrixAt(i, m);
      edoReedsRef.current!.setColorAt(i, edoReedData.colors[i]);
    });
    edoReedsRef.current.instanceMatrix.needsUpdate = true;
    if (edoReedsRef.current.instanceColor) edoReedsRef.current.instanceColor.needsUpdate = true;
  }, [edoReedData]);

  useFrame((state, delta) => {
    if (!isFloorNear(4, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    waveMat.uniforms.uTime.value = t;
    edoSeaMat.uniforms.uTime.value = t;
    cloudBandMat.uniforms.uTime.value = t * 0.65;
    waveCrestMistMat.uniforms.uTime.value = t * 0.45;

    if (sakuraRef.current) {
      for (let i = 0; i < petalCount; i++) {
        const p = petalSeeds[i];
        p.y -= p.speed * dt;
        if (p.y < -0.5) p.y = 10.2;
        const driftA = p.a + t * 0.045 + Math.sin(t + p.phase) * 0.065;
        dummy.position.set(Math.cos(driftA) * p.r, p.y, Math.sin(driftA) * p.r);
        dummy.rotation.set(t * 0.8 + p.phase, driftA, Math.sin(t * 0.75 + p.phase));
        dummy.scale.setScalar(0.95 + (i % 3) * 0.2);
        dummy.updateMatrix();
        sakuraRef.current.setMatrixAt(i, dummy.matrix);
      }
      sakuraRef.current.instanceMatrix.needsUpdate = true;
    }

    if (riverLanternsRef.current) {
      riverLanternsRef.current.children.forEach((child, idx) => {
        child.position.y = -2.28 + Math.sin(t * 1.4 + idx * 1.3) * 0.09;
        child.rotation.z = Math.sin(t * 1.05 + idx * 1.9) * 0.06;
        const glow = 0.92 + Math.sin(t * 4.8 + idx * 2.1) * 0.14;
        child.scale.setScalar(glow);
      });
    }
  });

  // Hero Torii framed cleanly on left edge of vista so Mt. Fuji rises unobstructed at 2.68 rad;
  // zero Torii or waves colliding with 3.55 rad right-stair peek.
  const toriiAngles = [2.42, 4.18, 5.42];
  const riverLanternAngles = [2.22, 2.34, 2.52, 2.64, 2.78, 2.94, 3.12, 3.28];

  const { edoCoastalRocks } = useMemo(() => {
    const coastalRocks: CC0InstanceTransform[] = [
      { position: [Math.cos(1.74) * 16.4, -2.55, Math.sin(1.74) * 16.4], height: 2.2, scaleXZ: 1.25, rotationY: 0.4 },
      { position: [Math.cos(2.22) * 16.6, -2.58, Math.sin(2.22) * 16.6], height: 1.9, scaleXZ: 1.32, rotationY: 1.8 },
      { position: [Math.cos(2.96) * 16.8, -2.55, Math.sin(2.96) * 16.8], height: 2.3, scaleXZ: 1.28, rotationY: 2.6 },
      { position: [Math.cos(4.12) * 17.2, -2.52, Math.sin(4.12) * 17.2], height: 2.4, scaleXZ: 1.35, rotationY: 3.9 },
      { position: [Math.cos(5.32) * 17.0, -2.55, Math.sin(5.32) * 17.0], height: 2.1, scaleXZ: 1.22, rotationY: 5.1 },
    ];
    return { edoCoastalRocks: coastalRocks };
  }, []);

  return (
    <CulledFloor floorIdx={4}>
      {/* Low wave bands + feathered blue sea-mist crest veil (zero straight edge under right stair) */}
      {[21.5, 31.0, 41.0].map((r, idx) => (
        <mesh key={`wave-${idx}`} position={[0, -3.75 + idx * 0.25, 0]}>
          <cylinderGeometry args={[r, r + 1.0, 1.9 + idx * 0.5, 56, 1, true]} />
          <primitive object={waveMat} attach="material" />
        </mesh>
      ))}
      <mesh position={[0, -2.05, 0]}>
        <cylinderGeometry args={[24.0, 24.0, 3.8, 48, 1, true]} />
        <primitive object={waveCrestMistMat} attach="material" />
      </mesh>
      <mesh ref={edoSeaRef} position={[0, -2.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 84, 96, 20]} />
        <primitive object={edoSeaMat} attach="material" />
      </mesh>
      {/* Sculpted pebble & moss riverside embankment framing the Edo river */}
      <mesh geometry={edoBankGeo} receiveShadow>
        <meshStandardMaterial
          map={pbr.terrainRiverPebblesAlbedo}
          normalMap={pbr.terrainRiverPebblesNormal}
          normalScale={new THREE.Vector2(0.72, 0.72)}
          vertexColors
          color="#C2BEB0"
          roughness={0.96}
          metalness={0.0}
          envMapIntensity={0.14}
        />
      </mesh>
      {/* Shoreline reed & cattail clumps blending pebble embankment into river */}
      <instancedMesh ref={edoReedsRef} args={[edoReedGeo, edoReedMat, edoReedData.matrices.length]} frustumCulled={false} />
      {/* Subtle woodblock sea-foam lace accent */}
      <mesh position={[0, -2.42, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[10.5, 23.0, 56]} />
        <meshBasicMaterial map={foamTex} color="#EAF2FA" transparent opacity={0.28} depthWrite={false} />
      </mesh>

      {/* 2.5D Hokusai woodblock pine-ridge & striped-cloud parallax horizon (CMA 1930.189 CC0) */}
      <ParallaxHorizonBand
        textureUrl="/textures/backdrops/backdrop_5f_fuji.webp"
        floorIdx={4}
        radius={44}
        height={18}
        yOffset={3.6}
        opacity={0.72}
        repeatX={2}
        parallaxY={0.7}
        parallaxRot={0.03}
      />
      {/* Iconic snow-capped Mt. Fuji w/ Hokusai indigo gully striations + soft mid-slope cloud collar */}
      <group position={[Math.cos(2.68) * 52, -4.4, Math.sin(2.68) * 52]} scale={[1.05, 0.86, 1.05]}>
        <mesh geometry={fujiSlopeGeo}>
          <meshStandardMaterial color="#2C4563" roughness={0.95} metalness={0.0} />
        </mesh>
        <mesh geometry={fujiCapGeo}>
          <meshStandardMaterial map={fujiSnowTex} color="#FAF4E8" roughness={0.94} metalness={0.0} />
        </mesh>
      </group>
      {/* Delicate floating cloud collar wrapping Mt. Fuji mid-slope */}
      <mesh position={[0, 7.6, 0]}>
        <cylinderGeometry args={[48.0, 48.0, 4.4, 36, 1, true]} />
        <primitive object={cloudBandMat} attach="material" />
      </mesh>

      {/* Soft feathered Ukiyo-e cloud band floating across Mt. Fuji base */}
      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[28.5, 28.5, 5.2, 48, 1, true]} />
        <primitive object={cloudBandMat} attach="material" />
      </mesh>

      {/* Arched vermilion wooden drum bridge (太鼓桥) framed cleanly left of Torii pillar */}
      <group position={[Math.cos(1.94) * 13.6, -0.78, Math.sin(1.94) * 13.6]} rotation={[0, -1.94 + Math.PI * 0.5, 0]}>
        <mesh>
          <torusGeometry args={[4.4, 0.42, 8, 28, Math.PI]} />
          <meshStandardMaterial color="#B83226" roughness={0.52} />
        </mesh>
        {[-0.42, 0.42].map((rz, ri) => (
          <group key={`br-${ri}`} position={[0, 0, rz]}>
            <mesh position={[0, 0.65, 0]}>
              <torusGeometry args={[4.4, 0.085, 6, 28, Math.PI]} />
              <meshStandardMaterial color="#CC3E2E" roughness={0.48} />
            </mesh>
            {[0.28, 0.55, 0.82, 1.09, 1.36, 1.57, 1.78, 2.05, 2.32, 2.59, 2.86].map((ba, bi) => (
              <mesh key={bi} position={[Math.cos(ba) * 4.4, Math.sin(ba) * 4.4 + 0.33, 0]}>
                <cylinderGeometry args={[0.045, 0.052, 0.68, 6]} />
                <meshStandardMaterial color="#A82C22" roughness={0.58} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Delicate white woodblock foam ripple rings wrapping submerged right-stair sakura & pine trunks */}
      {[
        { a: 3.04, r: 17.2, s: 4.4 },
        { a: 3.16, r: 18.8, s: 4.8 },
        { a: 2.86, r: 12.4, s: 3.2 },
      ].map((fp, fi) => (
        <mesh key={`tf-${fi}`} position={[Math.cos(fp.a) * fp.r, -2.4, Math.sin(fp.a) * fp.r]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[fp.s, fp.s]} />
          <meshBasicMaterial map={foamTex} color="#EAF2FA" transparent opacity={0.72} depthWrite={false} />
        </mesh>
      ))}

      {/* Floating paper river lanterns (灯笼流) glowing & reflecting across the indigo water */}
      <group ref={riverLanternsRef}>
        {riverLanternAngles.map((a, idx) => {
          const r = 12.6 + (idx % 3) * 1.45;
          return (
            <group key={`river-l-${idx}`} position={[Math.cos(a) * r, -2.28, Math.sin(a) * r]}>
              <mesh position={[0, -0.1, 0]}>
                <boxGeometry args={[0.42, 0.05, 0.42]} />
                <meshStandardMaterial color="#4B3426" roughness={0.9} />
              </mesh>
              <mesh position={[0, 0.12, 0]}>
                <boxGeometry args={[0.28, 0.34, 0.28]} />
                <meshStandardMaterial color="#FFEBC2" emissive="#FFA84A" emissiveIntensity={1.4} />
              </mesh>
              <mesh position={[0, -0.14, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[1.35, 1.35]} />
                <meshBasicMaterial map={flameTex} color="#FFBE62" transparent opacity={0.34} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            </group>
          );
        })}
      </group>

      {/* Carved stone Toro lanterns with wide submerged pier bases seated firmly in the river */}
      {[1.68, 2.86, 4.75].map((a, idx) => (
        <group key={`toro-${idx}`} position={[Math.cos(a) * 12.4, -1.65, Math.sin(a) * 12.4]}>
          <mesh position={[0, -0.65, 0]}>
            <cylinderGeometry args={[0.42, 0.56, 1.4, 8]} />
            <meshStandardMaterial color="#6D6B66" roughness={0.96} />
          </mesh>
          <mesh position={[0, 1.25, 0]}>
            <cylinderGeometry args={[0.24, 0.34, 2.9, 6]} />
            <meshStandardMaterial color="#9A968D" roughness={0.94} />
          </mesh>
          <mesh position={[0, 2.95, 0]}>
            <boxGeometry args={[0.68, 0.62, 0.68]} />
            <meshStandardMaterial color="#FFE2B0" emissive="#FFB058" emissiveIntensity={1.18} />
          </mesh>
          <mesh position={[0, 2.98, 0.42]}>
            <planeGeometry args={[1.1, 1.1]} />
            <meshBasicMaterial map={flameTex} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 3.45, 0]}>
            <coneGeometry args={[0.78, 0.52, 6]} />
            <meshStandardMaterial color="#7E7A72" roughness={0.94} />
          </mesh>
        </group>
      ))}

      {/* Watertight Forma Myojin Torii gates with sub-water basalt piers, braided shimenawa rope & paper shide */}
      {toriiAngles.map((a, idx) => (
        <group key={`torii-${idx}`} position={[Math.cos(a) * 15.8, -1.15, Math.sin(a) * 15.8]} rotation={[0, -a + Math.PI * 0.5, 0]}>
          {/* Grounded submerged basalt piers reaching below wave plane (-2.5m) */}
          {[-2.35, 2.35].map((px, pIdx) => (
            <mesh key={`pier-${pIdx}`} position={[px, -0.8, 0]}>
              <cylinderGeometry args={[0.42, 0.52, 1.65, 12]} />
              <meshStandardMaterial color="#272426" roughness={0.92} />
            </mesh>
          ))}
          <primitive object={toriiClones[idx]} scale={1.04} />
          {/* Complementary downward-sagging braided shimenawa rope + zigzag paper shide pendants beneath nuki */}
          <mesh position={[0, 4.98, 0.34]} rotation={[0, 0, Math.PI]} scale={[1.0, 0.24, 1.0]}>
            <torusGeometry args={[2.0, 0.085, 6, 20, Math.PI]} />
            <meshStandardMaterial color="#C9AD74" roughness={0.92} />
          </mesh>
          {[-1.2, 0, 1.2].map((sx, si) => (
            <mesh key={si} position={[sx, 4.46 - (si === 1 ? 0.14 : 0), 0.38]}>
              <boxGeometry args={[0.14, 0.42, 0.03]} />
              <meshStandardMaterial color="#F8F4EC" roughness={0.9} />
            </mesh>
          ))}
        </group>
      ))}

      {/* Real Poly Haven bark PBR windswept pines with layered alphaToCoverage cloud-pad boughs */}
      {[
        { a: 1.88, r: 16.4, y: -1.85, h: 7.4, geo: pineTrunkLeftGeo, flip: 1 },
        { a: 3.16, r: 18.8, y: -1.75, h: 7.8, geo: pineTrunkRightGeo, flip: -1 },
      ].map((pt, pi) => (
        <group key={`upine-${pi}`} position={[Math.cos(pt.a) * pt.r, pt.y, Math.sin(pt.a) * pt.r]} rotation={[0, -pt.a - Math.PI * 0.5, 0]}>
          <mesh geometry={pt.geo} material={edoBarkMat} scale={[pt.h, pt.h, pt.h]} />
          {[
            { pos: [pt.flip * 1.9, pt.h * 0.54, 0.35] as [number, number, number], rot: [0.06, 0.14, pt.flip * -0.04] as [number, number, number], sc: pt.h * 0.78 },
            { pos: [pt.flip * -1.4, pt.h * 0.68, -0.25] as [number, number, number], rot: [0.04, -0.24, pt.flip * 0.06] as [number, number, number], sc: pt.h * 0.64 },
            { pos: [pt.flip * 1.4, pt.h * 0.80, -0.45] as [number, number, number], rot: [0.08, 0.34, 0] as [number, number, number], sc: pt.h * 0.58 },
            { pos: [pt.flip * 0.6, pt.h * 0.94, 0.22] as [number, number, number], rot: [0.04, -0.18, 0] as [number, number, number], sc: pt.h * 0.52 },
          ].map((b, bi) => (
            <mesh key={bi} geometry={boughCardGeo} material={edoPineMat} position={b.pos} rotation={b.rot} scale={[b.sc * pt.flip, b.sc, b.sc]} />
          ))}
        </group>
      ))}
      {/* Real Poly Haven bark PBR Edo cherry blossom trees with HD sakura_bough alphaToCoverage sprays */}
      {[
        { a: 3.04, r: 17.4, y: -1.95, h: 6.9, rot: 0.18 },
        { a: 2.02, r: 17.8, y: -1.90, h: 6.4, rot: -0.35 },
        { a: 4.56, r: 18.4, y: -1.85, h: 7.0, rot: 0.6 },
        { a: 5.58, r: 18.2, y: -1.85, h: 6.6, rot: -0.5 },
      ].map((st, si) => (
        <group key={`usak-${si}`} position={[Math.cos(st.a) * st.r, st.y, Math.sin(st.a) * st.r]} rotation={[0, -st.a + Math.PI * 0.5 + st.rot, 0]}>
          <mesh geometry={sakuraTrunkGeo} material={edoBarkMat} scale={[st.h, st.h, st.h]} />
          {[
            { pos: [1.3, st.h * 0.66, 0.32] as [number, number, number], rot: [0.08, 0.16, 0.04] as [number, number, number], sc: st.h * 0.66 },
            { pos: [-1.4, st.h * 0.72, 0.25] as [number, number, number], rot: [0.05, Math.PI - 0.18, -0.05] as [number, number, number], sc: st.h * 0.62 },
            { pos: [0.2, st.h * 0.80, -0.95] as [number, number, number], rot: [-0.08, 1.45, 0.04] as [number, number, number], sc: st.h * 0.58 },
            { pos: [0.8, st.h * 0.90, -0.15] as [number, number, number], rot: [0.10, -0.35, 0.06] as [number, number, number], sc: st.h * 0.54 },
            { pos: [-0.6, st.h * 0.94, 0.12] as [number, number, number], rot: [-0.06, 2.65, -0.04] as [number, number, number], sc: st.h * 0.48 },
          ].map((b, bi) => (
            <mesh key={bi} geometry={sakuraCardGeo} material={edoSakuraMat} position={b.pos} rotation={b.rot} scale={[b.sc, b.sc, b.sc]} />
          ))}
        </group>
      ))}
      {/* Poly Haven photogrammetry coastal boulders lining the Edo river bank */}
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.ph_coastal_rock_01}
        transforms={edoCoastalRocks}
        materialOptions={{ tintColor: '#58626C', roughnessMin: 0.90, envMapIntensity: 0.52 }}
        castShadow={false}
        receiveShadow
      />

      <instancedMesh ref={sakuraRef} args={[petalGeo, undefined, petalCount]} frustumCulled={false}>
        <meshBasicMaterial
          map={petalTex}
          color="#FCE0E8"
          side={THREE.DoubleSide}
          transparent
          opacity={0.88}
          depthWrite={false}
        />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 6F · 莎士比亚 · 环球幕 (Instanced 3-tier Elizabethan "Wooden O" colonnade, "Heavens" stage canopy, draped velvet banners & brass chandeliers — ~16 draw calls!) */
export const Floor06ShakespeareGlobe: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const plasterTex = useMemo(() => createTudorTimberPlasterTexture(), []);
  const galleryTex = useMemo(() => createGlobeGalleryInteriorTexture(), []);
  const shingleTex = useMemo(() => createShingleRoofTextures(), []);
  const heavensTex = useMemo(() => createHeavensCeilingTex(), []);
  const velvetTex = useMemo(() => createVelvetBannerTex(), []);
  const flameTex = useMemo(() => createLanternFlameTexture(), []);
  const starTex = useMemo(() => createGlareNodeTexture(), []);

  const wallArchRef = useRef<THREE.InstancedMesh>(null);
  const backingRef = useRef<THREE.InstancedMesh>(null);
  const hBeamRef = useRef<THREE.InstancedMesh>(null);
  const vPostRef = useRef<THREE.InstancedMesh>(null);
  const spindleRef = useRef<THREE.InstancedMesh>(null);
  const bannerRef = useRef<THREE.InstancedMesh>(null);
  const bannerTrimRef = useRef<THREE.InstancedMesh>(null);
  const chainRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.InstancedMesh>(null);
  const taperRef = useRef<THREE.InstancedMesh>(null);
  const flameRef = useRef<THREE.InstancedMesh>(null);
  const pennantRef = useRef<THREE.Group>(null);

  const tiers = useMemo(() => [0.2, 3.4, 6.6], []);
  const segments = 16;
  const totalBays = tiers.length * segments;
  const spindlesPerBay = 7;
  const bannerCount = 8;
  const chandCount = 8;
  const candlesPerChand = 6;

  const {
    colonnadeWallGeo,
    backingGeo,
    hBeamGeo,
    vPostGeo,
    spindleGeo,
    roofEaveGeo,
    bannerGeo,
    bannerTrimGeo,
    chainGeo,
    chandRingGeo,
    taperGeo,
    flameGeo,
    pennantGeo,
  } = useMemo(() => {
    // True arched Tudor double-bay gallery facade with recessed openings (zero flat checkerboard!)
    const wall = new THREE.Shape();
    wall.moveTo(-3.45, 0);
    wall.lineTo(3.45, 0);
    wall.lineTo(3.45, 3.0);
    wall.lineTo(-3.45, 3.0);
    wall.closePath();

    for (const cx of [-1.62, 1.62]) {
      const hole = new THREE.Path();
      hole.moveTo(cx - 1.12, 0.85);
      hole.lineTo(cx + 1.12, 0.85);
      hole.lineTo(cx + 1.12, 1.98);
      hole.quadraticCurveTo(cx + 0.92, 2.58, cx, 2.68);
      hole.quadraticCurveTo(cx - 0.92, 2.58, cx - 1.12, 1.98);
      hole.closePath();
      wall.holes.push(hole);
    }
    const cWallGeo = new THREE.ExtrudeGeometry(wall, {
      depth: 0.42,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
      curveSegments: 14,
    });
    cWallGeo.translate(0, 0, -0.21);

    // Draped pleated swallowtail crimson velvet stage banner (vertical sine pleats + slight breeze curve!)
    const bShape = new THREE.Shape();
    bShape.moveTo(-0.82, 1.85);
    bShape.lineTo(0.82, 1.85);
    bShape.lineTo(0.76, -1.65);
    bShape.lineTo(0, -1.06);
    bShape.lineTo(-0.76, -1.65);
    bShape.closePath();
    const bGeo = new THREE.ExtrudeGeometry(bShape, { depth: 0.04, bevelEnabled: false, curveSegments: 8 });
    bGeo.translate(0, 0, -0.02);
    // Normalize banner UVs into [0..1]x[0..1] and sculpt soft vertical cloth drapery pleats
    const bp = bGeo.attributes.position;
    const buv = bGeo.attributes.uv;
    for (let i = 0; i < bp.count; i++) {
      const bx = bp.getX(i);
      const by = bp.getY(i);
      const bz = bp.getZ(i);
      const tDown = (1.85 - by) / 3.5;
      const pleat = Math.sin(bx * 6.5) * 0.075 * (0.25 + tDown * 0.75);
      const sway = Math.sin(tDown * Math.PI * 0.85) * 0.09;
      bp.setZ(i, bz + pleat + sway);
      buv.setXY(i, (bx + 0.82) / 1.64, (by + 1.65) / 3.5);
    }
    buv.needsUpdate = true;
    bGeo.computeVertexNormals();

    // Swallowtail crimson theater pennant shape for roof finial (memoized, zero inline render alloc!)
    const pShape = new THREE.Shape();
    pShape.moveTo(-0.92, 0.34);
    pShape.quadraticCurveTo(0.0, 0.16, 0.92, 0.28);
    pShape.lineTo(0.54, 0.0);
    pShape.lineTo(0.92, -0.28);
    pShape.quadraticCurveTo(0.0, -0.16, -0.92, -0.34);
    pShape.closePath();
    const penGeo = new THREE.ShapeGeometry(pShape);

    // Sloped inward-pitching thatched "Wooden O" gallery overhang roof
    const rPts = [
      new THREE.Vector2(15.6, 0.0),
      new THREE.Vector2(17.9, 1.55),
      new THREE.Vector2(18.6, 1.48),
      new THREE.Vector2(18.6, 1.25),
      new THREE.Vector2(15.75, -0.18),
    ];
    const rGeo = new THREE.LatheGeometry(rPts, 32);
    rGeo.computeVertexNormals();

    return {
      colonnadeWallGeo: cWallGeo,
      // Overlap tier backing slightly (3.45m) so ZERO royal-blue sky leaks horizontally between tiers!
      backingGeo: new THREE.BoxGeometry(6.95, 3.45, 0.28),
      hBeamGeo: new THREE.BoxGeometry(7.05, 0.34, 0.38),
      vPostGeo: new THREE.BoxGeometry(0.34, 3.12, 0.38),
      spindleGeo: new THREE.CylinderGeometry(0.055, 0.068, 0.78, 6),
      roofEaveGeo: rGeo,
      bannerGeo: bGeo,
      bannerTrimGeo: new THREE.BoxGeometry(1.74, 0.14, 0.12),
      chainGeo: new THREE.CylinderGeometry(0.03, 0.03, 4.2, 6),
      chandRingGeo: new THREE.TorusGeometry(0.92, 0.055, 8, 22),
      taperGeo: new THREE.CylinderGeometry(0.045, 0.05, 0.32, 7),
      flameGeo: new THREE.PlaneGeometry(0.38, 0.48),
      pennantGeo: penGeo,
    };
  }, []);

  useDispose([
    galleryTex,
    shingleTex.albedo,
    shingleTex.normal,
    heavensTex,
    velvetTex,
    colonnadeWallGeo,
    backingGeo,
    hBeamGeo,
    vPostGeo,
    spindleGeo,
    roofEaveGeo,
    bannerGeo,
    bannerTrimGeo,
    chainGeo,
    chandRingGeo,
    taperGeo,
    flameGeo,
    pennantGeo,
  ]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    let bayIdx = 0;
    let hIdx = 0;
    let vIdx = 0;
    let sIdx = 0;
    let bIdx = 0;
    const r = 17.5;

    tiers.forEach((ty, ti) => {
      for (let i = 0; i < segments; i++) {
        const a = (i / segments) * Math.PI * 2;
        const cosA = Math.cos(a);
        const sinA = Math.sin(a);
        const rotY = -a - Math.PI * 0.5;
        const px = cosA * r;
        const pz = sinA * r;
        // Normal pointing inward toward center stage
        const inX = -cosA;
        const inZ = -sinA;
        const tanX = -sinA;
        const tanZ = cosA;

        if (wallArchRef.current) {
          dummy.position.set(px, ty, pz);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          wallArchRef.current.setMatrixAt(bayIdx, dummy.matrix);
        }
        if (backingRef.current) {
          dummy.position.set(px - inX * 0.65, ty + 1.5, pz - inZ * 0.65);
          dummy.rotation.set(0, rotY, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          backingRef.current.setMatrixAt(bayIdx, dummy.matrix);
          // Subtle per-window candlelit warmth/brightness variation across the 3-tier Globe gallery
          const hashW = Math.sin(i * 19.3 + ti * 7.1) * 0.5 + 0.5;
          const tierBoost = ti === 2 ? 0.72 : ti === 1 ? 0.92 : 0.84;
          const lum = tierBoost * (0.62 + hashW * 0.52);
          const col = new THREE.Color().setRGB(
            Math.min(1, lum * 1.12),
            Math.min(1, lum * (0.86 + hashW * 0.14)),
            Math.min(1, lum * (0.66 + hashW * 0.12))
          );
          backingRef.current.setColorAt(bayIdx, col);
        }
        bayIdx++;

        // Horizontal Tudor lintel + continuous handrail + sill beams (shifted +0.28m to prevent z-fighting!)
        for (const oy of [0.1, 0.92, 2.94]) {
          if (hBeamRef.current) {
            dummy.position.set(px + inX * 0.28, ty + oy, pz + inZ * 0.28);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(1, oy === 0.92 ? 0.42 : 1, oy === 0.92 ? 0.65 : 1);
            dummy.updateMatrix();
            hBeamRef.current.setMatrixAt(hIdx++, dummy.matrix);
          }
        }
        // Vertical corner & center posts
        for (const tx of [-3.3, 0, 3.3]) {
          if (vPostRef.current) {
            dummy.position.set(px + inX * 0.24 + tanX * tx, ty + 1.5, pz + inZ * 0.24 + tanZ * tx);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            vPostRef.current.setMatrixAt(vIdx++, dummy.matrix);
          }
        }
        // Turned oak balustrade spindles lining lower gallery openings
        for (let k = 0; k < spindlesPerBay; k++) {
          const sx = -2.75 + (k / (spindlesPerBay - 1)) * 5.5;
          if (Math.abs(sx) < 0.25) continue;
          if (spindleRef.current) {
            dummy.position.set(px + inX * 0.26 + tanX * sx, ty + 0.56, pz + inZ * 0.26 + tanZ * sx);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            spindleRef.current.setMatrixAt(sIdx++, dummy.matrix);
          }
        }

        // Crimson velvet swallowtail banners on alternating mid-tier bays
        if (ti === 1 && i % 2 === 0 && bIdx < bannerCount) {
          if (bannerRef.current) {
            dummy.position.set(px + inX * 0.52, ty + 0.45, pz + inZ * 0.52);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            bannerRef.current.setMatrixAt(bIdx, dummy.matrix);
          }
          if (bannerTrimRef.current) {
            dummy.position.set(px + inX * 0.54, ty + 2.3, pz + inZ * 0.54);
            dummy.rotation.set(0, rotY, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            bannerTrimRef.current.setMatrixAt(bIdx, dummy.matrix);
          }
          bIdx++;
        }
      }
    });

    if (wallArchRef.current) wallArchRef.current.instanceMatrix.needsUpdate = true;
    if (backingRef.current) {
      backingRef.current.instanceMatrix.needsUpdate = true;
      if (backingRef.current.instanceColor) backingRef.current.instanceColor.needsUpdate = true;
    }
    if (hBeamRef.current) hBeamRef.current.instanceMatrix.needsUpdate = true;
    if (vPostRef.current) vPostRef.current.instanceMatrix.needsUpdate = true;
    if (spindleRef.current) {
      spindleRef.current.count = sIdx;
      spindleRef.current.instanceMatrix.needsUpdate = true;
    }
    if (bannerRef.current) bannerRef.current.instanceMatrix.needsUpdate = true;
    if (bannerTrimRef.current) bannerTrimRef.current.instanceMatrix.needsUpdate = true;

    for (let i = 0; i < chandCount; i++) {
      const a = (i / chandCount) * Math.PI * 2 + 0.18;
      const cx = Math.cos(a) * 13.8;
      const cz = Math.sin(a) * 13.8;
      if (chainRef.current) {
        dummy.position.set(cx, 7.2, cz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        chainRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (ringRef.current) {
        dummy.position.set(cx, 5.1, cz);
        dummy.rotation.set(Math.PI * 0.5, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ringRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (taperRef.current) {
        for (let k = 0; k < candlesPerChand; k++) {
          const ka = (k / candlesPerChand) * Math.PI * 2;
          dummy.position.set(cx + Math.cos(ka) * 0.92, 5.28, cz + Math.sin(ka) * 0.92);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          taperRef.current.setMatrixAt(i * candlesPerChand + k, dummy.matrix);
        }
      }
    }
    if (chainRef.current) chainRef.current.instanceMatrix.needsUpdate = true;
    if (ringRef.current) ringRef.current.instanceMatrix.needsUpdate = true;
    if (taperRef.current) taperRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy, tiers]);

  useFrame((state) => {
    if (!isFloorNear(5, 0.85)) return;
    const t = state.clock.elapsedTime;
    if (flameRef.current) {
      for (let i = 0; i < chandCount; i++) {
        const a = (i / chandCount) * Math.PI * 2 + 0.18;
        const cx = Math.cos(a) * 13.8;
        const cz = Math.sin(a) * 13.8;
        for (let k = 0; k < candlesPerChand; k++) {
          const idx = i * candlesPerChand + k;
          const ka = (k / candlesPerChand) * Math.PI * 2;
          const flicker = 0.88 + Math.sin(t * 7.8 + idx * 1.2) * 0.14;
          dummy.position.set(cx + Math.cos(ka) * 0.92, 5.56, cz + Math.sin(ka) * 0.92);
          dummy.lookAt(state.camera.position);
          dummy.scale.set(flicker, flicker * 1.12, 1);
          dummy.updateMatrix();
          flameRef.current.setMatrixAt(idx, dummy.matrix);
        }
      }
      flameRef.current.instanceMatrix.needsUpdate = true;
    }
    if (pennantRef.current) {
      pennantRef.current.rotation.y = Math.sin(t * 2.2) * 0.14;
    }
  });

  const stageA = 2.58;

  return (
    <CulledFloor floorIdx={5}>
      {/* Instanced 3-tier Elizabethan "Wooden O" arched colonnade */}
      <instancedMesh ref={wallArchRef} args={[colonnadeWallGeo, undefined, totalBays]} frustumCulled={false}>
        <meshStandardMaterial map={plasterTex} normalMap={pbr.plasterNormal} color="#E6D6BC" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={backingRef} args={[backingGeo, undefined, totalBays]} frustumCulled={false}>
        <meshBasicMaterial map={galleryTex} color="#FFFFFF" />
      </instancedMesh>
      <instancedMesh ref={hBeamRef} args={[hBeamGeo, undefined, totalBays * 3]} frustumCulled={false}>
        <meshStandardMaterial map={pbr.oakAlbedo} color="#634229" roughness={0.82} />
      </instancedMesh>
      <instancedMesh ref={vPostRef} args={[vPostGeo, undefined, totalBays * 3]} frustumCulled={false}>
        <meshStandardMaterial map={pbr.oakAlbedo} color="#523520" roughness={0.84} />
      </instancedMesh>
      <instancedMesh ref={spindleRef} args={[spindleGeo, undefined, totalBays * spindlesPerBay]} frustumCulled={false}>
        <meshStandardMaterial color="#704B2F" roughness={0.78} />
      </instancedMesh>

      {/* Overhanging pitched shingled "Wooden O" gallery eave roof */}
      <mesh geometry={roofEaveGeo} position={[0, 9.55, 0]}>
        <meshStandardMaterial map={shingleTex.albedo} normalMap={shingleTex.normal} normalScale={STONE_NORMAL_SCALE} color="#C4A886" roughness={0.92} side={THREE.DoubleSide} />
      </mesh>

      {/* Star-painted "Heavens" Elizabethan stage canopy centered in hero vista (2.58 rad) */}
      <group position={[Math.cos(stageA) * 14.2, 0.2, Math.sin(stageA) * 14.2]} rotation={[0, -stageA + Math.PI * 0.5, 0]}>
        {[-2.25, 2.25].map((px, i) => (
          <group key={i} position={[px, 0, 0]}>
            <mesh position={[0, 3.15, 0]}>
              <cylinderGeometry args={[0.24, 0.28, 6.2, 12]} />
              <meshStandardMaterial map={pbr.oakAlbedo} color="#5D3D24" roughness={0.8} />
            </mesh>
            {/* Molded gilded Corinthian-inspired capital & collar ring */}
            <mesh position={[0, 6.08, 0]}>
              <cylinderGeometry args={[0.31, 0.26, 0.14, 12]} />
              <meshStandardMaterial color={BRUSHED_BRASS_HEX} metalness={0.86} roughness={0.32} />
            </mesh>
            <mesh position={[0, 6.25, 0]}>
              <boxGeometry args={[0.74, 0.24, 0.74]} />
              <meshStandardMaterial color={BRUSHED_BRASS_HEX} metalness={0.84} roughness={0.34} />
            </mesh>
          </group>
        ))}
        {/* Stepped moulded cornice fascia + midnight-blue zodiac frieze */}
        <mesh position={[0, 6.46, 0]}>
          <boxGeometry args={[5.95, 0.12, 4.35]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} metalness={0.78} roughness={0.38} />
        </mesh>
        <mesh position={[0, 6.62, 0]}>
          <boxGeometry args={[5.8, 0.24, 4.2]} />
          <meshStandardMaterial color="#182744" roughness={0.68} />
        </mesh>
        <mesh position={[0, 6.78, 0]}>
          <boxGeometry args={[6.18, 0.14, 4.58]} />
          <meshStandardMaterial map={pbr.oakAlbedo} color="#63452C" roughness={0.82} />
        </mesh>
        {/* Painted star & zodiac "Heavens" underside ceiling (flush gold ring, brighter zodiac stars!) */}
        <mesh position={[0, 6.39, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
          <planeGeometry args={[5.6, 4.0]} />
          <meshStandardMaterial map={heavensTex} emissiveMap={heavensTex} emissive="#768CC2" emissiveIntensity={0.85} roughness={0.68} />
        </mesh>
        <mesh position={[0, 6.38, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[1.28, 0.032, 8, 32]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} emissive="#D4A64A" emissiveIntensity={0.5} metalness={0.88} roughness={0.28} />
        </mesh>
        {[-1.4, -0.5, 0.5, 1.4, 0].map((sx, si) => (
          <mesh key={si} position={[sx, 6.32, si % 2 === 0 ? -0.6 : 0.6]} rotation={[Math.PI * 0.5, 0, 0]}>
            <planeGeometry args={[0.58, 0.58]} />
            <meshBasicMaterial map={starTex} color="#FFE4A0" transparent blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {/* Playhouse gable roof with oak shingle albedo/normal + fluttering swallowtail crimson pennant */}
        <mesh position={[0, 7.72, 0]} rotation={[0, Math.PI * 0.25, 0]}>
          <coneGeometry args={[3.62, 1.85, 4]} />
          <meshStandardMaterial map={shingleTex.albedo} normalMap={shingleTex.normal} normalScale={STONE_NORMAL_SCALE} color="#D2B48E" roughness={0.90} />
        </mesh>
        <mesh position={[0, 9.25, 0]}>
          <cylinderGeometry args={[0.04, 0.05, 1.9, 6]} />
          <meshStandardMaterial color="#3B2A1E" roughness={0.8} />
        </mesh>
        <mesh position={[0, 10.22, 0]}>
          <sphereGeometry args={[0.095, 10, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} metalness={0.9} roughness={0.28} />
        </mesh>
        <group ref={pennantRef} position={[0, 9.75, 0]}>
          <mesh geometry={pennantGeo} position={[0.92, 0, 0]}>
            <meshStandardMaterial map={velvetTex} color="#D83848" emissive="#420C14" emissiveIntensity={0.38} roughness={0.72} side={THREE.DoubleSide} />
          </mesh>
        </group>
      </group>

      {/* Instanced draped pleated crimson velvet swallowtail banners with gold border & trim bar */}
      <instancedMesh ref={bannerRef} args={[bannerGeo, undefined, bannerCount]} frustumCulled={false}>
        <meshStandardMaterial map={velvetTex} emissive="#2D080C" emissiveIntensity={0.28} roughness={0.82} />
      </instancedMesh>
      <instancedMesh ref={bannerTrimRef} args={[bannerTrimGeo, undefined, bannerCount]} frustumCulled={false}>
        <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.32} metalness={0.88} />
      </instancedMesh>

      {/* Solid circular oak plank pit floor spanning fully under right stairs (warm candlelit oak bounce!) */}
      <mesh position={[0, -0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[21.0, 48]} />
        <meshStandardMaterial map={pbr.oakAlbedo} color="#A67E56" emissive="#2D1C0C" emissiveIntensity={0.34} roughness={0.82} />
      </mesh>

      {/* Instanced brass theatrical chandeliers with flickering flames */}
      <instancedMesh ref={chainRef} args={[chainGeo, undefined, chandCount]} frustumCulled={false}>
        <meshStandardMaterial color="#58462A" metalness={0.8} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={ringRef} args={[chandRingGeo, undefined, chandCount]} frustumCulled={false}>
        <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.32} metalness={0.88} />
      </instancedMesh>
      <instancedMesh ref={taperRef} args={[taperGeo, undefined, chandCount * candlesPerChand]} frustumCulled={false}>
        <meshStandardMaterial color="#F2E7CF" roughness={0.78} />
      </instancedMesh>
      <instancedMesh ref={flameRef} args={[flameGeo, undefined, chandCount * candlesPerChand]} frustumCulled={false}>
        <meshBasicMaterial map={flameTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </instancedMesh>
    </CulledFloor>
  );
};

/** Lush feathered wisteria vine & raceme cascade texture for 7F Giverny wrought-iron pergolas (ZERO square top!) */
function createWisteriaCurtainTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 384;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const rand = (s: number) => {
    const v = Math.sin(s * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };

  // Organic arched olive-green leafy vine crown fading smoothly at BOTH left/right/top margins (no straight bar!)
  for (let i = 0; i < 86; i++) {
    const u = rand(i * 4.3 + 1);
    const archH = Math.sin(u * Math.PI); // 0 at edges -> 1 at center crown
    const lx = 18 + u * (w - 36);
    const ly = 26 + (1 - archH) * 48 + (rand(i * 9.1) - 0.5) * 34;
    const rw = 10 + rand(i * 6.7) * 14 * (0.45 + 0.55 * archH);
    const rh = 5 + rand(i * 11.3) * 8;
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate((rand(i * 3.9) - 0.5) * 2.2);
    ctx.fillStyle =
      i % 4 === 0 ? '#4B7144' : i % 4 === 1 ? '#648E54' : i % 4 === 2 ? '#80A865' : '#96B874';
    ctx.beginPath();
    ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Graceful teardrop hanging lavender, lilac & blush-ivory wisteria flower racemes
  const racemes = [
    { x: 34, y0: 66, len: 165, hue: '#A78DD2' },
    { x: 58, y0: 54, len: 230, hue: '#C9A8DE' },
    { x: 84, y0: 44, len: 280, hue: '#9C82CC' },
    { x: 112, y0: 42, len: 310, hue: '#DFB6DC' },
    { x: 138, y0: 42, len: 295, hue: '#B496DA' },
    { x: 164, y0: 46, len: 265, hue: '#CBA5DE' },
    { x: 190, y0: 54, len: 215, hue: '#E2B8DA' },
    { x: 216, y0: 68, len: 155, hue: '#A48AD0' },
  ];
  for (const r of racemes) {
    const steps = 26;
    for (let s = 0; s < steps; s++) {
      const f = s / (steps - 1);
      const sway = Math.sin(f * 3.6 + r.x * 0.05) * 6;
      const y = r.y0 + f * r.len;
      const spread = Math.sin(Math.pow(Math.max(0, 1 - f), 0.72) * Math.PI * 0.5) * 14 + (1 - f) * 4;
      const count = f < 0.65 ? 4 : f < 0.85 ? 2 : 1;
      for (let k = 0; k < count; k++) {
        const ox = sway + Math.sin(s * 2.5 + k * 2.2 + r.x) * spread;
        const rad = (1 - f * 0.56) * (8.5 - k * 0.9);
        ctx.fillStyle = s % 5 === 0 ? '#F4E6F6' : s % 7 === 0 ? '#8C74BC' : r.hue;
        ctx.globalAlpha = (1 - f * 0.18) * (0.85 + 0.15 * rand(s * 13 + k));
        ctx.beginPath();
        ctx.ellipse(r.x + ox, y + k * 1.5, rad * 0.85, rad * 1.15, (k - 1) * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** 7F · 普鲁斯特 · 花园 (Giverny Monet lily pond + sage arched footbridge + CC0 weeping willows, shrubs & flowers + 2.5D Monet parallax horizon) */
// ============================================================================
// 7F Private Botanical Helpers (Painterly Impressionist Willow Canopies & Shrubs)
// ============================================================================

/** Painterly 512×512 weeping-willow branchlet & lance-leaf alpha curtain texture (zero Play-Doh blobs!) */
function createWillowFrondTexture(): THREE.CanvasTexture {
  const S = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, S, S);

  const rand = (seed: number) => {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // Draw 18 graceful hanging willow shoots with alternating sunlit & cool-olive tapered lance leaves
  const strands = 18;
  for (let i = 0; i < strands; i++) {
    const x0 = 28 + (i / (strands - 1)) * (S - 56) + (rand(i * 11.3) - 0.5) * 18;
    const len = 290 + rand(i * 17.7) * 205;
    const sway = (rand(i * 23.1) - 0.5) * 44;

    ctx.strokeStyle = 'rgba(72, 92, 58, 0.72)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x0, 0);
    ctx.quadraticCurveTo(x0 + sway * 0.45, len * 0.48, x0 + sway, len);
    ctx.stroke();

    const leafCount = 24 + Math.floor(rand(i * 31.7) * 12);
    for (let j = 0; j < leafCount; j++) {
      const t = 0.04 + (j / leafCount) * 0.94;
      const it = 1 - t;
      const px = it * it * x0 + 2 * it * t * (x0 + sway * 0.45) + t * t * (x0 + sway);
      const py = 2 * it * t * (len * 0.48) + t * t * len;
      const side = j % 2 === 0 ? -1 : 1;
      const ang = side * (0.38 + rand(i * 7 + j * 13) * 0.52) + Math.PI * 0.5;
      const lw = 6.5 + rand(i * 19 + j * 5) * 5.0;
      const ll = 28 + rand(i * 29 + j * 7) * 22 * (1 - t * 0.35);

      const tone = rand(i * 41 + j * 17);
      if (tone > 0.72) ctx.fillStyle = 'rgba(162, 192, 128, 0.94)'; // Sunlit chartreuse tip
      else if (tone > 0.38) ctx.fillStyle = 'rgba(116, 150, 102, 0.96)'; // Mid Monet sage
      else ctx.fillStyle = 'rgba(78, 112, 82, 0.96)'; // Cool blue-green shadow

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.ellipse(ll * 0.45, 0, ll * 0.55, lw * 0.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

/** Legacy shrub card helper superseded by Poly Haven ph_shrub_03/04 GLBs */
void (0);

// Legacy willow trunk helper superseded by RealisticFoliage.buildRealisticWillowTrunkGeo
void (0);
/** Procedural veined Monet water-lily pad canvas texture */
function createLilyPadTex(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const cx = S / 2;
  const cy = S / 2;
  const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, S * 0.48);
  grad.addColorStop(0.0, '#729A64');
  grad.addColorStop(0.55, '#527B4C');
  grad.addColorStop(0.88, '#3B603A');
  grad.addColorStop(1.0, '#6A8B5C');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, S, S);
  // Delicate radial veins from pad center
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    ctx.strokeStyle = i % 2 === 0 ? 'rgba(176, 206, 146, 0.42)' : 'rgba(42, 68, 42, 0.28)';
    ctx.lineWidth = i % 3 === 0 ? 2.6 : 1.6;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * S * 0.48, cy + Math.sin(a) * S * 0.48);
    ctx.stroke();
  }
  ctx.fillStyle = '#334F2E';
  ctx.beginPath();
  ctx.arc(cx, cy, 7, 0, Math.PI * 2);
  ctx.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Sunlit dappled Giverny meadow grass & wildflower texture preventing flat green turf */
function createGivernyMeadowTex(): THREE.CanvasTexture {
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#7E9864';
  ctx.fillRect(0, 0, S, S);
  const rand = (s: number) => {
    const v = Math.sin(s * 113.7 + 271.9) * 43758.5453;
    return v - Math.floor(v);
  };
  // Warm golden sunlit patches & cool olive shadow mottling
  for (let i = 0; i < 240; i++) {
    const x = rand(i * 3.3) * S;
    const y = rand(i * 7.1) * S;
    const r = 14 + rand(i * 11.9) * 42;
    ctx.fillStyle =
      i % 4 === 0 ? 'rgba(202, 206, 128, 0.34)' : i % 4 === 1 ? 'rgba(78, 108, 66, 0.28)' : i % 4 === 2 ? 'rgba(154, 178, 108, 0.26)' : 'rgba(218, 212, 152, 0.24)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Delicate Impressionist wildflower flecks (lavender, blush pink, buttercup cream)
  const flCols = ['#D4C2E4', '#F2D0D8', '#F6E8B0', '#E8E0F0'];
  for (let i = 0; i < 210; i++) {
    const x = rand(i * 17.3 + 5) * S;
    const y = rand(i * 23.1 + 9) * S;
    ctx.fillStyle = flCols[i % flCols.length];
    ctx.beginPath();
    ctx.arc(x, y, 1.8 + rand(i * 5.7) * 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(5, 5);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export const Floor07ProustGarden: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const pondMeshRef = useRef<THREE.Mesh>(null);
  const pondMat = useMemo(
    () =>
      createRealisticWaterMaterial({
        normalMapA: pbr.waterNormalA,
        normalMapB: pbr.waterNormalB,
        normalScale: 0.24,
        normalTiling: 0.20,
        flowDir: [0.35, 0.22],
        flowSpeed: 0.14,
        shallowColor: '#2B5B4E',
        deepColor: '#0D2426',
        absorptionColor: '#163B34',
        shoreMode: 'outward',
        shoreRadius: 14.5,
        depthStart: 0.0,
        depthEnd: 5.5,
        waveHeight: 0.0,
        foamAmount: 0.0,
        skyHorizon: '#E8D8BE',
        skyZenith: '#8FB0C8',
        foliageBounce: '#5F874E',
        foliageStrength: 0.62,
        reflectTint: '#F2EDE0',
        envIntensity: 0.96,
        fresnelPower: 2.6,
        fresnelBias: 0.11,
        sunDir: [-0.52, 0.38, 0.76],
        sunColor: '#FFE8BA',
        sparkleIntensity: 0.24,
        sparkleSharpness: 46.0,
        fogColor: '#EFE4D2',
        fogStart: 30,
        fogEnd: 65,
      }),
    [pbr.waterNormalA, pbr.waterNormalB]
  );
  const givernyBankOpts = useMemo<SculptedTerrainOptions>(
    () => ({
      shape: 'ring',
      innerRadius: 13.0,
      outerRadius: 34.0,
      segments: 28,
      radialSegments: 80,
      baseY: -0.22,
      amplitude: 0.92,
      ridgeAmount: 0.22,
      freq: 0.12,
      octaves: 4,
      seed: 7.7,
      shoreSlope: {
        shoreRadius: 14.4,
        innerY: -0.46,
        outerY: 0.36,
        width: 2.2,
        shoreTintColor: '#7A7254',
      },
      slopeColorLow: '#95B06B',
      slopeColorHigh: '#C6D48A',
      hollowColor: '#667E4A',
      steepColor: '#766A4F',
      uvScale: 0.16,
    }),
    []
  );
  const givernyBankGeo = useMemo(() => buildSculptedTerrainGeometry(givernyBankOpts), [givernyBankOpts]);
  useLocalReflectionProbe({
    floorIdx: 6,
    localPosition: [0, 1.8, 0],
    hideDuringCaptureRef: pondMeshRef,
    targetMaterial: pondMat,
  });
  const meadowTex = useMemo(() => createGivernyMeadowTex(), []);
  const lilyPadTex = useMemo(() => createLilyPadTex(), []);
  const cloudDomeMat7f = useMemo(() => createVolumetricCloudDomeMaterial('7f_morning'), []);
  const farMistMat = useMemo(() => buildFeatheredMistBandMaterial('#F6E2C4', 0.48), []);
  const petalTex = useMemo(() => createPetalAlphaTexture(), []);
  const wisteriaTex = useMemo(() => createWisteriaCurtainTexture(), []);
  const willowFrondTex = useMemo(() => createWillowFrondTexture(), []);

  const lilyPadsRef = useRef<THREE.InstancedMesh>(null);
  const lilyBloomsRef = useRef<THREE.InstancedMesh>(null);
  const petalsRef = useRef<THREE.InstancedMesh>(null);
  const pondStonesRef = useRef<THREE.InstancedMesh>(null);
  const marshReedsRef = useRef<THREE.InstancedMesh>(null);

  const lilyCount = 64;
  const bloomCount = 24;
  const petalCount = 48;
  const pondStoneCount = 76;

  const willowBundle = useMemo(() => {
    // Square UV [0..1] plane for high-res feathered veined lily pad atlas with alphaToCoverage
    const lpGeo = new THREE.PlaneGeometry(0.94, 0.94);
    lpGeo.rotateX(-Math.PI * 0.5);

    // Real Sketchfab CC-BY weeping willows (evolveduk full perimeter + vervoortward leaning lakeside heroes)
    const willowPerimeter: CC0InstanceTransform[] = [
      { a: 1.94, r: 17.8, h: 7.4, xz: 1.04 },
      { a: 2.16, r: 18.6, h: 7.0, xz: 0.96 },
      { a: 2.66, r: 19.6, h: 7.8, xz: 1.08 },
      { a: 3.12, r: 18.2, h: 7.2, xz: 1.02 },
      { a: 3.68, r: 18.8, h: 6.8, xz: 0.98 },
      { a: 4.24, r: 18.4, h: 7.5, xz: 1.06 },
      { a: 4.82, r: 19.0, h: 7.2, xz: 1.0 },
      { a: 5.42, r: 18.6, h: 6.9, xz: 0.94 },
      { a: 5.96, r: 18.8, h: 7.4, xz: 1.05 },
      { a: 0.55, r: 22.0, h: 8.2, xz: 1.1 },
      { a: 1.32, r: 22.2, h: 7.9, xz: 1.04 },
    ].map((w, i) => {
      const x = Math.cos(w.a) * w.r;
      const z = Math.sin(w.a) * w.r;
      const y = sampleSculptedTerrainHeight(givernyBankOpts, x, z) - 0.16;
      return {
        position: [x, y, z],
        height: w.h,
        scaleXZ: w.xz,
        rotationY: -w.a + i * 1.15,
      };
    });

    // Leaning lakeside hero willows using verified evolveduk GLB (tilted softly over the lily pond!)
    const willowLeaning: CC0InstanceTransform[] = [
      { a: 1.66, r: 16.0, h: 6.6, rotOff: 0.6, tiltX: 0.08, tiltZ: -0.14 },
      { a: 2.94, r: 16.2, h: 7.0, rotOff: -0.4, tiltX: -0.06, tiltZ: 0.12 },
      { a: 3.92, r: 16.4, h: 6.4, rotOff: 0.2, tiltX: 0.08, tiltZ: 0.10 },
      { a: 4.62, r: 16.6, h: 6.8, rotOff: -0.3, tiltX: -0.08, tiltZ: -0.10 },
      { a: 5.72, r: 16.4, h: 6.3, rotOff: 0.5, tiltX: 0.06, tiltZ: 0.14 },
    ].map((w) => {
      const x = Math.cos(w.a) * w.r;
      const z = Math.sin(w.a) * w.r;
      const y = sampleSculptedTerrainHeight(givernyBankOpts, x, z) - 0.16;
      return {
        position: [x, y, z],
        height: w.h,
        scaleXZ: 1.06,
        rotationY: -w.a + Math.PI * 0.5 + w.rotOff,
        tiltX: w.tiltX,
        tiltZ: w.tiltZ,
      };
    });

    // Lightweight Poly Haven CC0 3D garden shrubs replacing flat green billboard cards
    const shrub03Transforms: CC0InstanceTransform[] = Array.from({ length: 14 }, (_, i) => {
      const a = 1.48 + (i / 13) * 4.5;
      const r = 14.5 + (i % 3) * 0.42;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = sampleSculptedTerrainHeight(givernyBankOpts, x, z) - 0.08;
      return { position: [x, y, z], height: 0.92 + (i % 3) * 0.22, scaleXZ: 1.15, rotationY: i * 1.1 };
    });
    const shrub04Transforms: CC0InstanceTransform[] = Array.from({ length: 12 }, (_, i) => {
      const a = 1.62 + (i / 11) * 4.3;
      const r = 14.8 + (i % 2) * 0.55;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = sampleSculptedTerrainHeight(givernyBankOpts, x, z) - 0.08;
      return { position: [x, y, z], height: 1.05 + (i % 3) * 0.25, scaleXZ: 1.18, rotationY: i * 1.7 + 0.4 };
    });

    // Shoreline reeds & cattails blending the Giverny bank into the pond rim
    const reedAngles = Array.from({ length: 28 }, (_, i) => (i / 28) * Math.PI * 2 + 0.08).filter(
      (a) => Math.abs(a - 2.44) > 0.24 // leave sightline under sage footbridge clear
    );
    const marshReedData = generateShorelineReedMatrices({
      angles: reedAngles,
      baseRadius: 13.9,
      baseY: -0.24,
      terrainOpts: givernyBankOpts,
      cardsPerClump: 3,
      scaleRange: [0.95, 1.55],
      seed: 717,
    });

    // Single-rock Poly Haven photogrammetry boulders, ferns & mossy stump along shoreline (compact lakeside scale!)
    const mossyRocks: CC0InstanceTransform[] = [
      { a: 1.72, r: 14.6, h: 0.62 },
      { a: 2.08, r: 14.7, h: 0.72 },
      { a: 2.86, r: 14.5, h: 0.64 },
      { a: 3.18, r: 14.9, h: 0.56 },
      { a: 4.10, r: 14.7, h: 0.68 },
      { a: 5.45, r: 14.8, h: 0.58 },
    ].map((rk, i) => {
      const x = Math.cos(rk.a) * rk.r;
      const z = Math.sin(rk.a) * rk.r;
      const y = sampleSculptedTerrainHeight(givernyBankOpts, x, z) - 0.16;
      return { position: [x, y, z], height: rk.h, scaleXZ: 1.25, rotationY: i * 1.4 };
    });

    const shoreFerns: CC0InstanceTransform[] = Array.from({ length: 14 }, (_, i) => {
      const a = 1.52 + (i / 13) * 4.4;
      const r = 14.9 + (i % 3) * 0.55;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = sampleSculptedTerrainHeight(givernyBankOpts, x, z) - 0.08;
      return { position: [x, y, z], height: 0.68 + (i % 3) * 0.18, scaleXZ: 1.15, rotationY: i * 0.9 };
    });

    const shoreStumps: CC0InstanceTransform[] = [
      { a: 2.02, r: 15.2, h: 0.95 },
      { a: 2.98, r: 15.5, h: 0.88 },
    ].map((st, i) => {
      const x = Math.cos(st.a) * st.r;
      const z = Math.sin(st.a) * st.r;
      const y = sampleSculptedTerrainHeight(givernyBankOpts, x, z) - 0.14;
      return { position: [x, y, z], height: st.h, scaleXZ: 1.12, rotationY: i * 2.1 };
    });

    // 28 Monet pastel lavender/rose flower clusters tucked along the curb
    const flowers: NatureInstanceTransform[] = Array.from({ length: 28 }, (_, i) => {
      const a = (i / 28) * Math.PI * 2 + 0.11;
      const r = 14.12 + (i % 3) * 0.32;
      return {
        position: [Math.cos(a) * r, -0.16, Math.sin(a) * r],
        height: 0.56 + (i % 3) * 0.14,
        scaleXZ: 1.15,
        rotationY: i * 0.85,
      };
    });

    const willowsReturn = {
      pondStoneGeo: buildPondStoneBoulderGeo(),
      lilyPadGeo: lpGeo,
      lotusGeo: buildLotusBlossomGeo(),
      petalGeo: new THREE.PlaneGeometry(0.16, 0.14),
      marshReedGeo: buildCurvedFoliageCardGeo(0.95, 1.05, 0.09, 0.08, 2, 3),
      marshReedData,
      mossyRocks,
      shoreFerns,
      shoreStumps,
      willowPerimeter,
      willowLeaning,
      shrub03Transforms,
      shrub04Transforms,
      marshReedMat: createBotanicalCardMaterial(pbr.botanicalMarshReeds, { alphaTest: 0.24, roughness: 0.88 }),
      pavTransforms: [42, 145, 225, 315].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return {
          position: [Math.cos(a) * 19.5, 0, Math.sin(a) * 19.5],
          rotation: [0, -a + Math.PI * 0.5, 0],
          scale: 1.15,
        };
      }) as PavilionTransform[],
      flowerTransforms: flowers,
    };
    return willowsReturn;
  }, [givernyBankOpts, pbr]);

  const {
    pondStoneGeo,
    lilyPadGeo,
    lotusGeo,
    petalGeo,
    marshReedGeo,
    marshReedData,
    mossyRocks,
    shoreFerns,
    shoreStumps,
    willowPerimeter,
    willowLeaning,
    shrub03Transforms,
    shrub04Transforms,
    marshReedMat,
    pavTransforms,
    flowerTransforms,
  } = willowBundle;

  useDispose([
    pondMat,
    givernyBankGeo,
    cloudDomeMat7f,
    meadowTex,
    lilyPadTex,
    farMistMat,
    pondStoneGeo,
    lilyPadGeo,
    lotusGeo,
    petalGeo,
    wisteriaTex,
    willowFrondTex,
    marshReedGeo,
    marshReedMat,
  ]);

  const petalSeeds = useMemo(
    () =>
      Array.from({ length: petalCount }, (_, i) => ({
        a: 1.7 + (i * 2.39996) % (Math.PI * 1.6),
        r: 9.8 + (i % 6) * 0.9,
        y: 1.2 + (i * 0.29) % 5.6,
        speed: 0.16 + (i % 4) * 0.05,
        phase: i * 0.9,
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (marshReedsRef.current) {
      marshReedData.matrices.forEach((m, i) => {
        marshReedsRef.current!.setMatrixAt(i, m);
        marshReedsRef.current!.setColorAt(i, marshReedData.colors[i]);
      });
      marshReedsRef.current.instanceMatrix.needsUpdate = true;
      if (marshReedsRef.current.instanceColor) marshReedsRef.current.instanceColor.needsUpdate = true;
    }
    // Monet lily pads floating across BOTH outer pond AND visible foreground inner pond zone (r=7.2..13.2)
    if (lilyPadsRef.current) {
      const cols = [new THREE.Color('#476F4E'), new THREE.Color('#5A845C'), new THREE.Color('#3F6248'), new THREE.Color('#668F5E')];
      for (let i = 0; i < lilyCount; i++) {
        const a = (i * 2.39996) % (Math.PI * 2);
        const r = i < 20 ? 7.35 + (i % 6) * 0.52 : 10.1 + (i % 7) * 0.48;
        dummy.position.set(Math.cos(a) * r, -0.14, Math.sin(a) * r);
        dummy.rotation.set(0, a + i * 1.1, 0);
        dummy.scale.setScalar(0.76 + (i % 4) * 0.24);
        dummy.updateMatrix();
        lilyPadsRef.current.setMatrixAt(i, dummy.matrix);
        lilyPadsRef.current.setColorAt(i, cols[i % cols.length]);
      }
      lilyPadsRef.current.instanceMatrix.needsUpdate = true;
      if (lilyPadsRef.current.instanceColor) lilyPadsRef.current.instanceColor.needsUpdate = true;
    }
    // Natural weathered stone pond embankment ring (乱石驳岸) with mossy olive-limestone variation
    if (pondStonesRef.current) {
      const sCols = [
        new THREE.Color('#B8B2A2'),
        new THREE.Color('#9F9B8B'),
        new THREE.Color('#C6BEAC'),
        new THREE.Color('#8E967E'), // mossy damp stone
        new THREE.Color('#A9A192'),
      ];
      for (let i = 0; i < pondStoneCount; i++) {
        const frac = i / pondStoneCount;
        const a = frac * Math.PI * 2 + Math.sin(i * 4.7) * 0.025;
        const r = 13.78 + Math.sin(i * 7.3) * 0.24;
        const wScale = 0.56 + ((i * 19) % 10) * 0.055;
        const hScale = 0.36 + ((i * 13) % 7) * 0.048;
        const dScale = 0.54 + ((i * 11) % 6) * 0.058;
        dummy.position.set(Math.cos(a) * r, -0.14 + ((i * 5) % 3) * 0.045, Math.sin(a) * r);
        dummy.rotation.set(
          Math.sin(i * 3.1) * 0.10,
          -a + Math.PI * 0.5 + Math.cos(i * 2.7) * 0.24,
          Math.cos(i * 5.3) * 0.08
        );
        dummy.scale.set(wScale, hScale, dScale);
        dummy.updateMatrix();
        pondStonesRef.current.setMatrixAt(i, dummy.matrix);
        pondStonesRef.current.setColorAt(i, sCols[i % sCols.length]);
      }
      pondStonesRef.current.instanceMatrix.needsUpdate = true;
      if (pondStonesRef.current.instanceColor) pondStonesRef.current.instanceColor.needsUpdate = true;
    }
    if (lilyBloomsRef.current) {
      const bCols = [
        new THREE.Color('#F8C8D6'),
        new THREE.Color('#F0A6BC'),
        new THREE.Color('#FFF2DE'),
        new THREE.Color('#FCE6EE'),
      ];
      for (let i = 0; i < bloomCount; i++) {
        const a = (i * 2.39996 * 1.7) % (Math.PI * 2);
        const r = i < 10 ? 7.5 + (i % 5) * 0.58 : 10.25 + (i % 5) * 0.58;
        dummy.position.set(Math.cos(a) * r, -0.15, Math.sin(a) * r);
        dummy.rotation.set(0, i * 0.8, 0);
        dummy.scale.setScalar(0.92 + (i % 3) * 0.22);
        dummy.updateMatrix();
        lilyBloomsRef.current.setMatrixAt(i, dummy.matrix);
        lilyBloomsRef.current.setColorAt(i, bCols[i % bCols.length]);
      }
      lilyBloomsRef.current.instanceMatrix.needsUpdate = true;
      if (lilyBloomsRef.current.instanceColor) lilyBloomsRef.current.instanceColor.needsUpdate = true;
    }
  }, [dummy, marshReedData]);

  useFrame((state, delta) => {
    if (!isFloorNear(6, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    pondMat.uniforms.uTime.value = t;
    cloudDomeMat7f.uniforms.uTime.value = t;

    if (petalsRef.current) {
      for (let i = 0; i < petalCount; i++) {
        const p = petalSeeds[i];
        p.y -= p.speed * dt;
        if (p.y < 0.1) p.y = 6.2;
        const a = p.a + Math.sin(t * 0.45 + p.phase) * 0.08;
        dummy.position.set(Math.cos(a) * p.r, p.y, Math.sin(a) * p.r);
        dummy.rotation.set(t * 0.65 + p.phase, a, Math.sin(t * 0.9 + p.phase));
        dummy.scale.setScalar(0.88 + (i % 3) * 0.16);
        dummy.updateMatrix();
        petalsRef.current.setMatrixAt(i, dummy.matrix);
      }
      petalsRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const bridgeA = 2.44;

  return (
    <CulledFloor floorIdx={6}>
      {/* Golden-peach morning volumetric cloud dome matching 7f_hero_target.png */}
      <mesh renderOrder={-5}>
        <sphereGeometry args={[68, 32, 20]} />
        <primitive object={cloudDomeMat7f} attach="material" />
      </mesh>
      {/* Soft golden-peach Giverny morning horizon mist (removes muddy dark pond mirror band!) */}
      <ParallaxHorizonBand
        textureUrl="/textures/backdrops/backdrop_7f_giverny.webp"
        floorIdx={6}
        radius={38}
        height={18}
        yOffset={5.8}
        opacity={0.18}
        repeatX={2}
        parallaxY={0.85}
        parallaxRot={0.035}
      />
      <mesh position={[0, 7.6, 0]}>
        <cylinderGeometry args={[32, 32, 10.5, 32, 1, true]} />
        <primitive object={farMistMat} attach="material" />
      </mesh>
      {/* Sculpted undulating Giverny bank with Poly Haven/ambientCG moss PBR + damp shoreline vertex colors */}
      <mesh geometry={givernyBankGeo} receiveShadow>
        <meshStandardMaterial
          map={pbr.terrainMossAlbedo}
          normalMap={pbr.terrainMossNormal}
          normalScale={new THREE.Vector2(0.68, 0.68)}
          vertexColors
          color="#DDE8B2"
          roughness={0.96}
          metalness={0.0}
          envMapIntensity={0.14}
        />
      </mesh>
      {/* Continuous full-disc Monet water-lily pond with Beer-Lambert absorption + dual-normal ripples + local reflection probe */}
      <mesh ref={pondMeshRef} position={[0, -0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[14.5, 80]} />
        <primitive object={pondMat} attach="material" />
      </mesh>
      {/* Natural weathered fieldstone pond embankment ring (乱石驳岸) with CC0 concrete_wall_009 relief */}
      <instancedMesh ref={pondStonesRef} args={[pondStoneGeo, undefined, pondStoneCount]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.concreteWallNormal}
          roughnessMap={pbr.concreteWallRoughness}
          normalScale={STONE_NORMAL_SCALE}
          color="#FFFFFF"
          roughness={0.94}
        />
      </instancedMesh>
      {/* Submerged dark damp-stone shelf closing any micro gap under boulders */}
      <mesh position={[0, -0.32, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[13.35, 14.45, 56]} />
        <meshStandardMaterial color="#3B473C" roughness={0.96} />
      </mesh>

      {/* Instanced floating veined lily pads (feathered botanical atlas + alphaToCoverage) & multi-petal lotus blossoms */}
      <instancedMesh ref={lilyPadsRef} args={[lilyPadGeo, undefined, lilyCount]} frustumCulled={false}>
        <meshStandardMaterial map={pbr.botanicalLilyPad} alphaTest={0.28} alphaToCoverage color="#EBF4E2" roughness={0.72} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={lilyBloomsRef} args={[lotusGeo, undefined, bloomCount]} frustumCulled={false}>
        <meshStandardMaterial color="#FFFFFF" roughness={0.56} />
      </instancedMesh>

      {/* Iconic weathered sage-green arched Giverny Japanese wooden footbridge lifted clearly above credenza */}
      <group position={[Math.cos(bridgeA) * 13.4, 1.18, Math.sin(bridgeA) * 13.4]} rotation={[0, -bridgeA + Math.PI * 0.5, 0]}>
        <mesh>
          <torusGeometry args={[4.0, 0.22, 8, 28, Math.PI]} />
          <meshStandardMaterial color="#4C6B58" roughness={0.82} />
        </mesh>
        {[-0.68, 0.68].map((rz, ri) => (
          <group key={ri} position={[0, 0, rz]}>
            <mesh position={[0, 0.78, 0]}>
              <torusGeometry args={[4.0, 0.06, 6, 28, Math.PI]} />
              <meshStandardMaterial color="#597B67" roughness={0.78} />
            </mesh>
            {[0.3, 0.7, 1.1, 1.57, 2.04, 2.44, 2.84].map((ba, bi) => (
              <mesh key={bi} position={[Math.cos(ba) * 4.0, Math.sin(ba) * 4.0 + 0.39, 0]}>
                <cylinderGeometry args={[0.036, 0.042, 0.78, 6]} />
                <meshStandardMaterial color="#4B6A57" roughness={0.82} />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Flanking wrought-iron rose & cascading wisteria pergolas (including a = 1.60 grounding 7f_closeup overhang!) */}
      {[1.60, 1.92, 2.26, 2.9, 3.28].map((a, idx) => (
        <group key={`pergola-${idx}`} position={[Math.cos(a) * 14.3, 0.2, Math.sin(a) * 14.3]} rotation={[0, -a + Math.PI * 0.5, 0]}>
          <mesh position={[0, 3.6, 0]}>
            <torusGeometry args={[2.1, 0.045, 8, 28, Math.PI]} />
            <meshStandardMaterial color="#486250" roughness={0.62} metalness={0.48} />
          </mesh>
          {[-2.1, 2.1].map((px) => (
            <group key={`post-${px}`} position={[px, 0, 0]}>
              {/* Moulded stone plinth base grounding pergola post */}
              <mesh position={[0, -0.04, 0]}>
                <boxGeometry args={[0.34, 0.36, 0.34]} />
                <meshStandardMaterial color="#D8CEBC" roughness={0.92} />
              </mesh>
              <mesh position={[0, 0.17, 0]}>
                <boxGeometry args={[0.26, 0.10, 0.26]} />
                <meshStandardMaterial color="#E2D9C8" roughness={0.90} />
              </mesh>
              {/* Wrought-iron post with decorative collar rings & arch springing bracket */}
              <mesh position={[0, 1.88, 0]}>
                <cylinderGeometry args={[0.068, 0.078, 3.44, 10]} />
                <meshStandardMaterial color="#304438" roughness={0.56} metalness={0.58} />
              </mesh>
              <mesh position={[0, 3.35, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
                <torusGeometry args={[0.095, 0.018, 6, 14]} />
                <meshStandardMaterial color="#25362C" roughness={0.48} metalness={0.68} />
              </mesh>
              <mesh position={[px < 0 ? 0.22 : -0.22, 3.32, 0]} rotation={[0, 0, px < 0 ? -0.78 : 0.78]}>
                <boxGeometry args={[0.04, 0.56, 0.04]} />
                <meshStandardMaterial color="#2B3E33" roughness={0.52} metalness={0.62} />
              </mesh>
            </group>
          ))}
          {/* Vertically-hanging feathered wisteria raceme atlas (1:2 ratio, alphaToCoverage, ZERO stepped boxes!) */}
          {[0.38, 0.90, 1.57, 2.24, 2.76].map((ga, gi) => (
            <group
              key={gi}
              position={[Math.cos(ga) * 2.02, 3.6 + Math.sin(ga) * 2.02 - 1.18, 0]}
            >
              <mesh position={[0, 0, 0.14]}>
                <planeGeometry args={[1.48, 2.96]} />
                <meshStandardMaterial
                  map={pbr.botanicalWisteria}
                  alphaTest={0.26}
                  alphaToCoverage
                  roughness={0.84}
                  side={THREE.DoubleSide}
                />
              </mesh>
              <mesh position={[0.08, -0.10, -0.16]} rotation={[0, 0.36, 0]}>
                <planeGeometry args={[1.32, 2.64]} />
                <meshStandardMaterial
                  map={pbr.botanicalWisteria}
                  color="#E8D8F4"
                  alphaTest={0.26}
                  alphaToCoverage
                  roughness={0.88}
                  side={THREE.DoubleSide}
                />
              </mesh>
            </group>
          ))}
        </group>
      ))}

      <InstancedFormaPavilions transforms={pavTransforms} tintHex="#F2E4CC" hideStele />
      {/* Real Sketchfab CC-BY weeping willows (evolveduk — verified crisp 1K alpha leaves, perimeter + gently tilted lakeside heroes!) */}
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.sf_willow_evolveduk}
        transforms={[...willowPerimeter, ...willowLeaning]}
        normalizeHeight={1}
        materialOptions={{
          tintColor: '#EDF4DC',
          alphaToCoverage: true,
          doubleSideFoliage: true,
          roughnessMin: 0.86,
          envMapIntensity: 0.42,
        }}
        castShadow={false}
        receiveShadow
      />
      {/* Shoreline marsh reeds & cattails blending mossy bank into Monet pond */}
      <instancedMesh ref={marshReedsRef} args={[marshReedGeo, marshReedMat, marshReedData.matrices.length]} frustumCulled={false} />
      {/* Lightweight Poly Haven CC0 3D garden shrubs replacing flat billboard cards */}
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.ph_shrub_03}
        transforms={shrub03Transforms}
        normalizeHeight={1}
        materialOptions={{ alphaToCoverage: true, doubleSideFoliage: true, roughnessMin: 0.88, envMapIntensity: 0.40 }}
        castShadow={false}
        receiveShadow
      />
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.ph_shrub_04}
        transforms={shrub04Transforms}
        normalizeHeight={1}
        materialOptions={{ alphaToCoverage: true, doubleSideFoliage: true, roughnessMin: 0.88, envMapIntensity: 0.40 }}
        castShadow={false}
        receiveShadow
      />
      {/* Single-rock Poly Haven photogrammetry mossy lakeside boulders, ferns & weathered tree stump */}
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.ph_coastal_rock_01}
        transforms={mossyRocks}
        materialOptions={{ tintColor: '#8A8E74', roughnessMin: 0.90, envMapIntensity: 0.56 }}
        castShadow={false}
        receiveShadow
      />
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.ph_fern_02}
        transforms={shoreFerns}
        materialOptions={{ roughnessMin: 0.88, envMapIntensity: 0.48 }}
        castShadow={false}
        receiveShadow
      />
      <InstancedCC0GLB
        url={CC0_MODEL_PATHS.ph_tree_stump_01}
        transforms={shoreStumps}
        materialOptions={{ roughnessMin: 0.92, envMapIntensity: 0.48 }}
        castShadow={false}
        receiveShadow
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.flowers}
        transforms={flowerTransforms}
        materialOverride={{ roughness: 0.88 }}
      />
      <instancedMesh ref={petalsRef} args={[petalGeo, undefined, petalCount]} frustumCulled={false}>
        <meshBasicMaterial map={petalTex} color="#FBE2EA" transparent opacity={0.84} side={THREE.DoubleSide} depthWrite={false} />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 8F · 雨果 · 暴风海岬 (Masonry Eddystone lighthouse + Forma lantern cupola, soft Fresnel beam, stormy wave swell, surf foam lace, rain streaks, keeper's cottage & moon halo) */
export const Floor08HugoStorm: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const lanternRaw = useEnhancedGLTF(FORMA_MODEL_PATHS.lighthouseLantern8f);
  const lanternScale = 0.78;
  const lanternBaseY = 9.62;
  const { lanternModel, beaconLocalY } = useMemo(() => {
    const clone = lanternRaw.clone(true);
    clone.updateMatrixWorld(true);
    const box = new THREE.Box3();
    let found = false;
    clone.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.castShadow = false;
      obj.receiveShadow = true;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      const isBeacon = mats.some((m) => {
        const mn = (m?.name || '').toLowerCase();
        return mn.includes('beacon_glow') || mn.includes('lantern_glass');
      });
      if (isBeacon) {
        box.expandByObject(obj);
        found = true;
      }
    });
    const center = new THREE.Vector3();
    const localY = found ? box.getCenter(center).y : 2.5;
    return { lanternModel: clone, beaconLocalY: lanternBaseY + localY * lanternScale };
  }, [lanternRaw]);

  useEffect(() => {
    preloadFloorFormaModels(8);
  }, []);

  const lhMasonryTex = useMemo(() => createLighthouseMasonryTex(), []);
  const cottageStoneTex = useMemo(() => createCoastalStoneWallTex(), []);
  const stormCloudTex = useMemo(() => createStormCloudBackdropTex(), []);
  const cloudDomeMat8f = useMemo(() => createVolumetricCloudDomeMaterial('8f_storm'), []);
  const foamTex = useMemo(() => createSeaFoamRingTexture(), []);
  const glareTex = useMemo(() => createGlareNodeTexture(), []);
  const smokeTex = useMemo(() => createChimneySmokePlumeTex(), []);
  const moonHaloTex = useMemo(() => createSoftGlowTexture('#F0F6FF', '#7DA4D6'), []);
  const moonBeamMat = useMemo(() => createVolumetricBeamMaterial('#B8D0F0', 0.085, 2.6), []);
  const lightSweepMat = useMemo(() => createSoftLighthouseBeamMaterial('#FFE4A0', 0.34), []);
  const lightSweepWideMat = useMemo(() => createSoftLighthouseBeamMaterial('#FFD688', 0.14), []);
  const stormSeaRef = useRef<THREE.Mesh>(null);
  const oceanMat = useMemo(
    () =>
      createFresnelWaterMaterial({
        deepColor: '#071420',
        shallowColor: '#163549',
        skyHorizon: '#2E4356',
        skyZenith: '#16273A',
        foliageBounce: '#264256',
        foliageStrength: 0.06,
        reflectTint: '#C8DCF0',
        envIntensity: 0.48,
        fresnelPower: 2.8,
        fresnelBias: 0.08,
        rippleScale: 1.15,
        rippleStrength: 0.24,
        rippleSpeed: 0.28,
        waveHeight: 0.52,
        waveFreq: 0.28,
        waveSpeed: 1.18,
        waveChop: 0.24,
        sunDir: [-0.48, 0.56, 0.66],
        sunColor: '#DCEEFF',
        sparkleIntensity: 0.38,
        sparkleSharpness: 38.0,
        foamColor: '#DCEAF6',
        foamAmount: 0.76,
        edgeDarkenStart: 42,
        edgeDarkenEnd: 24,
        fogColor: '#142230',
        fogStart: 38,
        fogEnd: 78,
        beaconPos: [Math.cos(2.64) * 21.5, 11.2, Math.sin(2.64) * 21.5],
        beaconColor: '#FFE09E',
        beaconIntensity: 0.42,
      }),
    []
  );
  useLocalReflectionProbe({
    floorIdx: 7,
    localPosition: [0, 3.2, 0],
    hideDuringCaptureRef: stormSeaRef,
    targetMaterial: oceanMat,
  });

  const sweepRef = useRef<THREE.Group>(null);
  const rainRef = useRef<THREE.InstancedMesh>(null);
  const glareRef = useRef<THREE.Mesh>(null);
  const moonHaloRef = useRef<THREE.Mesh>(null);
  const surfRingRef = useRef<THREE.Mesh>(null);
  const cloudsRef = useRef<THREE.Mesh>(null);
  const rainCount = 48;

  const { towerGeo, stripeGeo, rainGeo, oceanGeo, gableRoofGeo } = useMemo(() => {
    // Graceful curved hyperbolic masonry profile (Cordouan / Eddystone lighthouse) — smooth 48 segs, zero facets!
    const tPts: THREE.Vector2[] = [];
    const sPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 18; i++) {
      const v = i / 18;
      const r = 2.45 * Math.pow(1 - v * 0.42, 1.35) + 0.15;
      const y = v * 7.6;
      tPts.push(new THREE.Vector2(r, y));
      if (v >= 0.04 && v <= 0.36) {
        sPts.push(new THREE.Vector2(r + 0.042, y));
      }
    }
    const twGeo = new THREE.LatheGeometry(tPts, 48);
    twGeo.computeVertexNormals();
    const stGeo = new THREE.LatheGeometry(sPts, 48);
    stGeo.computeVertexNormals();
    // Crisp pitched gable prism roof for keeper's cottage (NO pyramid cone!)
    const rShape = new THREE.Shape();
    rShape.moveTo(-1.45, 0);
    rShape.lineTo(0, 1.15);
    rShape.lineTo(1.45, 0);
    rShape.lineTo(1.22, -0.14);
    rShape.lineTo(0, 0.88);
    rShape.lineTo(-1.22, -0.14);
    rShape.closePath();
    const gRoof = new THREE.ExtrudeGeometry(rShape, {
      depth: 2.32,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.02,
      bevelSegments: 1,
    });
    gRoof.translate(0, 0, -1.16);
    gRoof.rotateY(Math.PI * 0.5);

    return {
      towerGeo: twGeo,
      stripeGeo: stGeo,
      rainGeo: new THREE.CylinderGeometry(0.006, 0.006, 0.88, 3),
      // Crisp 56x56 storm swell grid for sharp turbulent whitecaps at 60 FPS
      oceanGeo: new THREE.PlaneGeometry(148, 148, 56, 56),
      gableRoofGeo: gRoof,
    };
  }, []);

  useDispose([moonBeamMat, lightSweepMat, lightSweepWideMat, oceanMat, cloudDomeMat8f, lhMasonryTex, cottageStoneTex, stormCloudTex, smokeTex, towerGeo, stripeGeo, rainGeo, oceanGeo, gableRoofGeo]);

  const rainSeeds = useMemo(
    () =>
      Array.from({ length: rainCount }, (_, i) => ({
        x: ((i * 37.3) % 44) - 22,
        y: (i * 0.73) % 16,
        z: ((i * 53.7) % 44) - 22,
        speed: 14 + (i % 6) * 2.1,
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    if (!isFloorNear(7, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    oceanMat.uniforms.uTime.value = t;
    cloudDomeMat8f.uniforms.uTime.value = t;
    if (cloudsRef.current) {
      cloudsRef.current.rotation.y = t * 0.012;
    }

    if (sweepRef.current) {
      sweepRef.current.rotation.y += dt * 0.36;
    }
    if (glareRef.current) {
      glareRef.current.lookAt(state.camera.position);
    }
    if (moonHaloRef.current) {
      moonHaloRef.current.lookAt(state.camera.position);
    }
    if (surfRingRef.current) {
      const pulse = 1.0 + Math.sin(t * 1.55) * 0.06;
      surfRingRef.current.scale.set(pulse, pulse, 1);
      surfRingRef.current.rotation.z = t * 0.06;
    }
    if (rainRef.current) {
      for (let i = 0; i < rainCount; i++) {
        const r = rainSeeds[i];
        r.y -= r.speed * dt;
        if (r.y < -1.5) r.y = 14.5;
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(0.14, 0, -0.22);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rainRef.current.setMatrixAt(i, dummy.matrix);
      }
      rainRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  // Distant sculpted basalt sea stacks kept well clear of BOTH the 2.64 rad Fresnel beam sweep and 3.55 rad stair stringer
  const { stacks, stackRocks1, stackRocks4 } = useMemo(() => {
    const list = [0.45, 1.38, 1.98, 4.18, 4.86, 5.58].map((a, i) => ({
      x: Math.cos(a) * (24.0 + (i % 3) * 4.2),
      z: Math.sin(a) * (24.0 + (i % 3) * 4.2),
      r: 1.95 + (i % 3) * 0.65,
      h: 6.2 + (i % 3) * 1.4,
      rot: i * 0.65,
    }));
    const r1: NatureInstanceTransform[] = [];
    const r4: NatureInstanceTransform[] = [];
    list.forEach((s, i) => {
      const tf: NatureInstanceTransform = {
        position: [s.x, -2.05, s.z],
        height: s.h,
        scaleXZ: 0.72 + (i % 2) * 0.16,
        rotationY: s.rot,
      };
      if (i % 2 === 0) r1.push(tf);
      else r4.push(tf);
    });
    return { stacks: list, stackRocks1: r1, stackRocks4: r4 };
  }, []);

  const lhA = 2.64;
  const lhX = Math.cos(lhA) * 21.5;
  const lhZ = Math.sin(lhA) * 21.5;

  return (
    <CulledFloor floorIdx={7}>
      {/* Animated stormy ocean swell with LocalReflections probe + choppy Fresnel whitecaps */}
      <mesh ref={stormSeaRef} geometry={oceanGeo} position={[0, -1.65, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <primitive object={oceanMat} attach="material" />
      </mesh>
      {/* Dramatic brooding volumetric storm clouds sky dome */}
      <mesh renderOrder={-5}>
        <sphereGeometry args={[68, 32, 20]} />
        <primitive object={cloudDomeMat8f} attach="material" />
      </mesh>
      {/* Mid-distance layered storm cloud horizon veil */}
      <mesh ref={cloudsRef} position={[0, 10.5, 0]}>
        <cylinderGeometry args={[42, 42, 28, 36, 1, true]} />
        <meshBasicMaterial map={stormCloudTex} transparent opacity={0.56} side={THREE.BackSide} depthWrite={false} fog={false} />
      </mesh>
      <mesh position={[0, 6.2, 0]}>
        <cylinderGeometry args={[32, 32, 13, 32, 1, true]} />
        <meshBasicMaterial map={stormCloudTex} color="#8BA0B4" transparent opacity={0.28} side={THREE.BackSide} depthWrite={false} fog={false} />
      </mesh>

      {/* Hero Masonry Normandy Coastal Lighthouse framed dead-center at 2.64 rad */}
      <group position={[lhX, -1.25, lhZ]}>
        {/* Stratified rocky headland crag + pulsing dual-layer breaking surf foam lace */}
        <mesh position={[0, 1.25, 0]}>
          <cylinderGeometry args={[3.5, 5.1, 3.4, 12]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.basaltNormal} normalScale={STONE_NORMAL_SCALE} color="#343D48" roughness={0.94} />
        </mesh>
        <mesh position={[0, -0.22, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[14.5, 14.5]} />
          <meshBasicMaterial map={foamTex} color="#DCEAF8" transparent opacity={0.56} depthWrite={false} />
        </mesh>
        <mesh ref={surfRingRef} position={[0, -0.1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[11.2, 11.2]} />
          <meshBasicMaterial map={foamTex} color="#F2F8FF" transparent opacity={0.62} depthWrite={false} />
        </mesh>

        {/* Weathered granite masonry shaft + aged crimson storm base with CC0 concrete_wall_009 relief */}
        <mesh geometry={towerGeo} position={[0, 2.2, 0]}>
          <meshStandardMaterial
            map={lhMasonryTex}
            normalMap={pbr.concreteWallNormal}
            roughnessMap={pbr.concreteWallRoughness}
            normalScale={STONE_NORMAL_SCALE}
            color="#D8D0C0"
            roughness={0.94}
          />
        </mesh>
        <mesh geometry={stripeGeo} position={[0, 2.2, 0]}>
          <meshStandardMaterial
            map={lhMasonryTex}
            normalMap={pbr.concreteWallNormal}
            roughnessMap={pbr.concreteWallRoughness}
            normalScale={STONE_NORMAL_SCALE}
            color="#882828"
            roughness={0.86}
          />
        </mesh>

        {/* Watertight Forma corbeled stone gallery, wrought-iron railing, faceted lantern room & ribbed cupola */}
        <primitive object={lanternModel} position={[0, lanternBaseY, 0]} scale={lanternScale} />

        {/* Soft bright core flare & smooth volumetric rotating Fresnel light sweep aligned to exact GLB beacon center */}
        <mesh ref={glareRef} position={[0, beaconLocalY, 0]}>
          <planeGeometry args={[5.4, 5.4]} />
          <meshBasicMaterial map={glareTex} color="#FFE9B4" transparent opacity={0.68} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        <group ref={sweepRef} position={[0, beaconLocalY, 0]}>
          <mesh position={[10.5, 0, 0]} rotation={[0, 0, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.45, 3.2, 21, 12, 1, true]} />
            <primitive object={lightSweepMat} attach="material" />
          </mesh>
          <mesh position={[10.5, 0, 0]} rotation={[0, 0, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.9, 5.2, 21, 12, 1, true]} />
            <primitive object={lightSweepWideMat} attach="material" />
          </mesh>
          <mesh position={[-10.5, 0, 0]} rotation={[0, 0, -Math.PI * 0.5]}>
            <cylinderGeometry args={[0.45, 3.2, 21, 12, 1, true]} />
            <primitive object={lightSweepMat} attach="material" />
          </mesh>
          <mesh position={[-10.5, 0, 0]} rotation={[0, 0, -Math.PI * 0.5]}>
            <cylinderGeometry args={[0.9, 5.2, 21, 12, 1, true]} />
            <primitive object={lightSweepWideMat} attach="material" />
          </mesh>
        </group>
      </group>

      {/* Weathered coastal stone keeper's cottage on stratified basalt crag at world 2.36 rad, r=18.2m */}
      <group
        position={[Math.cos(2.36) * 18.2, 4.95, Math.sin(2.36) * 18.2]}
        rotation={[0, -2.36 - Math.PI * 0.5, 0]}
      >
        {/* Organic sculpted basalt cliff promontory grounding cottage (replaces flat dark cylinder/box wedge!) */}
        <mesh position={[0, -3.55, 0]} scale={[3.2, 3.1, 2.7]}>
          <dodecahedronGeometry args={[1.0, 2]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.basaltNormal} normalScale={STONE_NORMAL_SCALE} color="#4B5868" roughness={0.94} />
        </mesh>
        {/* Dressed stone foundation base plinth nestled directly inside cliff crest */}
        <mesh position={[0, -0.82, 0]}>
          <boxGeometry args={[2.52, 0.36, 1.98]} />
          <meshStandardMaterial map={cottageStoneTex} color="#58616B" roughness={0.95} />
        </mesh>
        <mesh position={[0, -6.45, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[11.0, 11.0]} />
          <meshBasicMaterial map={foamTex} color="#DCEAF8" transparent opacity={0.44} depthWrite={false} />
        </mesh>
        {/* Main weathered coastal granite cottage walls with CC0 concrete_wall_009 relief */}
        <mesh>
          <boxGeometry args={[2.46, 1.56, 1.92]} />
          <meshStandardMaterial
            map={cottageStoneTex}
            normalMap={pbr.concreteWallNormal}
            roughnessMap={pbr.concreteWallRoughness}
            normalScale={STONE_NORMAL_SCALE}
            color="#A8B0B8"
            roughness={0.92}
          />
        </mesh>
        {/* Extruded pitched slate gable roof with overhanging eaves & ridge cap */}
        <mesh geometry={gableRoofGeo} position={[0, 0.78, 0]}>
          <meshStandardMaterial map={pbr.basaltAlbedo} color="#343F4C" roughness={0.86} />
        </mesh>
        <mesh position={[0, 1.93, 0]}>
          <boxGeometry args={[2.42, 0.10, 0.16]} />
          <meshStandardMaterial color="#242C36" roughness={0.84} />
        </mesh>
        {/* Corbeled stone chimney stack + clay pots + soft drifting smoke wisps */}
        <group position={[-0.78, 1.48, -0.18]}>
          <mesh>
            <boxGeometry args={[0.42, 1.15, 0.42]} />
            <meshStandardMaterial map={cottageStoneTex} color="#767F88" roughness={0.94} />
          </mesh>
          <mesh position={[0, 0.62, 0]}>
            <boxGeometry args={[0.52, 0.14, 0.52]} />
            <meshStandardMaterial color="#58616B" roughness={0.92} />
          </mesh>
          {[-0.09, 0.09].map((px, pi) => (
            <mesh key={pi} position={[px, 0.79, 0]}>
              <cylinderGeometry args={[0.055, 0.072, 0.22, 8]} />
              <meshStandardMaterial color="#7B4E3C" roughness={0.88} />
            </mesh>
          ))}
          <mesh position={[-1.95, 1.72, 0.06]}>
            <planeGeometry args={[4.4, 2.25]} />
            <meshBasicMaterial map={smokeTex} transparent opacity={0.85} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
        {/* Warm lit gable dormer window with cross mullions & sill */}
        <group position={[0.32, 1.16, 0.66]}>
          <mesh>
            <boxGeometry args={[0.62, 0.54, 0.56]} />
            <meshStandardMaterial map={cottageStoneTex} color="#86909A" roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.36, 0]} rotation={[0, Math.PI * 0.25, 0]}>
            <coneGeometry args={[0.54, 0.36, 4]} />
            <meshStandardMaterial color="#242C36" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.0, 0.29]}>
            <planeGeometry args={[0.34, 0.36]} />
            <meshStandardMaterial color="#FFE8AE" emissive="#FFA842" emissiveIntensity={1.65} />
          </mesh>
          <mesh position={[0, 0.0, 0.305]}>
            <boxGeometry args={[0.035, 0.38, 0.025]} />
            <meshStandardMaterial color="#24282E" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0.0, 0.305]}>
            <boxGeometry args={[0.36, 0.035, 0.025]} />
            <meshStandardMaterial color="#24282E" roughness={0.88} />
          </mesh>
        </group>
        {/* Lower cottage recessed mullioned window with stone sill */}
        <group position={[0.56, 0.08, 0.97]}>
          <mesh position={[0, 0, -0.02]}>
            <boxGeometry args={[0.56, 0.62, 0.06]} />
            <meshStandardMaterial color="#262C34" roughness={0.9} />
          </mesh>
          <mesh>
            <planeGeometry args={[0.44, 0.5]} />
            <meshStandardMaterial color="#FFE4A4" emissive="#FFA842" emissiveIntensity={1.55} />
          </mesh>
          <mesh position={[0, 0, 0.015]}>
            <boxGeometry args={[0.04, 0.52, 0.03]} />
            <meshStandardMaterial color="#24282E" roughness={0.88} />
          </mesh>
          <mesh position={[0, 0, 0.015]}>
            <boxGeometry args={[0.46, 0.04, 0.03]} />
            <meshStandardMaterial color="#24282E" roughness={0.88} />
          </mesh>
          <mesh position={[0, -0.32, 0.05]}>
            <boxGeometry args={[0.64, 0.08, 0.14]} />
            <meshStandardMaterial color="#58616B" roughness={0.94} />
          </mesh>
        </group>
        {/* Framed planked timber door with stone lintel */}
        <group position={[-0.52, -0.26, 0.97]}>
          <mesh>
            <planeGeometry args={[0.38, 0.68]} />
            <meshStandardMaterial color="#3E2A1E" roughness={0.92} />
          </mesh>
          <mesh position={[0, 0.37, 0.03]}>
            <boxGeometry args={[0.52, 0.09, 0.12]} />
            <meshStandardMaterial color="#5C6570" roughness={0.94} />
          </mesh>
        </group>
      </group>

      {/* Foreground wet coastal basalt rocks under right spiral stair arch (matching 8f_hero_target.png) */}
      {[
        { pos: [11.6, -1.35, 7.6] as [number, number, number], s: [2.2, 1.4, 1.8] as [number, number, number], foam: 7.4 },
        { pos: [9.4, -1.5, 9.8] as [number, number, number], s: [1.6, 1.1, 1.4] as [number, number, number], foam: 6.2 },
        { pos: [13.8, -1.4, 5.2] as [number, number, number], s: [1.9, 1.3, 1.6] as [number, number, number], foam: 6.8 },
      ].map((rk, ri) => (
        <group key={`fg-reef-${ri}`} position={rk.pos}>
          <mesh scale={rk.s} rotation={[0.1 * ri, ri * 1.3, -0.08 * ri]}>
            <dodecahedronGeometry args={[1.0, 2]} />
            <meshStandardMaterial
              map={pbr.basaltAlbedo}
              normalMap={pbr.basaltNormal}
              normalScale={STONE_NORMAL_SCALE}
              color="#2E3A46"
              roughness={0.58}
            />
          </mesh>
          <mesh position={[0, -0.18, 0]} rotation={[-Math.PI / 2, 0, ri * 0.7]}>
            <planeGeometry args={[rk.foam, rk.foam]} />
            <meshBasicMaterial map={foamTex} color="#E6F2FC" transparent opacity={0.54} depthWrite={false} />
          </mesh>
        </group>
      ))}
      {/* Sculpted wet basalt coastal sea stacks ringed by pulsing surf foam */}
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.rock1}
        transforms={stackRocks1}
        materialOverride={{ tintAll: '#2F3946', roughness: 0.88 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.rock4}
        transforms={stackRocks4}
        materialOverride={{ tintAll: '#2F3946', roughness: 0.88 }}
      />
      {stacks.map((s, i) => (
        <mesh key={i} position={[s.x, -1.53, s.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[s.r * 3.6, s.r * 3.6]} />
          <meshBasicMaterial map={foamTex} color="#CBDCEB" transparent opacity={0.34} depthWrite={false} />
        </mesh>
      ))}

      {/* Fine wind-driven diagonal storm rain streaks (subtle opacity, no thick white laser wire!) */}
      <instancedMesh ref={rainRef} args={[rainGeo, undefined, rainCount]} frustumCulled={false}>
        <meshBasicMaterial color="#B8D2E8" transparent opacity={0.18} depthWrite={false} />
      </instancedMesh>

      {/* Soft backlit storm moon + halo glow (dropped redundant full-screen moonBeamMat cylinder to boost FPS >= 55!) */}
      <group position={[-18, 22, 24]}>
        <mesh>
          <sphereGeometry args={[3.1, 22, 18]} />
          <meshBasicMaterial color="#EBF3FD" fog={false} />
        </mesh>
        <mesh ref={moonHaloRef} position={[0, 0, -0.5]}>
          <planeGeometry args={[18, 18]} />
          <meshBasicMaterial map={moonHaloTex} transparent opacity={0.55} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      </group>
    </CulledFloor>
  );
};
