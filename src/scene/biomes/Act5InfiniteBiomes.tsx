import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { FORMA_MODEL_PATHS, preloadActFormaModels, useEnhancedGLTF } from '../FormaAssets';
import { InstancedNatureGLB, NATURE_MODEL_PATHS, type NatureInstanceTransform } from '../NatureAssets';
import { getProceduralPBRSuite } from '../pbrTextures';
import { createSingularityLensMaterial, createVolumetricBeamMaterial } from '../CosmicShaders';
import { injectSanctuaryGIShader, loadGIProbes } from '../giProbes';
import { LOCAL_REFLECTION_GLSL, useLocalReflectionProbe } from '../LocalReflections';
import {
  BRUSHED_BRASS_HEX,
  CulledFloor,
  applyWorldBoxUVs,
  buildCleanRingSlabGeometry,
  buildFeatheredMistBandMaterial,
  createGlareNodeTexture,
  createSeaFoamRingTexture,
  createSoftGlowTexture,
  isFloorNear,
  useDispose,
} from './shared';

function createCastleHeightNormalCanvas(heights: Float32Array, size: number, strength = 4.2): HTMLCanvasElement {
  const nCanvas = document.createElement('canvas');
  nCanvas.width = nCanvas.height = size;
  const ctx = nCanvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const sample = (x: number, y: number) => heights[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = (sample(x + 1, y) - sample(x - 1, y)) * strength;
      const dy = (sample(x, y + 1) - sample(x, y - 1)) * strength;
      const dz = 1.0;
      const invLen = 1.0 / Math.hypot(dx, dy, dz);
      const i = (y * size + x) * 4;
      img.data[i] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      img.data[i + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      img.data[i + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return nCanvas;
}

/** 512x512 Prague Gothic weathered silver-charcoal slate ashlar masonry PBR suite (clear moonlit value range!) */
function createAshlarCastleTextures(): {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const S = 512;
  const cCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = cCanvas.height = rCanvas.width = rCanvas.height = S;
  const c = cCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;
  const heights = new Float32Array(S * S);

  c.fillStyle = '#566070';
  c.fillRect(0, 0, S, S);
  rCtx.fillStyle = '#E0E0E0';
  rCtx.fillRect(0, 0, S, S);

  const hash = (n: number) => {
    const s = Math.sin(n) * 43758.5453123;
    return s - Math.floor(s);
  };

  const rows = 18;
  const rh = S / rows;
  for (let r = 0; r < rows; r++) {
    let x = -Math.floor(hash(r * 13.7) * 32);
    let col = 0;
    while (x < S + 4) {
      const bw = 46 + Math.floor(hash(r * 31.3 + col * 17.9) * 38);
      const f = hash(r * 19.7 + col * 43.3);
      const damp = 0.84 + (r / rows) * 0.16;
      const base = Math.round((122 + f * 48) * damp);
      const warm = Math.round((hash(r * 7.1 + col * 23.7) - 0.5) * 8);
      c.fillStyle = `rgb(${base + warm}, ${base + 7}, ${base + 18})`;
      const x0 = Math.floor(x + 2);
      const y0 = Math.floor(r * rh + 2);
      const ww = Math.ceil(bw - 4);
      const hh = Math.ceil(rh - 4);
      c.fillRect(x0, y0, ww, hh);

      c.fillStyle = `rgba(210, 224, 242, ${(0.12 + f * 0.10).toFixed(3)})`;
      c.fillRect(x0, y0, ww, 2);

      const rough = Math.round(198 + f * 36);
      rCtx.fillStyle = `rgb(${rough},${rough},${rough})`;
      rCtx.fillRect(x0, y0, ww, hh);

      const bh = 0.65 + f * 0.28;
      for (let py = Math.max(0, y0); py < Math.min(S, y0 + hh); py++) {
        const edgeY = Math.min(py - y0, y0 + hh - 1 - py);
        for (let px = Math.max(0, x0); px < Math.min(S, x0 + ww); px++) {
          const edgeX = Math.min(px - x0, x0 + ww - 1 - px);
          heights[py * S + px] = bh * Math.min(1, Math.min(edgeX, edgeY) / 3.2);
        }
      }
      x += bw;
      col++;
    }
  }

  for (let i = 0; i < 28; i++) {
    const sx = hash(i * 29.1) * S;
    const sw = 10 + hash(i * 41.9) * 24;
    const sh = 80 + hash(i * 53.7) * 180;
    const g = c.createLinearGradient(0, 0, 0, sh);
    g.addColorStop(0, 'rgba(26, 32, 42, 0.30)');
    g.addColorStop(1, 'rgba(26, 32, 42, 0)');
    c.fillStyle = g;
    c.fillRect(sx, 0, sw, sh);
  }

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      heights[y * S + x] = Math.max(
        0,
        Math.min(1, heights[y * S + x] + (hash(x * 12.9898 + y * 78.233) - 0.5) * 0.16)
      );
    }
  }

  const nCanvas = createCastleHeightNormalCanvas(heights, S, 4.4);
  const mk = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };
  return {
    albedo: mk(cCanvas, true),
    normal: mk(nCanvas, false),
    roughness: mk(rCanvas, false),
  };
}

/** 256x512 leaded Gothic lancet glass texture with muted candlelit amber or dusky rose-lavender glow */
function createGothicLeadedGlassTexture(tint: 'amber' | 'violet'): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.44, 12, w * 0.5, h * 0.5, h * 0.52);
  if (tint === 'amber') {
    grad.addColorStop(0.0, '#F5DEB0');
    grad.addColorStop(0.32, '#CCA066');
    grad.addColorStop(0.72, '#6A5238');
    grad.addColorStop(1.0, '#201C18');
  } else {
    grad.addColorStop(0.0, '#E8D2E2');
    grad.addColorStop(0.30, '#B898B4');
    grad.addColorStop(0.70, '#5E4A60');
    grad.addColorStop(1.0, '#1E1A22');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const vert = ctx.createLinearGradient(0, h, 0, 0);
  vert.addColorStop(0.0, 'rgba(18, 16, 16, 0.44)');
  vert.addColorStop(0.45, 'rgba(255, 232, 192, 0.06)');
  vert.addColorStop(1.0, 'rgba(18, 16, 24, 0.38)');
  ctx.fillStyle = vert;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(24, 26, 32, 0.58)';
  ctx.lineWidth = 3.2;
  const step = 36;
  for (let i = -h; i < w + h; i += step) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h * 0.55, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i, h);
    ctx.lineTo(i + h * 0.55, 0);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

/** Soft feathered diagonal prismatic light refraction sprite texture (zero hard polygon slabs!) */
function createPrismMistTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const half = S * 0.5;
  ctx.save();
  ctx.translate(half, half);
  ctx.rotate(-0.42);
  const g = ctx.createLinearGradient(0, -half, 0, half);
  g.addColorStop(0.0, 'rgba(180, 212, 244, 0)');
  g.addColorStop(0.32, 'rgba(168, 204, 240, 0.14)');
  g.addColorStop(0.50, 'rgba(218, 228, 248, 0.30)');
  g.addColorStop(0.68, 'rgba(168, 194, 232, 0.12)');
  g.addColorStop(1.0, 'rgba(150, 178, 220, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(-half, -half, S, S);
  ctx.globalCompositeOperation = 'destination-in';
  const r = ctx.createRadialGradient(0, 0, 8, 0, 0, half * 0.92);
  r.addColorStop(0.0, 'rgba(255,255,255,1)');
  r.addColorStop(0.55, 'rgba(255,255,255,0.55)');
  r.addColorStop(1.0, 'rgba(255,255,255,0)');
  ctx.fillStyle = r;
  ctx.fillRect(-half, -half, S, S);
  ctx.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Multi-octave turbulent chasm fog cloud sprite texture for 17F Kafka abyss */
function createChasmFogSpriteTexture(): THREE.CanvasTexture {
  const S = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(S, S);
  const vnoise = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const h = (ix: number, iy: number) => {
      let n = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263)) | 0;
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    };
    const a = h(xi, yi);
    const b = h(xi + 1, yi);
    const c = h(xi, yi + 1);
    const d = h(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  const fbm = (x: number, y: number) =>
    vnoise(x, y) * 0.50 +
    vnoise(x * 2.1 + 11.4, y * 2.1 + 6.7) * 0.28 +
    vnoise(x * 4.3 + 27.1, y * 4.3 + 18.5) * 0.14 +
    vnoise(x * 8.1 + 4.9, y * 8.1 + 37.3) * 0.08;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const nx = (x / S) * 2 - 1;
      const ny = (y / S) * 2 - 1;
      const dist = Math.hypot(nx * 0.85, ny * 1.12);
      const n = fbm(x * 0.02 + 2.3, y * 0.02 + 4.1);
      const radial = Math.max(0, 1 - dist / (0.72 + n * 0.36));
      const alpha = Math.pow(radial, 1.45) * (0.42 + n * 0.78);
      const shade = 0.68 + n * 0.38;
      const i = (y * S + x) * 4;
      img.data[i] = Math.round(Math.min(255, 138 * shade));
      img.data[i + 1] = Math.round(Math.min(255, 158 * shade));
      img.data[i + 2] = Math.round(Math.min(255, 194 * shade));
      img.data[i + 3] = Math.round(Math.max(0, Math.min(255, alpha * 200)));
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function normGothicPart(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  if (!out.getAttribute('uv')) {
    const count = out.getAttribute('position').count;
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(out.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') out.deleteAttribute(key);
  }
  g.dispose();
  return out;
}

function mergeGothicParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const normalized = parts.map(normGothicPart);
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) throw new Error('Failed to merge 17F Gothic geometry');
  return merged;
}

function pushGothicBox(
  list: THREE.BufferGeometry[],
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx) g.rotateX(rx);
  if (ry) g.rotateY(ry);
  if (rz) g.rotateZ(rz);
  g.translate(x, y, z);
  list.push(g);
}

interface GothicTowerKit {
  stone: THREE.BufferGeometry;
  trim: THREE.BufferGeometry;
  roof: THREE.BufferGeometry;
  iron: THREE.BufferGeometry;
  glassAmber: THREE.BufferGeometry;
  glassViolet: THREE.BufferGeometry;
}

/**
 * Sculpted Prague Gothic Castle tower kit with physically recessed pointed lancet windows,
 * iron tracery mullions, corbeled machicolations, 4-sided chamfered battlements, corner pinnacles,
 * stepped buttresses, and steep slate roof seated strictly INSIDE/ABOVE the battlement floor.
 */
function buildGothicCastleTowerKit(w: number, h: number, conical: boolean): GothicTowerKit {
  const stone: THREE.BufferGeometry[] = [];
  const trim: THREE.BufferGeometry[] = [];
  const roof: THREE.BufferGeometry[] = [];
  const iron: THREE.BufferGeometry[] = [];
  const glassAmber: THREE.BufferGeometry[] = [];
  const glassViolet: THREE.BufferGeometry[] = [];

  const half = w * 0.5;
  // Inner structural masonry core recessed cleanly behind the window glass (-0.18m) so lancet glow is 100% visible!
  pushGothicBox(stone, w - 0.36, h, w - 0.36, 0, h * 0.5, 0);

  // Mid-height & upper horizontal stringcourse belt moldings
  for (const sy of [h * 0.36, h * 0.68, h - 0.18]) {
    pushGothicBox(trim, w + 0.28, 0.24, w + 0.28, 0, sy, 0);
  }

  // Stepped corner buttresses with dripstone caps & slender Gothic corner pinnacles
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pushGothicBox(stone, 0.58, h * 0.44, 0.58, sx * (half + 0.08), h * 0.22, sz * (half + 0.08));
      pushGothicBox(trim, 0.68, 0.18, 0.68, sx * (half + 0.08), h * 0.44, sz * (half + 0.08));
      pushGothicBox(stone, 0.44, h * 0.46, 0.44, sx * (half + 0.02), h * 0.67, sz * (half + 0.02));
      pushGothicBox(trim, 0.54, 0.16, 0.54, sx * (half + 0.02), h * 0.90, sz * (half + 0.02));
      // Corner turret pinnacle crowning each parapet corner
      pushGothicBox(stone, 0.36, 0.68, 0.36, sx * (half + 0.12), h + 0.56, sz * (half + 0.12));
      const pin = new THREE.ConeGeometry(0.24, 1.15, 4);
      pin.rotateY(Math.PI * 0.25);
      pin.translate(sx * (half + 0.12), h + 1.46, sz * (half + 0.12));
      roof.push(pin);
    }
  }

  // True 3D recessed pointed Gothic lancet windows on all 4 facades (2 stories)
  const addLancetWindow = (
    facadeAng: number,
    u: number,
    winBaseY: number,
    winW: number,
    winH: number,
    mode: 'amber' | 'violet' | 'dark'
  ) => {
    const sin = Math.sin(facadeAng);
    const cos = Math.cos(facadeAng);
    const toW = (uu: number, vv: number, nn: number): [number, number, number] => [
      sin * nn + cos * uu,
      vv,
      cos * nn - sin * uu,
    ];
    const outerN = half - 0.01;
    const recessN = half - 0.16;
    const bodyH = winH * 0.72;
    const archH = winH * 0.28;

    // Protruding stone jamb surrounds (left & right) + projecting drip-hood & stone sill
    for (const su of [-1, 1]) {
      const [jx, jy, jz] = toW(u + su * (winW * 0.5 + 0.09), winBaseY + bodyH * 0.5, outerN + 0.06);
      pushGothicBox(trim, 0.18, bodyH + 0.10, 0.28, jx, jy, jz, 0, facadeAng, 0);
      const slopeLen = Math.hypot(winW * 0.60, archH);
      const slopeAng = Math.atan2(archH, winW * 0.60);
      const [ax, ay, az] = toW(
        u + su * (winW * 0.30),
        winBaseY + bodyH + archH * 0.54,
        outerN + 0.10
      );
      pushGothicBox(trim, slopeLen + 0.14, 0.14, 0.30, ax, ay, az, 0, facadeAng, su * -slopeAng);
    }
    const [sx, sy, sz] = toW(u, winBaseY - 0.08, outerN + 0.12);
    pushGothicBox(trim, winW + 0.48, 0.18, 0.38, sx, sy, sz, 0, facadeAng, 0);

    // Pointed lancet recessed glass shape with normalized 0..1 UVs so leaded cames align accurately
    const shape = new THREE.Shape();
    shape.moveTo(-winW * 0.5, 0);
    shape.lineTo(winW * 0.5, 0);
    shape.lineTo(winW * 0.5, bodyH);
    shape.quadraticCurveTo(winW * 0.42, bodyH + archH * 0.65, 0, winH);
    shape.quadraticCurveTo(-winW * 0.42, bodyH + archH * 0.65, -winW * 0.5, bodyH);
    shape.closePath();
    const pane = new THREE.ExtrudeGeometry(shape, { depth: 0.04, bevelEnabled: false, curveSegments: 8 });
    const uvAttr = pane.getAttribute('uv');
    const posAttr = pane.getAttribute('position');
    if (uvAttr && posAttr) {
      for (let i = 0; i < posAttr.count; i++) {
        uvAttr.setXY(i, (posAttr.getX(i) + winW * 0.5) / winW, posAttr.getY(i) / winH);
      }
      uvAttr.needsUpdate = true;
    }
    pane.rotateY(facadeAng);
    const [gx, gy, gz] = toW(u, winBaseY, recessN);
    pane.translate(gx, gy, gz);
    if (mode === 'amber') glassAmber.push(pane);
    else if (mode === 'violet') glassViolet.push(pane);
    else iron.push(pane);

    // Real 3D dark-iron Gothic mullion & cross-transom tracery bars proud of glass
    const barN = recessN + 0.08;
    const [mx, my, mz] = toW(u, winBaseY + winH * 0.46, barN);
    pushGothicBox(iron, 0.055, winH * 0.90, 0.06, mx, my, mz, 0, facadeAng, 0);
    for (const frac of [0.34, 0.64]) {
      const [tx, ty, tz] = toW(u, winBaseY + winH * frac, barN);
      pushGothicBox(iron, winW + 0.04, 0.055, 0.06, tx, ty, tz, 0, facadeAng, 0);
    }
  };

  for (let f = 0; f < 4; f++) {
    const ang = (f * Math.PI) / 2;
    addLancetWindow(ang, -w * 0.22, h * 0.22, 0.48, 2.38, f % 2 === 0 ? 'amber' : 'violet');
    addLancetWindow(ang, w * 0.22, h * 0.42, 0.46, 2.28, f === 1 ? 'violet' : f !== 3 ? 'amber' : 'dark');
    addLancetWindow(ang, 0, h * 0.72, 0.52, 2.45, f % 3 === 1 ? 'violet' : 'amber');
  }

  // 4-Sided Corbeled Machicolation Gallery & Chamfered Battlements
  const corbelCount = 6;
  for (let f = 0; f < 4; f++) {
    const ang = (f * Math.PI) / 2;
    const sin = Math.sin(ang);
    const cos = Math.cos(ang);
    const toW = (uu: number, vv: number, nn: number): [number, number, number] => [
      sin * nn + cos * uu,
      vv,
      cos * nn - sin * uu,
    ];
    for (let c = 0; c < corbelCount; c++) {
      const u = ((c / (corbelCount - 1)) - 0.5) * (w - 0.36);
      const [cx, cy, cz] = toW(u, h - 0.12, half + 0.08);
      pushGothicBox(trim, 0.22, 0.44, 0.32, cx, cy, cz, 0, ang, 0);
    }
    const [wx, wy, wz] = toW(0, h + 0.24, half + 0.14);
    pushGothicBox(trim, w + 0.46, 0.38, 0.24, wx, wy, wz, 0, ang, 0);
    for (const mu of [-w * 0.32, 0, w * 0.32]) {
      const [mx, my, mz] = toW(mu, h + 0.64, half + 0.14);
      pushGothicBox(stone, 0.46, 0.46, 0.26, mx, my, mz, 0, ang, 0);
      const [capX, capY, capZ] = toW(mu, h + 0.90, half + 0.14);
      pushGothicBox(trim, 0.56, 0.09, 0.34, capX, capY, capZ, 0, ang, 0);
    }
  }
  pushGothicBox(trim, w + 0.16, 0.20, w + 0.16, 0, h + 0.18, 0);

  // Steep Gothic slate roof seated strictly INSIDE & ABOVE parapet floor
  const roofH = conical ? 5.2 : 4.7;
  const roofR = conical ? w * 0.44 : w * 0.48;
  const roofGeo = new THREE.ConeGeometry(roofR, roofH, conical ? 16 : 4);
  if (!conical) roofGeo.rotateY(Math.PI * 0.25);
  roofGeo.translate(0, h + 0.38 + roofH * 0.5, 0);
  roof.push(roofGeo);
  const collar = new THREE.CylinderGeometry(0.16, 0.24, 0.28, 8);
  collar.translate(0, h + 0.38 + roofH, 0);
  trim.push(collar);
  const finial = new THREE.CylinderGeometry(0.028, 0.075, 1.05, 8);
  finial.translate(0, h + 0.38 + roofH + 0.58, 0);
  trim.push(finial);

  return {
    stone: applyWorldBoxUVs(mergeGothicParts(stone), 0.28),
    trim: applyWorldBoxUVs(mergeGothicParts(trim), 0.30),
    roof: applyWorldBoxUVs(mergeGothicParts(roof), 0.35),
    iron: mergeGothicParts(iron),
    glassAmber: mergeGothicParts(glassAmber),
    glassViolet: mergeGothicParts(glassViolet),
  };
}

/** Monumental dark-slate Escher stone stair flight with solid sloped under-carriage, vaulted soffit & parapet curbs */
function buildEscherStairFlightKit(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const stepCount = 9;
  const dx = 0.62;
  const dy = 0.36;
  const width = 1.62;
  const totalRun = stepCount * dx;
  const totalRise = stepCount * dy;
  const startX = -totalRun * 0.5;
  const startY = -totalRise * 0.5;

  // Individual stepped chiseled masonry treads with projecting nosings
  for (let i = 0; i < stepCount; i++) {
    const cx = startX + (i + 0.5) * dx;
    const cy = startY + (i + 0.5) * dy;
    // Solid step block reaching down to meet sloped carriage
    pushGothicBox(parts, dx + 0.04, 0.52, width, cx, cy - 0.14, 0);
    // Projecting beveled front nosing lip
    pushGothicBox(parts, 0.12, 0.07, width + 0.08, cx - dx * 0.46, cy + 0.10, 0);
  }

  // Solid sloped masonry under-carriage beam tying every step into a unified stone structure
  const slopeLen = Math.hypot(totalRun, totalRise) + 0.35;
  const slopeAng = Math.atan2(totalRise, totalRun);
  pushGothicBox(parts, slopeLen, 0.62, width - 0.08, 0.06, -0.34, 0, 0, 0, slopeAng);

  // Continuous flanking stone stringer / parapet balustrade walls with coping caps
  for (const sz of [-width * 0.5 - 0.09, width * 0.5 + 0.09]) {
    pushGothicBox(parts, slopeLen + 0.12, 0.92, 0.18, 0.02, 0.16, sz, 0, 0, slopeAng);
    pushGothicBox(parts, slopeLen + 0.18, 0.11, 0.25, 0.02, 0.64, sz, 0, 0, slopeAng);
    // Vertical carved stone balustrade newel posts at top & bottom landings
    pushGothicBox(parts, 0.34, 1.15, 0.30, startX - 0.10, startY + 0.38, sz);
    pushGothicBox(parts, 0.42, 0.12, 0.36, startX - 0.10, startY + 0.98, sz);
    pushGothicBox(parts, 0.34, 1.15, 0.30, startX + totalRun + 0.10, startY + totalRise + 0.38, sz);
    pushGothicBox(parts, 0.42, 0.12, 0.36, startX + totalRun + 0.10, startY + totalRise + 0.98, sz);
  }

  // Vaulted underside buttress arch piers anchoring the impossible flight visually
  for (const f of [-0.28, 0.28]) {
    const px = f * totalRun;
    const py = f * totalRise - 0.95;
    pushGothicBox(parts, 0.56, 1.35, width - 0.20, px, py, 0);
  }

  return applyWorldBoxUVs(mergeGothicParts(parts), 0.35);
}

/** 17F · 卡夫卡 · 城堡迷宫 (Weathered dark-slate Prague Gothic towers, leaded lancet windows, solid Escher stair flights & cubist prism mist) */
export const Floor17KafkaCastle: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const gothicTowerModel = useEnhancedGLTF(FORMA_MODEL_PATHS.gothicTower17f);
  const escherStairModel = useEnhancedGLTF(FORMA_MODEL_PATHS.escherStair17f);
  useEffect(() => {
    preloadActFormaModels(5);
  }, []);
  const ashlarPBR = useMemo(() => createAshlarCastleTextures(), []);
  const amberGlassTex = useMemo(() => createGothicLeadedGlassTexture('amber'), []);
  const violetGlassTex = useMemo(() => createGothicLeadedGlassTexture('violet'), []);
  const chasmFogTex = useMemo(() => createChasmFogSpriteTexture(), []);
  const prismMistTex = useMemo(() => createPrismMistTexture(), []);
  const mistBandMat = useMemo(() => buildFeatheredMistBandMaterial('#6E84A6', 0.56), []);
  const lampGlowTex = useMemo(() => createSoftGlowTexture('#FFF0C8', '#FFA038'), []);
  const escherFlightGeo = useMemo(() => buildEscherStairFlightKit(), []);
  const mistRef = useRef<THREE.Group>(null);
  const ashRef = useRef<THREE.Points>(null);
  const prismRef = useRef<THREE.Group>(null);

  const castleSpecs = useMemo(
    () => [
      { a: 2.14, r: 17.6, h: 16.2, w: 3.1, y: -7.2, conical: true },
      { a: 2.52, r: 18.4, h: 18.8, w: 3.9, y: -7.4, conical: false },
      { a: 2.86, r: 19.2, h: 20.6, w: 3.7, y: -7.6, conical: true },
      { a: 3.65, r: 18.8, h: 16.8, w: 3.4, y: -7.4, conical: false },
      { a: 4.65, r: 17.4, h: 15.4, w: 2.9, y: -7.2, conical: true },
      { a: 5.55, r: 18.0, h: 17.4, w: 3.3, y: -7.6, conical: false },
    ],
    []
  );

  const towerKits = useMemo(
    () => castleSpecs.map((c) => buildGothicCastleTowerKit(c.w, c.h, c.conical)),
    [castleSpecs]
  );

  // Monumental moonlit slate stair flights anchored between lifted towers
  const flightDefs = useMemo(
    () => [
      { a: 2.34, r: 15.2, y: 7.4, rx: 0, rz: 0.14 },
      { a: 2.69, r: 15.8, y: 8.6, rx: 0, rz: -0.16 },
      { a: 3.85, r: 16.4, y: 6.2, rx: 0, rz: 0.12 },
      { a: 5.15, r: 15.8, y: 6.6, rx: 0, rz: -0.12 },
    ],
    []
  );

  // Soft feathered mist-prism streaks placed STRICTLY in verified open upper-right sky (screenX = +0.42 .. +0.76!)
  const prismSpecs = useMemo(
    () => [
      { a: 2.94, r: 21.0, y: 8.8, sx: 6.4, sy: 4.8, op: 0.24 },
      { a: 3.06, r: 23.0, y: 9.8, sx: 7.2, sy: 5.2, op: 0.20 },
      { a: 2.84, r: 19.8, y: 7.6, sx: 5.4, sy: 4.2, op: 0.18 },
      { a: 3.18, r: 22.0, y: 8.2, sx: 6.8, sy: 4.6, op: 0.16 },
    ],
    []
  );

  // Side-angled moonlight Lambert + distance aerial-depth haze (NO flat white top-face glow!)
  const applyKafkaMoonlightShader = (mat: THREE.MeshStandardMaterial, key: string, boost: number) => {
    mat.customProgramCacheKey = () => key;
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vKafkaWN;\nvarying vec3 vKafkaWP;`)
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>\nvKafkaWN = normalize(mat3(modelMatrix) * objectNormal);`
        )
        .replace(
          '#include <worldpos_vertex>',
          `#include <worldpos_vertex>\nvKafkaWP = (modelMatrix * vec4(transformed, 1.0)).xyz;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vKafkaWN;\nvarying vec3 vKafkaWP;`)
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
           vec3 mDir = normalize(vec3(-0.72, 0.30, 0.60));
           float ndl = max(dot(normalize(vKafkaWN), mDir), 0.0);
           float mistBounce = max(-vKafkaWN.y, 0.0) * 0.18;
           float depthHaze = smoothstep(14.0, 26.0, length(vKafkaWP.xz));
           vec3 moonLight = (vec3(0.20, 0.25, 0.33) * ndl + vec3(0.08, 0.11, 0.16) * mistBounce) * ${boost.toFixed(2)};
           totalEmissiveRadiance += moonLight * diffuseColor.rgb * 1.4;
           totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(0.14, 0.18, 0.26), depthHaze * 0.42);`
        );
    };
  };

  const stoneMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: ashlarPBR.albedo,
      normalMap: ashlarPBR.normal,
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughnessMap: ashlarPBR.roughness,
      color: '#8D97A8',
      emissive: '#161E2C',
      emissiveIntensity: 0.30,
      roughness: 0.90,
      metalness: 0.05,
    });
    applyKafkaMoonlightShader(mat, 'kafka-slate-moonlight-stone-v2', 1.05);
    return mat;
  }, [ashlarPBR]);
  const trimMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: ashlarPBR.albedo,
      normalMap: ashlarPBR.normal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughnessMap: ashlarPBR.roughness,
      color: '#9BA4B4',
      emissive: '#18202E',
      emissiveIntensity: 0.28,
      roughness: 0.88,
      metalness: 0.05,
    });
    applyKafkaMoonlightShader(mat, 'kafka-slate-moonlight-trim-v2', 0.95);
    return mat;
  }, [ashlarPBR]);
  const stairSlateMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: ashlarPBR.albedo,
      normalMap: ashlarPBR.normal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: ashlarPBR.roughness,
      color: '#A2ACBC',
      emissive: '#222D3E',
      emissiveIntensity: 0.38,
      roughness: 0.88,
      metalness: 0.05,
    });
    applyKafkaMoonlightShader(mat, 'kafka-slate-moonlight-stair-v4', 1.42);
    return mat;
  }, [ashlarPBR]);
  const roofMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#3F4B60',
        emissive: '#1A2334',
        emissiveIntensity: 0.36,
        roughness: 0.78,
        metalness: 0.20,
      }),
    []
  );
  const ironMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1C222C',
        roughness: 0.44,
        metalness: 0.80,
      }),
    []
  );
  const glassAmberMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: amberGlassTex,
        emissiveMap: amberGlassTex,
        color: '#F2D6A4',
        emissive: '#D8A258',
        emissiveIntensity: 0.88,
        roughness: 0.26,
        metalness: 0.14,
      }),
    [amberGlassTex]
  );
  const glassVioletMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: violetGlassTex,
        emissiveMap: violetGlassTex,
        color: '#E6D0E0',
        emissive: '#B68EB0',
        emissiveIntensity: 0.72,
        roughness: 0.26,
        metalness: 0.14,
      }),
    [violetGlassTex]
  );

  const ashGeo = useMemo(() => {
    const count = 64;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = 2.0 + ((i * 31) % 100) * 0.015;
      const r = 11.5 + ((i * 23) % 100) * 0.095;
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 1] = 1.6 + ((i * 43) % 100) * 0.095;
      arr[i * 3 + 2] = Math.sin(a) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, []);

  useDispose([
    mistBandMat,
    ashGeo,
    ashlarPBR.albedo,
    ashlarPBR.normal,
    ashlarPBR.roughness,
    amberGlassTex,
    violetGlassTex,
    chasmFogTex,
    prismMistTex,
    escherFlightGeo,
    stoneMat,
    trimMat,
    stairSlateMat,
    roofMat,
    ironMat,
    glassAmberMat,
    glassVioletMat,
    ...towerKits.flatMap((k) => [k.stone, k.trim, k.roof, k.iron, k.glassAmber, k.glassViolet]),
  ]);

  useFrame((state, delta) => {
    if (!isFloorNear(16, 0.85)) return;
    const t = state.clock.elapsedTime;
    mistBandMat.uniforms.uTime.value = t;
    if (mistRef.current) {
      mistRef.current.rotation.y += Math.min(delta, 0.05) * 0.010;
    }
    if (ashRef.current) {
      ashRef.current.position.y = -((t * 0.24) % 2.4) + 1.2;
      ashRef.current.rotation.y = Math.sin(t * 0.14) * 0.03;
    }
    if (prismRef.current) {
      prismRef.current.rotation.y = Math.sin(t * 0.08) * 0.025;
    }
  });

  const { towerClones, towerCustomMats } = useMemo(() => {
    const created: THREE.Material[] = [];
    // Lift moonlit weathered slate keep & conical spires clearly against the dark Prague night sky
    const keepStone = new THREE.MeshStandardMaterial({
      map: ashlarPBR.albedo,
      normalMap: pbr.concreteWallNormal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughnessMap: ashlarPBR.roughness,
      color: '#9BAAC2',
      emissive: '#283850',
      emissiveIntensity: 0.58,
      roughness: 0.84,
      metalness: 0.08,
    });
    const spireSlate = new THREE.MeshStandardMaterial({
      color: '#5A6D8A',
      emissive: '#25354F',
      emissiveIntensity: 0.56,
      roughness: 0.72,
      metalness: 0.22,
    });
    const lancetGlow = new THREE.MeshStandardMaterial({
      map: amberGlassTex,
      emissiveMap: amberGlassTex,
      color: '#F7E0B4',
      emissive: '#E0AC62',
      emissiveIntensity: 1.15,
      roughness: 0.24,
    });
    created.push(keepStone, spireSlate, lancetGlow);

    const clones = castleSpecs.map(() => {
      const c = gothicTowerModel.clone(true);
      c.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = false;
        o.receiveShadow = false;
        const mn = ((o.material as THREE.MeshStandardMaterial)?.name || '').toLowerCase();
        if (mn.includes('slate_roof')) {
          o.material = spireSlate;
        } else if (mn.includes('basalt_stone') || mn.includes('slate_trim')) {
          o.material = keepStone;
        } else if (mn.includes('window_glow')) {
          o.material = lancetGlow;
        }
      });
      return c;
    });
    return { towerClones: clones, towerCustomMats: created };
  }, [gothicTowerModel, castleSpecs, ashlarPBR]);
  useDispose(towerCustomMats);
  const { escherClones, escherCustomMats } = useMemo(() => {
    const created: THREE.Material[] = [];
    const slateFlightMat = new THREE.MeshStandardMaterial({
      map: ashlarPBR.albedo,
      normalMap: pbr.concreteWallNormal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughnessMap: ashlarPBR.roughness,
      color: '#A2AFC4',
      emissive: '#2C3B54',
      emissiveIntensity: 0.58,
      roughness: 0.84,
      metalness: 0.06,
    });
    created.push(slateFlightMat);
    const clones = flightDefs.map(() => {
      const c = escherStairModel.clone(true);
      c.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.castShadow = false;
          o.receiveShadow = false;
          o.material = slateFlightMat;
        }
      });
      return c;
    });
    return { escherClones: clones, escherCustomMats: created };
  }, [escherStairModel, flightDefs, ashlarPBR]);
  useDispose(escherCustomMats);

  return (
    <CulledFloor floorIdx={16}>
      {/* Watertight Forma 17f_gothic_tower.glb Prague Gothic keeps lifted +2.2m so full arched warm lancet windows clear the oak bookcase */}
      {castleSpecs.map((c, i) => {
        const x = Math.cos(c.a) * c.r;
        const z = Math.sin(c.a) * c.r;
        const inwardYaw = Math.atan2(-x, -z);
        const sy = (c.h - 1.2) / 21.15;
        const sxz = c.w / 3.4;
        const liftY = c.y + 6.6;
        return (
          <group key={`tower-${i}`} position={[x, liftY, z]} rotation={[0, inwardYaw, 0]}>
            <primitive object={towerClones[i]} scale={[sxz, sy, sxz]} />
            {/* Deep dark-slate foundation plinth plunging into chasm mist so zero turrets end floating! */}
            <mesh position={[0, -7.8, 0]} material={stoneMat}>
              <boxGeometry args={[c.w * 1.15, 16.0, c.w * 1.15]} />
            </mesh>
            {/* Soft candlelit window glow centered cleanly on lancet arch (zero gap bleed streak!) */}
            {i <= 2 && (
              <sprite position={[0, 6.05 * sy, c.w * 0.42]} scale={[1.8, 2.8, 1]}>
                <spriteMaterial
                  map={lampGlowTex}
                  color={i === 2 ? '#C8B2D0' : '#F2CF88'}
                  transparent
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                  opacity={i === 2 ? 0.14 : 0.16}
                />
              </sprite>
            )}
          </group>
        );
      })}

      {/* High arched stone sky-bridges with flanking stone parapets & recessed voussoir ribs */}
      {[
        { a: 2.34, r: 18.0, y: 6.2 },
        { a: 2.69, r: 18.8, y: 7.4 },
      ].map((br, idx) => (
        <group key={`br-${idx}`} position={[Math.cos(br.a) * br.r, br.y, Math.sin(br.a) * br.r]} rotation={[0, -br.a + Math.PI * 0.5, 0]}>
          <mesh>
            <boxGeometry args={[6.8, 0.44, 1.18]} />
            <primitive object={trimMat} attach="material" />
          </mesh>
          {[-0.52, 0.52].map((pz) => (
            <mesh key={`bp-${pz}`} position={[0, 0.44, pz]}>
              <boxGeometry args={[6.8, 0.44, 0.16]} />
              <primitive object={stoneMat} attach="material" />
            </mesh>
          ))}
          <mesh position={[0, -1.6, 0]}>
            <torusGeometry args={[2.8, 0.24, 8, 22, Math.PI]} />
            <primitive object={stoneMat} attach="material" />
          </mesh>
        </group>
      ))}

      {/* Watertight Forma 17f_escher_stair.glb flights (vaulted underside arches, stringers & recessed balustrades) */}
      {flightDefs.map((f, idx) => (
        <group
          key={`escher-flight-${idx}`}
          position={[Math.cos(f.a) * f.r, f.y - 1.6, Math.sin(f.a) * f.r]}
          rotation={[f.rx, -f.a, f.rz]}
        >
          <primitive object={escherClones[idx]} scale={0.96} />
        </group>
      ))}

      {/* Ultra-soft feathered prismatic light mist in open upper-right sky (ZERO hard polygon edges!) */}
      <group ref={prismRef}>
        {prismSpecs.map((p, idx) => (
          <sprite
            key={`prism-${idx}`}
            position={[Math.cos(p.a) * p.r, p.y, Math.sin(p.a) * p.r]}
            scale={[p.sx, p.sy, 1]}
          >
            <spriteMaterial
              map={prismMistTex}
              color={idx % 2 === 0 ? '#A4C2E6' : '#C6CFE2'}
              transparent
              opacity={p.op}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </sprite>
        ))}
      </group>

      {/* Thick rolling slate-indigo chasm cloud banks across LEFT, CENTER, and RIGHT (screenX = -0.8 .. +0.85) */}
      <group ref={mistRef}>
        <mesh position={[0, -0.6, 0]}>
          <cylinderGeometry args={[17.6, 20.4, 7.6, 40, 1, true]} />
          <primitive object={mistBandMat} attach="material" />
        </mesh>
        {[
          { a: 1.56, r: 16.5, y: 1.4, s: [22, 10.5] as [number, number], c: '#546A8A', op: 0.68 },
          { a: 1.88, r: 16.0, y: 2.2, s: [24, 11.2] as [number, number], c: '#607698', op: 0.66 },
          { a: 2.22, r: 16.2, y: 2.6, s: [22, 10.2] as [number, number], c: '#6C83A6', op: 0.62 },
          { a: 2.54, r: 16.6, y: 2.8, s: [22, 10.4] as [number, number], c: '#748BAE', op: 0.60 },
          // Verified right-side lower chasm clouds erasing flat blue horizon under sweeping stair arch
          { a: 2.74, r: 13.8, y: 0.8, s: [24, 11.6] as [number, number], c: '#5B7294', op: 0.72 },
          { a: 2.90, r: 15.6, y: 1.8, s: [26, 12.2] as [number, number], c: '#6C84A8', op: 0.70 },
          { a: 3.06, r: 17.8, y: 2.6, s: [26, 12.4] as [number, number], c: '#7890B2', op: 0.66 },
          { a: 3.22, r: 19.6, y: 1.4, s: [28, 13.0] as [number, number], c: '#566C8E', op: 0.70 },
          { a: 2.86, r: 23.8, y: 5.4, s: [28, 12.8] as [number, number], c: '#687FA2', op: 0.48 },
          { a: 2.40, r: 23.8, y: 5.8, s: [26, 12.0] as [number, number], c: '#62799C', op: 0.44 },
          // Mid-height swirling chasm mist veils weaving between tower keeps
          { a: 2.33, r: 20.4, y: 4.8, s: [16, 8.2] as [number, number], c: '#5B7294', op: 0.36 },
          { a: 2.69, r: 21.0, y: 5.2, s: [18, 9.0] as [number, number], c: '#6A83A8', op: 0.38 },
        ].map((m, i) => (
          <sprite key={`km-${i}`} position={[Math.cos(m.a) * m.r, m.y, Math.sin(m.a) * m.r]} scale={[m.s[0], m.s[1], 1]}>
            <spriteMaterial map={chasmFogTex} color={m.c} transparent opacity={m.op} depthWrite={false} />
          </sprite>
        ))}
      </group>
      <points ref={ashRef} geometry={ashGeo} frustumCulled={false}>
        <pointsMaterial map={lampGlowTex} color="#CBD6E8" size={0.18} transparent opacity={0.28} depthWrite={false} sizeAttenuation />
      </points>
    </CulledFloor>
  );
};

/** 512x512 striated Mediterranean coastal limestone PBR suite (warm buff/ochre strata, dark bedding seams, chalky matte finish) */
function createMediterraneanLimestoneTextures(): {
  albedo: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
} {
  const S = 512;
  const cCanvas = document.createElement('canvas');
  const rCanvas = document.createElement('canvas');
  cCanvas.width = cCanvas.height = rCanvas.width = rCanvas.height = S;
  const cCtx = cCanvas.getContext('2d')!;
  const rCtx = rCanvas.getContext('2d')!;
  const heights = new Float32Array(S * S);

  const hash = (x: number, y: number) => {
    const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
    return s - Math.floor(s);
  };
  const vnoise = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const xf = x - xi;
    const yf = y - yi;
    const u = xf * xf * (3 - 2 * xf);
    const v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi);
    const b = hash(xi + 1, yi);
    const c = hash(xi, yi + 1);
    const d = hash(xi + 1, yi + 1);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };

  const cImg = cCtx.createImageData(S, S);
  const rImg = rCtx.createImageData(S, S);

  for (let y = 0; y < S; y++) {
    const v = y / S;
    for (let x = 0; x < S; x++) {
      const u = x / S;
      // Gently warped horizontal sedimentary bedding planes (natural coastal chalky limestone, zero marker zebra stripes!)
      const warp =
        vnoise(u * 5.0, v * 3.5) * 0.055 +
        vnoise(u * 12.0 + 3.1, v * 7.0 + 1.7) * 0.020;
      const sy = (v + warp) * 14.0;
      const bandA = Math.sin(sy * Math.PI * 2) * 0.5 + 0.5;
      const bandB = Math.sin((sy * 1.9 + 0.8) * Math.PI) * 0.5 + 0.5;
      const seam = Math.pow(Math.max(0, 1 - Math.abs(Math.sin(sy * Math.PI))), 6.0);
      const grit = vnoise(u * 38.0, v * 38.0) * 0.5 + vnoise(u * 82.0 + 7.2, v * 82.0) * 0.5;
      const lichen = Math.max(0, vnoise(u * 9.0 + 4.5, v * 11.0 + 2.2) - 0.52) * 1.2;

      const h = Math.max(0, Math.min(1, 0.54 + bandA * 0.14 + bandB * 0.08 - seam * 0.16 + (grit - 0.5) * 0.18));
      heights[y * S + x] = h;

      // Natural sunlit Mediterranean cream/buff/sandstone limestone strata
      const baseR = 196 + (bandA - 0.5) * 24 + (grit - 0.5) * 18 - lichen * 10;
      const baseG = 186 + (bandA - 0.5) * 22 + (grit - 0.5) * 16 - lichen * 12;
      const baseB = 166 + (bandA - 0.5) * 18 + (grit - 0.5) * 14 - lichen * 16;
      const occ = 1.0 - seam * 0.14;
      const seaWet = v > 0.84 ? 1.0 - ((v - 0.84) / 0.16) * 0.22 : 1.0;

      const idx = (y * S + x) * 4;
      cImg.data[idx] = Math.round(Math.max(40, Math.min(255, baseR * occ * seaWet)));
      cImg.data[idx + 1] = Math.round(Math.max(40, Math.min(255, baseG * occ * seaWet)));
      cImg.data[idx + 2] = Math.round(Math.max(40, Math.min(255, (baseB + seam * 10) * occ * seaWet)));
      cImg.data[idx + 3] = 255;

      const rough = Math.round(Math.max(212, Math.min(252, 232 + seam * 12 + (grit - 0.5) * 16 - (1 - seaWet) * 32)));
      rImg.data[idx] = rImg.data[idx + 1] = rImg.data[idx + 2] = rough;
      rImg.data[idx + 3] = 255;
    }
  }
  cCtx.putImageData(cImg, 0, 0);
  rCtx.putImageData(rImg, 0, 0);
  const nCanvas = createCastleHeightNormalCanvas(heights, S, 2.4);

  const mk = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  };
  return {
    albedo: mk(cCanvas, true),
    normal: mk(nCanvas, false),
    roughness: mk(rCanvas, false),
  };
}

/** Layered, terraced striated Mediterranean limestone headland geometry with crevice AO vertex colors */
function buildStratifiedLimestoneCliffGeo(
  widthX: number,
  heightY: number,
  depthZ: number,
  seed: number
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(0.62, 1.18, 1.0, 28, 14, false);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    const yNorm = pos.getY(i) + 0.5; // 0 = base, 1 = plateau cap
    let z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const ang = Math.atan2(z, x);

    // Subtle natural coastal erosion terraces (zero harsh pancake zebra steps!)
    const strataFreq = 4.2;
    const strataWave = Math.sin(yNorm * strataFreq * Math.PI * 2 + seed) * 0.055;
    const ledgeStep = Math.floor(yNorm * 4.0) / 4.0;
    const shelfOut = Math.sin((yNorm - ledgeStep) * 4.0 * Math.PI) * 0.032;
    // Angular vertical rock fracture planes
    const crag =
      Math.cos(ang * 5.0 + seed * 1.7) * 0.14 +
      Math.sin(ang * 9.0 - yNorm * 4.2 + seed) * 0.08 +
      Math.cos(ang * 13.0 + yNorm * 7.0) * 0.04;
    const slopeTop = yNorm > 0.85 ? (x * 0.18 + z * 0.08) : 0;

    if (r > 0.02) {
      const radialMul = 1.0 + strataWave + shelfOut + crag * (1.0 - yNorm * 0.25);
      x *= radialMul;
      z *= radialMul;
    }

    pos.setXYZ(i, x * widthX, yNorm * heightY + slopeTop, z * depthZ);

    // Subtle limestone AO & sunlit crown tint
    const ledgeShade = 0.89 + 0.11 * (Math.sin(yNorm * strataFreq * Math.PI * 2 + seed) * 0.5 + 0.5);
    const topSun = yNorm > 0.88 ? 1.06 : 0.82 + yNorm * 0.22;
    const seaDark = yNorm < 0.18 ? 0.68 + (yNorm / 0.18) * 0.32 : 1.0;
    const shade = Math.max(0.38, Math.min(1.12, ledgeShade * topSun * seaDark));
    tmpCol.setRGB(shade * 1.02, shade * 0.99, shade * 0.93);
    cols[i * 3] = tmpCol.r;
    cols[i * 3 + 1] = tmpCol.g;
    cols[i * 3 + 2] = tmpCol.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return applyWorldBoxUVs(geo, 0.24);
}

/** Animated shimmering Mediterranean noon sea with glittering sun-path sparkles & seamless horizon haze blend */
function createMediterraneanNoonSeaMaterial(sunDir: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uEnvCube: { value: null },
      uHasEnv: { value: 0.0 },
      uSunDir: { value: sunDir.clone().normalize() },
      uDeep: { value: new THREE.Color('#0B3B72') },
      uMid: { value: new THREE.Color('#1964A4') },
      uCrest: { value: new THREE.Color('#3B92C4') },
      uHorizon: { value: new THREE.Color('#9EC7E6') },
      uSunCol: { value: new THREE.Color('#FFF5D6') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform samplerCube uEnvCube;
      uniform float uHasEnv;
      uniform vec3 uSunDir;
      uniform vec3 uDeep;
      uniform vec3 uMid;
      uniform vec3 uCrest;
      uniform vec3 uHorizon;
      uniform vec3 uSunCol;
      varying vec3 vWorldPos;

      ${LOCAL_REFLECTION_GLSL}

      float sWave(vec2 p, float t) {
        float w = 0.0;
        w += sin(dot(p, vec2(0.42, 0.26)) + t * 1.15) * 0.34;
        w += sin(dot(p, vec2(-0.28, 0.52)) + t * 1.48) * 0.26;
        w += sin(dot(p, vec2(0.76, -0.58)) + t * 2.15) * 0.14;
        w += cos(dot(p, vec2(-0.92, -0.44)) + t * 2.65) * 0.10;
        w += sin(dot(p, vec2(1.48, 1.12)) + t * 3.45) * 0.05;
        return w;
      }

      float sHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float sNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x),
          mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }

      void main() {
        vec2 p = vWorldPos.xz;
        float eps = 0.16;
        float h0 = sWave(p, uTime);
        float hx = sWave(p + vec2(eps, 0.0), uTime);
        float hz = sWave(p + vec2(0.0, eps), uTime);
        // Organic capillary domain-warped ripple perturbation (zero repeating dot grids!)
        float cn = sNoise(p * 1.4 + vec2(uTime * 0.55, -uTime * 0.38));
        float cn2 = sNoise(mat2(0.8, -0.6, 0.6, 0.8) * (p * 3.1) - vec2(uTime * 0.72, uTime * 0.44));
        vec3 n = normalize(vec3(-(hx - h0) * 0.92 + (cn - 0.5) * 0.14, 1.0, -(hz - h0) * 0.92 + (cn2 - 0.5) * 0.14));

        vec3 V = normalize(cameraPosition - vWorldPos);
        float ndv = clamp(dot(n, V), 0.0, 1.0);
        float fresnel = pow(1.0 - ndv, 3.2);

        // Rich Mediterranean depth & slope color ramp
        float crestMask = smoothstep(-0.35, 0.55, h0);
        vec3 waterCol = mix(uDeep, uMid, crestMask);
        waterCol = mix(waterCol, uCrest, smoothstep(0.32, 0.85, h0) * 0.65);

        // Local cube-probe + sky Fresnel reflection
        vec3 reflDir = reflect(-V, n);
        vec3 envRefl = sampleLocalReflection(
          uEnvCube,
          uHasEnv,
          reflDir,
          uHorizon * 0.94,
          vec3(0.24, 0.54, 0.84),
          vec3(1.0, 0.99, 0.96)
        );
        waterCol = mix(waterCol, envRefl, fresnel * 0.68);

        // Organic sunlit wave-crest sparkle along noon sun path (NO Cartesian sin*cos polka-dot grid!)
        vec3 H = normalize(uSunDir + V);
        float specBroad = pow(max(dot(n, H), 0.0), 42.0) * 0.36;
        float specSharp = pow(max(dot(n, H), 0.0), 220.0) * 1.15;
        float organicGlint = smoothstep(0.76, 0.96, sNoise(p * 2.8 + vec2(uTime * 0.85, cn * 2.6)))
                           * smoothstep(0.55, 0.92, cn2);
        float sunPath = pow(max(dot(normalize(vec3(V.x, -0.05, V.z)), normalize(vec3(-uSunDir.x, -0.05, -uSunDir.z))), 0.0), 8.0);
        waterCol += uSunCol * (specBroad + specSharp + organicGlint * sunPath * 0.58);

        // Smooth atmospheric coastal horizon shimmer erasing the razor-sharp dark edge
        float dist = length(p);
        float haze = smoothstep(26.0, 74.0, dist);
        waterCol = mix(waterCol, uHorizon, haze * 0.88);

        gl_FragColor = vec4(waterCol, 1.0);
      }
    `,
    side: THREE.FrontSide,
  });
}

/** 18F · 加缪 · 荒诞灯塔 (Golden Mediterranean noon sun, sparkling azure sea, layered limestone headland w/ Sisyphus boulder, lighthouse w/ Fresnel beam) */
export const Floor18CamusLighthouse: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const limestonePBR = useMemo(() => createMediterraneanLimestoneTextures(), []);
  const noonBeamMat = useMemo(() => createVolumetricBeamMaterial('#FFF4CC', 0.055, 2.6), []);
  const sunGlow = useMemo(() => createSoftGlowTexture('#FFFCF0', '#FFD87E'), []);
  const foamTex = useMemo(() => createSeaFoamRingTexture(), []);
  const beamRef = useRef<THREE.Group>(null);
  const lhA = 2.68;
  const rockA = 2.24;

  const sunDir = useMemo(
    () => new THREE.Vector3(Math.cos(2.54) * 44, 15.8, Math.sin(2.54) * 44).normalize(),
    []
  );
  const seaMat = useMemo(() => createMediterraneanNoonSeaMaterial(sunDir), [sunDir]);
  const seaMeshRef = useRef<THREE.Mesh>(null);
  useLocalReflectionProbe({
    floorIdx: 17,
    localPosition: [0, 3.2, 0],
    targetMaterial: seaMat,
    hideDuringCaptureRef: seaMeshRef,
    settleFrames: 8,
  });
  const horizonShimmerMat = useMemo(() => buildFeatheredMistBandMaterial('#B8D8EE', 0.28), []);

  const cliffGeoMain = useMemo(() => buildStratifiedLimestoneCliffGeo(4.2, 7.6, 3.6, 1.1), []);
  const cliffGeoLeft = useMemo(() => buildStratifiedLimestoneCliffGeo(3.4, 5.8, 3.0, 3.7), []);
  const cliffGeoRight = useMemo(() => buildStratifiedLimestoneCliffGeo(2.9, 4.9, 2.7, 5.9), []);
  // High-detail smooth-shaded limestone Sisyphus boulder (indexed SphereGeometry guarantees true smooth vertex normals!)
  const sisyphusGeo = useMemo(() => {
    const g = new THREE.SphereGeometry(1.12, 40, 30);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const n =
        1.0 +
        0.10 * Math.sin(x * 2.6 + y * 2.0) * Math.cos(z * 2.4 - x * 1.3) +
        0.045 * Math.sin(y * 4.8 + z * 4.2) +
        0.025 * Math.cos(x * 6.5 - y * 5.8);
      pos.setXYZ(i, x * n * 1.16, y * n * 0.90, z * n * 1.04);
    }
    g.computeVertexNormals();
    return g;
  }, []);
  const cliffMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: limestonePBR.albedo,
        normalMap: pbr.concreteWallNormal,
        normalScale: new THREE.Vector2(0.56, 0.56),
        roughnessMap: pbr.concreteWallRoughness,
        vertexColors: true,
        color: '#E6DCCA',
        roughness: 0.96,
        metalness: 0.01,
      }),
    [limestonePBR, pbr]
  );

  useDispose([
    noonBeamMat,
    seaMat,
    horizonShimmerMat,
    limestonePBR.albedo,
    limestonePBR.normal,
    limestonePBR.roughness,
    cliffGeoMain,
    cliffGeoLeft,
    cliffGeoRight,
    sisyphusGeo,
    cliffMat,
  ]);

  useFrame((state, delta) => {
    if (!isFloorNear(17, 0.85)) return;
    const t = state.clock.elapsedTime;
    seaMat.uniforms.uTime.value = t;
    horizonShimmerMat.uniforms.uTime.value = t;
    if (beamRef.current) {
      beamRef.current.rotation.y += Math.min(delta, 0.05) * 0.35;
    }
  });

  // Sisyphus boulder firmly seated on striated headland slope + Mediterranean olive maquis shrubs tucked into ledges
  const { sisyphusBoulder, talusRocks, oliveShrubs } = useMemo(() => {
    const boulder: NatureInstanceTransform[] = [
      { position: [Math.cos(rockA - 0.02) * 16.0, 4.25, Math.sin(rockA - 0.02) * 16.0], height: 2.05, scaleXZ: 1.08, rotationY: 1.2 },
    ];
    const talus: NatureInstanceTransform[] = [
      { position: [Math.cos(rockA - 0.17) * 15.2, -2.3, Math.sin(rockA - 0.17) * 15.2], height: 1.85, scaleXZ: 1.35, rotationY: 0.9 },
      { position: [Math.cos(rockA + 0.16) * 15.6, -2.3, Math.sin(rockA + 0.16) * 15.6], height: 1.65, scaleXZ: 1.25, rotationY: 2.4 },
    ];
    const shrubs: NatureInstanceTransform[] = [
      { position: [Math.cos(rockA - 0.14) * 16.1, 2.35, Math.sin(rockA - 0.14) * 16.1], height: 1.15, scaleXZ: 1.18, rotationY: 0.3 },
      { position: [Math.cos(rockA + 0.09) * 15.9, 3.05, Math.sin(rockA + 0.09) * 15.9], height: 1.05, scaleXZ: 1.22, rotationY: 1.8 },
      { position: [Math.cos(rockA + 0.18) * 17.0, 1.85, Math.sin(rockA + 0.18) * 17.0], height: 0.95, scaleXZ: 1.15, rotationY: 2.6 },
    ];
    return { sisyphusBoulder: boulder, talusRocks: talus, oliveShrubs: shrubs };
  }, []);

  return (
    <CulledFloor floorIdx={17}>
      {/* Sparkling animated Mediterranean noon sea with local reflections & atmospheric horizon haze blend */}
      <mesh ref={seaMeshRef} position={[0, -2.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 78, 56, 8]} />
        <primitive object={seaMat} attach="material" />
      </mesh>
      {/* Subtle atmospheric heat-shimmer mist veil resting along distant horizon */}
      <mesh position={[0, 1.2, 0]}>
        <cylinderGeometry args={[68, 68, 6.8, 40, 1, true]} />
        <primitive object={horizonShimmerMat} attach="material" />
      </mesh>
      {/* Multi-layered atmospheric Mediterranean noon sun flare */}
      <group position={[Math.cos(2.54) * 44, 15.8, Math.sin(2.54) * 44]}>
        <sprite scale={[24.0, 24.0, 1]}>
          <spriteMaterial map={sunGlow} color="#FFE8B2" transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} opacity={0.34} />
        </sprite>
        <sprite scale={[11.2, 11.2, 1]}>
          <spriteMaterial map={sunGlow} color="#FFF6D6" transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} opacity={0.58} />
        </sprite>
        <sprite scale={[4.2, 4.2, 1]}>
          <spriteMaterial map={sunGlow} color="#FFFFFF" transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} opacity={0.78} />
        </sprite>
      </group>

      {/* Masonry white-washed Mediterranean lighthouse with iron gallery, mullions, rotating Fresnel beam & sea-foam ring */}
      <group position={[Math.cos(lhA) * 19.2, -1.6, Math.sin(lhA) * 19.2]}>
        {/* Surf foam lace ring around rocky reef base */}
        <mesh position={[0, -0.52, 0]} rotation={[-Math.PI * 0.5, 0, 0]}>
          <planeGeometry args={[10.8, 10.8]} />
          <meshBasicMaterial map={foamTex} transparent opacity={0.72} depthWrite={false} />
        </mesh>
        <mesh position={[0, 1.8, 0]}>
          <cylinderGeometry args={[3.1, 4.4, 3.8, 16]} />
          <meshStandardMaterial map={limestonePBR.albedo} normalMap={limestonePBR.normal} color="#787A7C" roughness={0.94} />
        </mesh>
        <mesh position={[0, 6.2, 0]}>
          <cylinderGeometry args={[1.38, 1.98, 6.8, 22]} />
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.concreteWallNormal}
            normalScale={new THREE.Vector2(0.42, 0.42)}
            roughnessMap={pbr.concreteWallRoughness}
            color="#EFE6D6"
            roughness={0.90}
          />
        </mesh>
        {/* Crisp cobalt painted masonry accent bands */}
        {[4.5, 6.2, 7.6].map((by, idx) => (
          <mesh key={by} position={[0, by, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
            <torusGeometry args={[idx === 2 ? 1.54 : idx === 1 ? 1.68 : 1.84, 0.095, 8, 24]} />
            <meshStandardMaterial color="#14325B" roughness={0.68} />
          </mesh>
        ))}
        {/* Corbeled dark-navy gallery deck + iron railing */}
        <mesh position={[0, 9.75, 0]}>
          <cylinderGeometry args={[1.76, 1.42, 0.36, 22]} />
          <meshStandardMaterial color="#1A2C46" roughness={0.58} metalness={0.52} />
        </mesh>
        <mesh position={[0, 10.22, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[1.7, 0.04, 8, 28]} />
          <meshStandardMaterial color="#18273E" roughness={0.48} metalness={0.68} />
        </mesh>
        {/* Glazed Fresnel lantern room with 6 vertical brass mullions */}
        <mesh position={[0, 10.6, 0]}>
          <cylinderGeometry args={[0.98, 0.98, 1.35, 16]} />
          <meshStandardMaterial color="#FFF9E0" emissive="#FFDF88" emissiveIntensity={1.65} />
        </mesh>
        {[0, 1, 2, 3, 4, 5].map((m) => {
          const ma = (m / 6) * Math.PI * 2;
          return (
            <mesh key={`mul-${m}`} position={[Math.cos(ma) * 1.01, 10.6, Math.sin(ma) * 1.01]}>
              <boxGeometry args={[0.06, 1.4, 0.06]} />
              <meshStandardMaterial color="#1A2A42" roughness={0.48} metalness={0.68} />
            </mesh>
          );
        })}
        <mesh position={[0, 11.65, 0]}>
          <coneGeometry args={[1.32, 1.05, 16]} />
          <meshStandardMaterial color="#275285" roughness={0.48} metalness={0.38} />
        </mesh>
        <group ref={beamRef} position={[0, 10.6, 0]}>
          <mesh position={[6.8, 0, 0]} rotation={[0, 0, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.55, 2.8, 13.6, 16, 1, true]} />
            <primitive object={noonBeamMat} attach="material" />
          </mesh>
        </group>
      </group>

      {/* Layered striated Mediterranean limestone coastal headland cliff (warm buff sedimentary strata + sharp vertical fractures!) */}
      <group>
        <mesh
          geometry={cliffGeoMain}
          material={cliffMat}
          position={[Math.cos(rockA - 0.02) * 16.4, -2.6, Math.sin(rockA - 0.02) * 16.4]}
          rotation={[0, -rockA + 0.5, 0]}
          receiveShadow
        />
        <mesh
          geometry={cliffGeoLeft}
          material={cliffMat}
          position={[Math.cos(rockA - 0.16) * 17.0, -2.6, Math.sin(rockA - 0.16) * 17.0]}
          rotation={[0, -rockA - 0.8, 0]}
          receiveShadow
        />
        <mesh
          geometry={cliffGeoRight}
          material={cliffMat}
          position={[Math.cos(rockA + 0.14) * 17.2, -2.6, Math.sin(rockA + 0.14) * 17.2]}
          rotation={[0, -rockA + 1.4, 0]}
          receiveShadow
        />
      </group>
      {/* High-detail sculpted limestone Sisyphus boulder firmly seated on the headland crest */}
      <mesh
        geometry={sisyphusGeo}
        position={[sisyphusBoulder[0].position[0], 5.15, sisyphusBoulder[0].position[2]]}
        rotation={[0.24, 1.15, -0.18]}
        receiveShadow
      >
        <meshStandardMaterial
          map={limestonePBR.albedo}
          normalMap={limestonePBR.normal}
          normalScale={new THREE.Vector2(0.42, 0.42)}
          roughnessMap={limestonePBR.roughness}
          flatShading={false}
          color="#AFA392"
          roughness={0.94}
          metalness={0.02}
        />
      </mesh>
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.rock1}
        transforms={talusRocks}
        materialOverride={{ tintAll: '#B5A892', roughness: 0.95 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.bush2}
        transforms={oliveShrubs}
        smoothNormals
        materialOverride={{ tintAll: '#566E4E', roughness: 0.92 }}
      />
      <mesh position={[Math.cos(rockA) * 16.2, -2.14, Math.sin(rockA) * 16.2]} rotation={[-Math.PI * 0.5, 0, 0]}>
        <planeGeometry args={[14.0, 14.0]} />
        <meshBasicMaterial map={foamTex} transparent opacity={0.62} depthWrite={false} />
      </mesh>
    </CulledFloor>
  );
};

/** 19F · 卡尔维诺 · 宇宙奇趣 (Event horizon + 3 ringed crystal moons + silver moon-ladder + stardust ribbons) */
export const Floor19CalvinoCosmicomics: React.FC = () => {
  const lensMat = useMemo(() => createSingularityLensMaterial(), []);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const starTex = useMemo(() => createGlareNodeTexture(), []);
  const moonGlowTex = useMemo(() => createSoftGlowTexture('#FFFDF4', '#B8CAE8'), []);
  const moonsRef = useRef<THREE.Group>(null);

  useDispose([lensMat]);

  useFrame((state) => {
    if (!isFloorNear(18, 0.85)) return;
    const t = state.clock.elapsedTime;
    lensMat.uniforms.uTime.value = t;
    // Gentle libration keeps hero moons & silver ladder framed inside vista!
    if (moonsRef.current) {
      moonsRef.current.rotation.y = Math.sin(t * 0.14) * 0.05;
    }
  });

  return (
    <CulledFloor floorIdx={18}>
      <group position={[-4.2, 4.8, -5.8]} scale={0.72}>
        <mesh>
          <sphereGeometry args={[1.45, 24, 20]} />
          <meshStandardMaterial color="#020306" roughness={0.98} />
        </mesh>
        <mesh rotation={[-Math.PI * 0.34, 0.25, -0.18]}>
          <planeGeometry args={[9.4, 9.4]} />
          <primitive object={lensMat} attach="material" />
        </mesh>
        <mesh rotation={[Math.PI * 0.44, 0.16, 0]}>
          <torusGeometry args={[8.8, 0.085, 10, 56]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} normalMap={pbr.brassNormal} roughnessMap={pbr.brassRoughness} roughness={0.32} metalness={0.88} />
        </mesh>
      </group>

      {/* 3 pearlescent cratered moons (hero large luminous moon behind flanked ringed companions, aligned to 19f_hero_target.png) */}
      <group ref={moonsRef} position={[0, 4.8, 0]}>
        {[
          { a: 2.26, r: 14.6, y: 1.6, s: 1.24, hero: false },
          { a: 2.52, r: 16.4, y: 2.85, s: 2.22, hero: true },
          { a: 2.84, r: 14.6, y: 1.35, s: 1.18, hero: false },
        ].map((m, i) => (
          <group key={i} position={[Math.cos(m.a) * m.r, m.y, Math.sin(m.a) * m.r]}>
            {m.hero && (
              <sprite scale={[9.2, 9.2, 1]}>
                <spriteMaterial map={moonGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.34} />
              </sprite>
            )}
            <mesh>
              <sphereGeometry args={[m.s, 32, 24]} />
              <meshStandardMaterial
                map={pbr.lunarAlbedo}
                normalMap={pbr.basaltNormal}
                normalScale={new THREE.Vector2(0.45, 0.45)}
                color={m.hero ? '#F4F2EA' : '#CFD9EA'}
                emissive={m.hero ? '#A8B2C8' : '#425882'}
                emissiveIntensity={m.hero ? 0.52 : 0.28}
                roughness={m.hero ? 0.72 : 0.62}
              />
            </mesh>
            {!m.hero && (
              <>
                <mesh rotation={[Math.PI * 0.42, 0.25, 0]}>
                  <ringGeometry args={[m.s * 1.32, m.s * 1.72, 48]} />
                  <meshBasicMaterial color="#E6D8B8" transparent opacity={0.30} side={THREE.DoubleSide} depthWrite={false} />
                </mesh>
                <mesh rotation={[Math.PI * 0.42, 0.25, 0]}>
                  <ringGeometry args={[m.s * 1.78, m.s * 2.04, 48]} />
                  <meshBasicMaterial color="#B8CBE6" transparent opacity={0.18} side={THREE.DoubleSide} depthWrite={false} />
                </mesh>
              </>
            )}
          </group>
        ))}

        {/* Poetic silver ladder-to-the-moon leaning cleanly between credenza & right moon */}
        <group position={[Math.cos(2.74) * 13.8, 0.55, Math.sin(2.74) * 13.8]} rotation={[0.06, -2.74 + Math.PI * 0.5, 0.22]}>
          {[-0.28, 0.28].map((lx) => (
            <mesh key={`rail-${lx}`} position={[lx, 1.25, 0]}>
              <cylinderGeometry args={[0.032, 0.036, 4.4, 8]} />
              <meshStandardMaterial color="#F4F8FF" emissive="#B4D4FF" emissiveIntensity={0.78} metalness={0.84} roughness={0.18} />
            </mesh>
          ))}
          {Array.from({ length: 11 }, (_, ri) => (
            <mesh key={`rung-${ri}`} position={[0, -0.5 + ri * 0.36, 0]} rotation={[0, 0, Math.PI * 0.5]}>
              <cylinderGeometry args={[0.024, 0.024, 0.58, 6]} />
              <meshStandardMaterial color="#FFFFFF" emissive="#C4DEFF" emissiveIntensity={0.72} metalness={0.84} roughness={0.2} />
            </mesh>
          ))}
        </group>
      </group>

      {/* Delicate golden & lavender spiraling ribbon arcs dotted with fine pinpoint stardust beads */}
      <mesh position={[0, 2.8, 0]} rotation={[0.42, 0.25, 0.14]}>
        <torusGeometry args={[14.8, 0.024, 8, 96]} />
        <meshBasicMaterial color="#F5D692" transparent opacity={0.44} />
      </mesh>
      <mesh position={[0, 4.6, 0]} rotation={[-0.38, 0.85, -0.22]}>
        <torusGeometry args={[17.2, 0.020, 8, 96]} />
        <meshBasicMaterial color="#C6A8E0" transparent opacity={0.36} />
      </mesh>
      {[2.18, 2.42, 2.66, 2.9, 3.45].map((ba, i) => (
        <sprite key={`bd-${i}`} position={[Math.cos(ba) * 14.8, 4.2 + Math.sin(i * 1.3) * 1.8, Math.sin(ba) * 14.8]} scale={[0.42, 0.42, 1]}>
          <spriteMaterial map={starTex} color={i % 2 === 0 ? '#FFE8A8' : '#DCC4F8'} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.74} />
        </sprite>
      ))}
    </CulledFloor>
  );
};

/** Soft radial ambient occlusion contact-shadow texture that stays visible OUTSIDE the plinth footprint */
function createContactShadowTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const half = S * 0.5;
  const g = ctx.createRadialGradient(half, half, S * 0.10, half, half, half);
  g.addColorStop(0.0, 'rgba(38, 30, 20, 0.78)');
  g.addColorStop(0.46, 'rgba(46, 36, 24, 0.58)');
  g.addColorStop(0.70, 'rgba(62, 50, 34, 0.28)');
  g.addColorStop(1.0, 'rgba(80, 66, 48, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Soft outer-rim AO ring texture hugging stepped cylindrical dais edges */
function createDaisRimAOTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const ctx = c.getContext('2d')!;
  const half = S * 0.5;
  const g = ctx.createRadialGradient(half, half, S * 0.37, half, half, half);
  g.addColorStop(0.0, 'rgba(42, 34, 24, 0.0)');
  g.addColorStop(0.18, 'rgba(42, 34, 24, 0.42)');
  g.addColorStop(0.52, 'rgba(64, 52, 38, 0.16)');
  g.addColorStop(1.0, 'rgba(80, 68, 52, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Restrained golden skylight god-ray shaft visible against bright cream rotunda walls (NormalBlending!) */
function createSanctuarySunShaftMaterial(colorHex: string, opacity: number, fresnelPower = 2.4): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
      uFresnelPower: { value: fresnelPower },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalView = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uFresnelPower;
      varying vec2 vUv;
      varying vec3 vNormalView;
      varying vec3 vViewPos;
      void main() {
        vec3 viewDir = normalize(vViewPos);
        float fresnel = pow(abs(dot(normalize(vNormalView), viewDir)), uFresnelPower);
        // Subtle vertical dust-shaft striations
        float flutes = 0.78 + 0.22 * sin(vUv.x * 37.699 + sin(vUv.x * 12.566) * 0.8);
        float verticalFade = smoothstep(0.02, 0.34, vUv.y) * (1.0 - smoothstep(0.68, 0.99, vUv.y));
        float alpha = fresnel * verticalFade * flutes * uOpacity;
        gl_FragColor = vec4(uColor, clamp(alpha, 0.0, 0.55));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.NormalBlending,
  });
}

/** 20F · 博尔赫斯 · 巴别穹顶 (Borges Infinite Babel Sanctuary Dome — sculptural diagonal sunlit shafts + grounded contact AO) */
export const Floor20BorgesSanctuary: React.FC = () => {
  const domeModel = useEnhancedGLTF(FORMA_MODEL_PATHS.sanctuaryDome);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  useEffect(() => {
    void loadGIProbes();
  }, []);
  const { sanctuaryDomeClone, sanctuaryDomeCustomMats } = useMemo(() => {
    const clone = domeModel.clone(true);
    const created: THREE.Material[] = [];
    clone.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const geo = obj.geometry;
      if (geo && !geo.getAttribute('uv1') && geo.getAttribute('uv')) {
        geo.setAttribute('uv1', geo.getAttribute('uv').clone());
      }
      const src = obj.material as THREE.MeshStandardMaterial;
      if (!src || !src.isMeshStandardMaterial) return;
      const name = (src.name || obj.name || '').toLowerCase();
      if (name.includes('brass') || name.includes('gold') || name.includes('ring')) return;
      const mat = src.clone();
      mat.normalMap = pbr.travertineNormal;
      // Gentle normalScale & AO softens cylinder UV wrap seam on central lectern pedestal
      mat.normalScale = new THREE.Vector2(0.18, 0.18);
      mat.aoMap = pbr.travertineAO;
      mat.aoMapIntensity = 0.45;
      injectSanctuaryGIShader(mat, {
        aoStrength: 0.44,
        giStrength: 0.34,
        floorBaseY: 199.5,
        cacheKey: 'borges-dome-gi-v1',
      });
      created.push(mat);
      obj.material = mat;
    });
    return { sanctuaryDomeClone: clone, sanctuaryDomeCustomMats: created };
  }, [domeModel, pbr]);
  const archStoneMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      map: pbr.travertineAlbedo,
      normalMap: pbr.graniteTileNormal,
      normalScale: new THREE.Vector2(0.36, 0.36),
      aoMap: pbr.travertineAO,
      aoMapIntensity: 0.65,
      color: '#EFEAE0',
      roughness: 0.88,
    });
    injectSanctuaryGIShader(mat, { aoStrength: 0.48, giStrength: 0.32, floorBaseY: 199.5, cacheKey: 'borges-arch-gi' });
    return mat;
  }, [pbr]);
  const cofferMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      normalMap: pbr.plasterNormal,
      normalScale: new THREE.Vector2(0.24, 0.24),
      aoMap: pbr.travertineAO,
      aoMapIntensity: 0.58,
      color: '#FFFFFF',
      vertexColors: true,
      roughness: 0.90,
    });
    injectSanctuaryGIShader(mat, { aoStrength: 0.46, giStrength: 0.36, floorBaseY: 199.5, cacheKey: 'borges-coffer-gi' });
    return mat;
  }, [pbr]);
  // Warm honey-gold diagonal sun shafts clearly legible against cream rotunda walls
  const shaftMatWarm = useMemo(() => createSanctuarySunShaftMaterial('#EDD08A', 0.36, 2.0), []);
  const shaftMatInner = useMemo(() => createSanctuarySunShaftMaterial('#FFF4D0', 0.42, 1.8), []);
  const coneMatAdd = useMemo(() => createVolumetricBeamMaterial('#FFEFC2', 0.18, 2.1), []);
  const contactShadowTex = useMemo(() => createContactShadowTexture(), []);
  const daisRimAOTex = useMemo(() => createDaisRimAOTexture(), []);
  const sunPoolTex = useMemo(() => createSoftGlowTexture('#FFF7E0', '#F5D692'), []);
  const moteGlowTex = useMemo(() => createSoftGlowTexture('#FFFBF0', '#FFE8C2'), []);
  const moteRef = useRef<THREE.Points>(null);
  const spotTarget = useMemo(() => new THREE.Object3D(), []);
  const slopeAngle = useMemo(() => Math.atan2(0.15, 0.33), []);
  const moteGeo = useMemo(() => {
    const count = 56;
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const r = 0.35 + ((i * 19) % 100) * 0.028;
      arr[i * 3] = 0.85 + Math.cos(a) * r;
      arr[i * 3 + 1] = 1.4 + ((i * 37) % 100) * 0.078;
      arr[i * 3 + 2] = 0.25 + Math.sin(a) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, []);

  useFrame((state) => {
    if (!isFloorNear(19, 0.85)) return;
    if (moteRef.current) {
      const t = state.clock.elapsedTime;
      moteRef.current.position.y = Math.sin(t * 0.32) * 0.22;
      moteRef.current.rotation.y = t * 0.02;
    }
  });

  const instArchRef = useRef<THREE.InstancedMesh>(null);
  const instMullionRef = useRef<THREE.InstancedMesh>(null);
  const instExtColsRef = useRef<THREE.InstancedMesh>(null);
  const instCoffersRef = useRef<THREE.InstancedMesh>(null);
  const instCodexCoverRef = useRef<THREE.InstancedMesh>(null);
  const instCodexPagesRef = useRef<THREE.InstancedMesh>(null);
  const instPlinthAORef = useRef<THREE.InstancedMesh>(null);

  const windowSkyShaderArgs = useMemo(
    () => ({
      uniforms: {
        uBottom: { value: new THREE.Color('#FFF0D4') },
        uMid: { value: new THREE.Color('#FFF8EC') },
        uTop: { value: new THREE.Color('#DAE8F6') },
      },
      vertexShader: /* glsl */ `
        varying float vY;
        void main() {
          vY = uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uBottom;
        uniform vec3 uMid;
        uniform vec3 uTop;
        varying float vY;
        void main() {
          vec3 col = mix(mix(uBottom, uMid, smoothstep(0.02, 0.45, vY)), uTop, smoothstep(0.45, 0.96, vY));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      fog: false,
    }),
    []
  );

  const {
    archSurroundGeo,
    windowMullionGeo,
    extEntablatureGeo,
    extVerandaGeo,
    cofferFrameGeo,
    coverWingGeo,
    openPagesGeo,
    instCodexCoverGeo,
    instCodexPagesGeo,
  } = useMemo(() => {
    const cleanNonIdx = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

    const archOuter = new THREE.Shape();
    archOuter.moveTo(-0.78, 0);
    archOuter.lineTo(0.78, 0);
    archOuter.lineTo(0.78, 1.56);
    archOuter.absarc(0, 1.56, 0.78, 0, Math.PI, false);
    archOuter.closePath();
    const archHole = new THREE.Path();
    archHole.moveTo(-0.64, 0.02);
    archHole.lineTo(-0.64, 1.56);
    archHole.absarc(0, 1.56, 0.64, Math.PI, 0, true);
    archHole.lineTo(0.64, 0.02);
    archHole.closePath();
    archOuter.holes.push(archHole);
    const aSurroundGeo = new THREE.ExtrudeGeometry(archOuter, {
      depth: 0.22,
      curveSegments: 18,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 1,
    });
    aSurroundGeo.translate(0, 0, -0.11);

    const mParts: THREE.BufferGeometry[] = [
      cleanNonIdx(new THREE.BoxGeometry(0.024, 2.18, 0.026).translate(0, 1.11, 0)),
      cleanNonIdx(new THREE.BoxGeometry(1.28, 0.026, 0.028).translate(0, 1.56, 0)),
      cleanNonIdx(new THREE.BoxGeometry(1.28, 0.022, 0.024).translate(0, 0.8, 0)),
    ];
    for (const mx of [-0.32, 0.32]) {
      mParts.push(cleanNonIdx(new THREE.BoxGeometry(0.022, 1.98, 0.024).translate(mx, 1.0, 0)));
    }
    const wMullionGeo = mergeGeometries(mParts)!;
    mParts.forEach((p) => p.dispose());

    const paintGeo = (g: THREE.BufferGeometry, hex: string) => {
      const ni = cleanNonIdx(g);
      const col = new THREE.Color(hex);
      const arr = new Float32Array(ni.attributes.position.count * 3);
      for (let i = 0; i < ni.attributes.position.count; i++) {
        arr[i * 3] = col.r;
        arr[i * 3 + 1] = col.g;
        arr[i * 3 + 2] = col.b;
      }
      ni.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return ni;
    };
    const cofOuter = new THREE.Shape();
    cofOuter.moveTo(-0.88, -0.58);
    cofOuter.lineTo(0.88, -0.58);
    cofOuter.lineTo(0.88, 0.58);
    cofOuter.lineTo(-0.88, 0.58);
    cofOuter.closePath();
    const cofHole = new THREE.Path();
    cofHole.moveTo(-0.66, -0.38);
    cofHole.lineTo(-0.66, 0.38);
    cofHole.lineTo(0.66, 0.38);
    cofHole.lineTo(0.66, -0.38);
    cofHole.closePath();
    cofOuter.holes.push(cofHole);
    const outerRim = new THREE.ExtrudeGeometry(cofOuter, {
      depth: 0.056,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.016,
      bevelSegments: 1,
    });
    outerRim.translate(0, 0, -0.028);

    const cofInner = new THREE.Shape();
    cofInner.moveTo(-0.67, -0.39);
    cofInner.lineTo(0.67, -0.39);
    cofInner.lineTo(0.67, 0.39);
    cofInner.lineTo(-0.67, 0.39);
    cofInner.closePath();
    const cofInnerHole = new THREE.Path();
    cofInnerHole.moveTo(-0.5, -0.25);
    cofInnerHole.lineTo(-0.5, 0.25);
    cofInnerHole.lineTo(0.5, 0.25);
    cofInnerHole.lineTo(0.5, -0.25);
    cofInnerHole.closePath();
    cofInner.holes.push(cofInnerHole);
    const innerStep = new THREE.ExtrudeGeometry(cofInner, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.01,
      bevelSegments: 1,
    });
    innerStep.translate(0, 0, -0.024);

    const recessBack = new THREE.BoxGeometry(1.06, 0.54, 0.01);
    recessBack.translate(0, 0, -0.02);
    const outerPaint = paintGeo(outerRim, '#ECE5D8');
    const innerPaint = paintGeo(innerStep, '#9E917C');
    const backPaint = paintGeo(recessBack, '#6E6252');
    const cFrameGeo = mergeGeometries([outerPaint, innerPaint, backPaint])!;
    outerPaint.dispose();
    innerPaint.dispose();
    backPaint.dispose();

    const ensureUV1 = (g: THREE.BufferGeometry) => {
      if (!g.getAttribute('uv1') && g.getAttribute('uv')) {
        g.setAttribute('uv1', g.getAttribute('uv').clone());
      }
      return g;
    };
    return {
      archSurroundGeo: ensureUV1(aSurroundGeo),
      windowMullionGeo: wMullionGeo,
      extEntablatureGeo: ensureUV1(buildCleanRingSlabGeometry(10.85, 11.75, 0.42, 0.04, 0, Math.PI * 2, 40, 0.14)),
      extVerandaGeo: ensureUV1(buildCleanRingSlabGeometry(10.45, 12.15, 0.38, 0.03, 0, Math.PI * 2, 40, 0.12)),
      cofferFrameGeo: ensureUV1(cFrameGeo),
      coverWingGeo: new THREE.BoxGeometry(0.284, 0.014, 0.208),
      openPagesGeo: new THREE.BoxGeometry(0.252, 0.028, 0.36),
      instCodexCoverGeo: new THREE.BoxGeometry(0.27, 0.048, 0.34),
      instCodexPagesGeo: new THREE.BoxGeometry(0.24, 0.03, 0.31),
    };
  }, []);

  useDispose([
    shaftMatWarm,
    shaftMatInner,
    coneMatAdd,
    contactShadowTex,
    daisRimAOTex,
    archSurroundGeo,
    windowMullionGeo,
    extEntablatureGeo,
    extVerandaGeo,
    cofferFrameGeo,
    coverWingGeo,
    openPagesGeo,
    instCodexCoverGeo,
    instCodexPagesGeo,
    moteGeo,
    archStoneMat,
    cofferMat,
    ...sanctuaryDomeCustomMats,
  ]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (instArchRef.current && instMullionRef.current && instExtColsRef.current) {
      for (let i = 0; i < 16; i++) {
        const ang = ((i + 0.5) / 16) * Math.PI * 2;
        const ax = Math.cos(ang) * 9.86;
        const az = Math.sin(ang) * 9.86;
        dummy.position.set(ax, 1.63, az);
        dummy.rotation.set(0, Math.atan2(-ax, -az), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instArchRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(Math.cos(ang) * 10.05, 1.63, Math.sin(ang) * 10.05);
        dummy.updateMatrix();
        instMullionRef.current.setMatrixAt(i, dummy.matrix);

        const cAng = (i / 16) * Math.PI * 2;
        dummy.position.set(Math.cos(cAng) * 11.25, 2.75, Math.sin(cAng) * 11.25);
        dummy.rotation.set(0, -cAng, 0);
        dummy.updateMatrix();
        instExtColsRef.current.setMatrixAt(i, dummy.matrix);
      }
      instArchRef.current.instanceMatrix.needsUpdate = true;
      instMullionRef.current.instanceMatrix.needsUpdate = true;
      instExtColsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (instCoffersRef.current) {
      const tiers = [
        { r: 9.64, y: 6.13, tilt: 0.24, sx: 1.78, sy: 0.52 },
        { r: 9.02, y: 7.05, tilt: 0.44, sx: 1.62, sy: 0.58 },
        { r: 7.95, y: 7.96, tilt: 0.64, sx: 1.4, sy: 0.62 },
        { r: 5.36, y: 8.78, tilt: 0.78, sx: 0.9, sy: 0.5 },
      ];
      let cIdx = 0;
      for (const tier of tiers) {
        for (let i = 0; i < 16; i++) {
          const ang = ((i + 0.5) / 16) * Math.PI * 2;
          dummy.position.set(Math.cos(ang) * tier.r, tier.y, Math.sin(ang) * tier.r);
          const dir = new THREE.Vector3(-Math.cos(ang) * Math.cos(tier.tilt), -Math.sin(tier.tilt), -Math.sin(ang) * Math.cos(tier.tilt)).normalize();
          const tangent = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).normalize();
          const localUp = new THREE.Vector3().crossVectors(dir, tangent).normalize();
          dummy.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tangent, localUp, dir));
          if (localUp.y < 0) dummy.rotateZ(Math.PI);
          dummy.scale.set(tier.sx, tier.sy, 1);
          dummy.updateMatrix();
          instCoffersRef.current.setMatrixAt(cIdx++, dummy.matrix);
        }
      }
      instCoffersRef.current.instanceMatrix.needsUpdate = true;
    }

    if (instCodexCoverRef.current && instCodexPagesRef.current) {
      const palette = [
        new THREE.Color('#B8AF9E'),
        new THREE.Color('#9A8E7A'),
        new THREE.Color('#7D887E'),
        new THREE.Color('#8B7A6E'),
        new THREE.Color('#C7BBA5'),
      ];
      for (let i = 0; i < 27; i++) {
        const ang = (i / 27) * Math.PI * 2;
        const px = Math.cos(ang) * 5.8;
        const pz = -Math.sin(ang) * 5.8;
        dummy.position.set(px, 1.15, pz);
        dummy.rotation.set(0, ang, slopeAngle * 0.42);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instCodexCoverRef.current.setMatrixAt(i, dummy.matrix);
        instCodexCoverRef.current.setColorAt(i, palette[i % palette.length]);
        instCodexPagesRef.current.setMatrixAt(i, dummy.matrix);

        if (instPlinthAORef.current) {
          // Grounded contact shadow disc right at rotunda_floor top (y = 0.42) under each pedestal
          dummy.position.set(px, 0.428, pz);
          dummy.rotation.set(-Math.PI / 2, 0, 0);
          dummy.scale.set(1.48, 1.48, 1);
          dummy.updateMatrix();
          instPlinthAORef.current.setMatrixAt(i, dummy.matrix);
        }
      }
      instCodexCoverRef.current.instanceMatrix.needsUpdate = true;
      instCodexPagesRef.current.instanceMatrix.needsUpdate = true;
      if (instCodexCoverRef.current.instanceColor) instCodexCoverRef.current.instanceColor.needsUpdate = true;
      if (instPlinthAORef.current) instPlinthAORef.current.instanceMatrix.needsUpdate = true;
    }
  }, [slopeAngle]);

  return (
    <CulledFloor floorIdx={19} minFloorFloat={18.65}>
      <primitive object={spotTarget} position={[-0.25, 0.42, 0]} />
      <spotLight
        position={[2.4, 10.6, 1.2]}
        target={spotTarget}
        intensity={68}
        angle={0.44}
        penumbra={0.58}
        distance={30}
        decay={1.25}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.00018}
        shadow-normalBias={0.028}
        color="#FFE4B4"
      />
      <pointLight position={[0, 2.0, 0]} intensity={1.9} distance={26} decay={1.5} color="#FFF0D6" />
      <primitive object={sanctuaryDomeClone} />

      {/* Grounded contact AO shadows beneath all 27 perimeter codex plinths (rotunda_floor top = 0.42) */}
      <instancedMesh ref={instPlinthAORef} args={[undefined, undefined, 27]} frustumCulled={false}>
        <planeGeometry args={[1.38, 1.38]} />
        <meshBasicMaterial map={contactShadowTex} transparent opacity={0.82} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
      </instancedMesh>
      {/* Contact AO ring hugging central lectern dais outer rim (r = 2.25 on rotunda_floor y = 0.42) */}
      <mesh position={[0, 0.426, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[5.8, 5.8]} />
        <meshBasicMaterial map={daisRimAOTex} transparent opacity={0.78} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
      </mesh>
      {/* Contact AO disc hugging central lectern pillar base (r = 0.58 on lectern_dais top y = 0.64) */}
      <mesh position={[0, 0.646, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.25, 2.25]} />
        <meshBasicMaterial map={contactShadowTex} transparent opacity={0.82} depthWrite={false} polygonOffset polygonOffsetFactor={-1} />
      </mesh>
      {/* Sculptural warm diagonal sunlit window & oculus pools spilled across the travertine floor */}
      <mesh position={[0.45, 0.429, 0.65]} rotation={[-Math.PI / 2, 0, -0.22]} scale={[1.48, 0.88, 1]}>
        <planeGeometry args={[6.2, 6.2]} />
        <meshBasicMaterial map={sunPoolTex} color="#F2C86E" transparent opacity={0.44} blending={THREE.NormalBlending} depthWrite={false} />
      </mesh>
      <mesh position={[-1.95, 0.429, 2.35]} rotation={[-Math.PI / 2, 0, -0.34]} scale={[1.75, 0.62, 1]}>
        <planeGeometry args={[4.6, 4.6]} />
        <meshBasicMaterial map={sunPoolTex} color="#F4C970" transparent opacity={0.42} blending={THREE.NormalBlending} depthWrite={false} />
      </mesh>
      <mesh position={[2.25, 0.429, 3.65]} rotation={[-Math.PI / 2, 0, -0.36]} scale={[1.85, 0.52, 1]}>
        <planeGeometry args={[4.2, 4.2]} />
        <meshBasicMaterial map={sunPoolTex} color="#F5CE7A" transparent opacity={0.38} blending={THREE.NormalBlending} depthWrite={false} />
      </mesh>
      <mesh position={[4.65, 0.429, 1.85]} rotation={[-Math.PI / 2, 0, -0.38]} scale={[1.55, 0.48, 1]}>
        <planeGeometry args={[3.8, 3.8]} />
        <meshBasicMaterial map={sunPoolTex} color="#F5CE7A" transparent opacity={0.32} blending={THREE.NormalBlending} depthWrite={false} />
      </mesh>

      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[12.5, 12.5, 6.2, 32, 1, true]} />
        <shaderMaterial args={[windowSkyShaderArgs]} />
      </mesh>

      <group position={[0, 1.5, 0.01]} rotation={[0, Math.PI / 2, 0]}>
        <group rotation={[0, 0, 0.27]} scale={1.55}>
          <mesh geometry={coverWingGeo} position={[0, 0.01, -0.108]} rotation={[0.085, 0, 0]}>
            <meshStandardMaterial color="#C9B690" roughness={0.62} />
          </mesh>
          <mesh geometry={coverWingGeo} position={[0, 0.01, 0.108]} rotation={[-0.085, 0, 0]}>
            <meshStandardMaterial color="#C9B690" roughness={0.62} />
          </mesh>
          <mesh geometry={openPagesGeo} position={[0, 0.028, 0]}>
            <meshStandardMaterial map={pbr.printedPageAlbedo} color="#E6DAC2" roughness={0.92} />
          </mesh>
        </group>
      </group>

      <mesh position={[0, 9.18, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.45, 3.35, 64]} />
        <meshBasicMaterial color="#FFF6E5" transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      <instancedMesh ref={instArchRef} args={[archSurroundGeo, archStoneMat, 16]} receiveShadow frustumCulled={false} />
      <instancedMesh ref={instMullionRef} args={[windowMullionGeo, undefined, 16]} frustumCulled={false}>
        <meshStandardMaterial color="#7C7060" roughness={0.52} metalness={0.58} />
      </instancedMesh>
      <instancedMesh ref={instExtColsRef} args={[undefined, undefined, 16]} frustumCulled={false}>
        <cylinderGeometry args={[0.34, 0.42, 4.7, 20]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#EAE3D5" roughness={0.88} />
      </instancedMesh>
      <mesh geometry={extEntablatureGeo} position={[0, 5.35, 0]}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#EFEAE0" roughness={0.88} />
      </mesh>
      <mesh geometry={extVerandaGeo} position={[0, 0.42, 0]}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#E5DDD0" roughness={0.9} />
      </mesh>
      <instancedMesh ref={instCoffersRef} args={[cofferFrameGeo, cofferMat, 64]} receiveShadow frustumCulled={false} />
      {/* Diagonal sunlit skylight shafts clearly visible pouring across rotunda from upper oculus */}
      <group position={[1.4, 5.2, 0.2]} rotation={[0.16, 0, -0.34]}>
        <mesh>
          <cylinderGeometry args={[2.05, 3.65, 9.4, 28, 1, true]} />
          <primitive object={shaftMatWarm} attach="material" />
        </mesh>
        <mesh>
          <cylinderGeometry args={[1.1, 2.15, 9.4, 22, 1, true]} />
          <primitive object={shaftMatInner} attach="material" />
        </mesh>
        <mesh>
          <cylinderGeometry args={[1.45, 2.7, 9.0, 22, 1, true]} />
          <primitive object={coneMatAdd} attach="material" />
        </mesh>
      </group>
      {/* Secondary soft diagonal counter-shaft kissing the right perimeter codex plinths */}
      <group position={[-0.65, 5.55, 0.85]} rotation={[0.08, 0.15, -0.22]}>
        <mesh>
          <cylinderGeometry args={[0.85, 1.85, 8.2, 20, 1, true]} />
          <primitive object={shaftMatWarm} attach="material" />
        </mesh>
      </group>
      <points ref={moteRef} geometry={moteGeo} frustumCulled={false}>
        <pointsMaterial map={moteGlowTex} color="#FFF8E8" size={0.14} transparent opacity={0.46} depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
      </points>
      <instancedMesh ref={instCodexCoverRef} args={[instCodexCoverGeo, undefined, 27]} frustumCulled={false}>
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={instCodexPagesRef} args={[instCodexPagesGeo, undefined, 27]} frustumCulled={false}>
        <meshStandardMaterial color="#F3EDE0" roughness={0.88} />
      </instancedMesh>
    </CulledFloor>
  );
};
