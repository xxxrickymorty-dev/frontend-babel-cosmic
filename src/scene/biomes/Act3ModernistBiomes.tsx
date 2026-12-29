import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { getProceduralPBRSuite } from '../pbrTextures';
import { InstancedNatureGLB, NATURE_MODEL_PATHS, type NatureInstanceTransform } from '../NatureAssets';
import { ParallaxHorizonBand } from '../ParallaxBackdrop';
import {
  createCumulusCloudMaterial,
  createPaperButterflyMaterial,
  createVolumetricBeamMaterial,
} from '../CosmicShaders';
import {
  BRUSHED_BRASS_HEX,
  CulledFloor,
  buildFeatheredMistBandMaterial,
  createClockFaceTexture,
  createMistBandTexture,
  createSoftGlowTexture,
  isFloorNear,
  useDispose,
} from './shared';

let cachedVicBrick: { map: THREE.CanvasTexture; emissiveMap: THREE.CanvasTexture } | null = null;
/** Procedural soot-aged Victorian London brick facade with arched sash windows & gaslight */
function getVictorianBrickTextures() {
  if (cachedVicBrick) return cachedVicBrick;
  const w = 256;
  const h = 512;
  const cCanvas = document.createElement('canvas');
  const eCanvas = document.createElement('canvas');
  cCanvas.width = eCanvas.width = w;
  cCanvas.height = eCanvas.height = h;
  const c = cCanvas.getContext('2d')!;
  const e = eCanvas.getContext('2d')!;

  // Soot-aged warm brown/charcoal brick base
  c.fillStyle = '#4B3E36';
  c.fillRect(0, 0, w, h);
  e.fillStyle = '#000000';
  e.fillRect(0, 0, w, h);

  for (let by = 0; by < h; by += 12) {
    const off = (by / 12) % 2 === 0 ? 0 : 12;
    for (let bx = -12; bx < w; bx += 24) {
      const n = Math.sin(bx * 0.37 + by * 0.91) * 43758.5453;
      const f = n - Math.floor(n);
      c.fillStyle = f > 0.65 ? '#5E4638' : f > 0.3 ? '#463830' : '#3A312D';
      c.fillRect(bx + off + 1, by + 1, 22, 10);
    }
  }

  // Limestone stringcourses & arched sash windows
  const cols = 4;
  const rows = 8;
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    c.fillStyle = '#6A6258';
    c.fillRect(0, r * ch, w, 5);
    for (let col = 0; col < cols; col++) {
      const wx = col * cw + 14;
      const wy = r * ch + 14;
      const ww = cw - 28;
      const wh = ch - 22;
      const seed = Math.sin(r * 21.7 + col * 57.3) * 43758.5453;
      const lit = seed - Math.floor(seed);

      // Stone sill & arch lintel
      c.fillStyle = '#756C60';
      c.fillRect(wx - 3, wy + wh - 2, ww + 6, 5);
      c.fillRect(wx - 2, wy - 4, ww + 4, 4);

      // Dark glass pane
      c.fillStyle = '#1E2228';
      c.beginPath();
      c.moveTo(wx, wy + wh);
      c.lineTo(wx, wy + 8);
      c.quadraticCurveTo(wx + ww * 0.5, wy - 2, wx + ww, wy + 8);
      c.lineTo(wx + ww, wy + wh);
      c.closePath();
      c.fill();

      // Warm gas-lit interior
      if (lit > 0.58) {
        const g = c.createLinearGradient(0, wy, 0, wy + wh);
        g.addColorStop(0, '#FFD488');
        g.addColorStop(1, '#CC7A32');
        c.fillStyle = g;
        c.fill();
        e.fillStyle = lit > 0.78 ? 'rgba(255, 206, 128, 0.92)' : 'rgba(240, 174, 92, 0.58)';
        e.fillRect(wx + 2, wy + 4, ww - 4, wh - 6);
      }

      // Sash mullions
      c.fillStyle = '#26211E';
      c.fillRect(wx + ww * 0.5 - 1, wy + 2, 2, wh - 2);
      c.fillRect(wx, wy + wh * 0.48, ww, 2);
    }
  }

  const mk = (canvas: HTMLCanvasElement) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  };
  cachedVicBrick = { map: mk(cCanvas), emissiveMap: mk(eCanvas) };
  return cachedVicBrick;
}

// ============================================================================
// 12F Private Procedural 3D Builders (Art Deco Towers, Pier, Beacon, Bay)
// ============================================================================

function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (parts.length === 0) {
    const empty = new THREE.BoxGeometry(0.001, 0.001, 0.001);
    const nonIdx = empty.toNonIndexed();
    empty.dispose();
    return nonIdx;
  }
  const normalized: THREE.BufferGeometry[] = [];
  for (const src of parts) {
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.getAttribute('normal')) g.computeVertexNormals();
    if (!g.getAttribute('uv')) {
      const count = g.getAttribute('position').count;
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    for (const key of Object.keys(g.attributes)) {
      if (key !== 'position' && key !== 'normal' && key !== 'uv') {
        g.deleteAttribute(key);
      }
    }
    normalized.push(g);
    src.dispose();
  }
  const merged = mergeGeometries(normalized, false);
  for (const g of normalized) g.dispose();
  if (!merged) {
    throw new Error('Failed to merge 12F procedural BufferGeometries.');
  }
  return merged;
}

function pushBox(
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
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(x, y, z);
  list.push(g);
}

function pushCyl(
  list: THREE.BufferGeometry[],
  rt: number,
  rb: number,
  h: number,
  seg: number,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0
) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg);
  if (rx !== 0) g.rotateX(rx);
  if (ry !== 0) g.rotateY(ry);
  if (rz !== 0) g.rotateZ(rz);
  g.translate(x, y, z);
  list.push(g);
}

function pushBeamBetween(
  list: THREE.BufferGeometry[],
  a: THREE.Vector3,
  b: THREE.Vector3,
  thicknessX: number,
  thicknessZ: number
) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  if (len < 1e-4) return;
  const g = new THREE.BoxGeometry(thicknessX, len, thicknessZ);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize()
  );
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const mat = new THREE.Matrix4().compose(mid, quat, new THREE.Vector3(1, 1, 1));
  g.applyMatrix4(mat);
  list.push(g);
}

function hash12f(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

interface ArtDecoTowerKit {
  stone: THREE.BufferGeometry;
  frame: THREE.BufferGeometry;
  crown: THREE.BufferGeometry;
  glassDark: THREE.BufferGeometry;
  glassWarm: THREE.BufferGeometry;
  glassAmber: THREE.BufferGeometry;
}

/**
 * Multi-tier Art Deco skyscraper geometry kit with genuine 3D recessed window reveals,
 * vertical fluted pilasters, horizontal spandrel ledges, rooftop parapet walls,
 * 4 distinct setbacks, and terraced Empire/Chrysler crowns (zero flat sticker windows, zero pyramid cones).
 */
function buildArtDecoTowerKit(variant: 'empire' | 'chrysler'): ArtDecoTowerKit {
  const stone: THREE.BufferGeometry[] = [];
  const frame: THREE.BufferGeometry[] = [];
  const crown: THREE.BufferGeometry[] = [];
  const glassDark: THREE.BufferGeometry[] = [];
  const glassWarm: THREE.BufferGeometry[] = [];
  const glassAmber: THREE.BufferGeometry[] = [];
  const seedBase = variant === 'empire' ? 11 : 47;

  // Helper to build a single setback tier with recessed 3D window bays, mullions, pilasters, cornice & parapet
  const addSetbackTier = (
    yBottom: number,
    yTop: number,
    width: number,
    bays: number,
    rows: number,
    tierIdx: number,
    addCornerFins: boolean
  ) => {
    const h = yTop - yBottom;
    const half = width * 0.5;
    const recessDepth = Math.min(0.068, width * 0.095);
    const coreW = width - recessDepth * 2.0;

    // Inner structural masonry core (sits behind the window glass planes)
    pushBox(stone, coreW, h, coreW, 0, yBottom + h * 0.5, 0);

    const bayW = (width * 0.88) / bays;
    const pilasterW = bayW * 0.24;
    const pilasterDepth = recessDepth * 1.15;
    const rowH = h / rows;
    const spandrelH = Math.min(rowH * 0.28, 0.24);
    const glassH = rowH - spandrelH;
    const cornerW = Math.max(0.055, width * 0.09);

    // 4 heavy stepped corner piers anchoring the vertical silhouette
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        pushBox(
          stone,
          cornerW,
          h + 0.08,
          cornerW,
          sx * (half - cornerW * 0.36),
          yBottom + h * 0.5,
          sz * (half - cornerW * 0.36)
        );
        if (addCornerFins) {
          // Stepped Art Deco corner pinnacle fin rising above parapet
          pushBox(
            crown,
            cornerW * 0.62,
            0.34,
            cornerW * 0.62,
            sx * (half - cornerW * 0.36),
            yTop + 0.22,
            sz * (half - cornerW * 0.36)
          );
        }
      }
    }

    // Build all 4 facades with true 3D protruding pilasters, recessed frames & interior glass
    for (let f = 0; f < 4; f++) {
      const ang = (f * Math.PI) / 2;
      const cos = Math.cos(ang);
      const sin = Math.sin(ang);
      // Local facade coordinates: outward normal = (sin, 0, cos), tangent = (cos, 0, -sin)
      const toWorld = (u: number, v: number, nOff: number): [number, number, number] => [
        sin * nOff + cos * u,
        v,
        cos * nOff - sin * u,
      ];
      const ry = ang;

      // Vertical fluted pilasters separating window bays
      for (let b = 0; b <= bays; b++) {
        const u = -width * 0.44 + b * bayW;
        const [px, py, pz] = toWorld(u, yBottom + h * 0.5, half - pilasterDepth * 0.32);
        pushBox(stone, pilasterW, h + 0.02, pilasterDepth * 1.1, px, py, pz, 0, ry, 0);
        // Outer raised fluting rib for crisp moonlight highlight line
        const [rx, ryP, rz] = toWorld(u, yBottom + h * 0.5, half + 0.012);
        pushBox(
          tierIdx >= 2 ? crown : stone,
          pilasterW * 0.42,
          h,
          0.028,
          rx,
          ryP,
          rz,
          0,
          ry,
          0
        );
      }

      // Horizontal spandrel ledges + sills + recessed window bays
      for (let r = 0; r < rows; r++) {
        const rBot = yBottom + r * rowH;
        const spY = rBot + spandrelH * 0.5;
        const [sx, sy, sz] = toWorld(0, spY, half - recessDepth * 0.45);
        pushBox(stone, width * 0.9, spandrelH, recessDepth * 0.95, sx, sy, sz, 0, ry, 0);

        // Projecting stone sill beneath each window row
        const [sillX, sillY, sillZ] = toWorld(0, rBot + spandrelH, half - recessDepth * 0.12);
        pushBox(stone, width * 0.92, 0.036, recessDepth * 0.65, sillX, sillY, sillZ, 0, ry, 0);

        for (let b = 0; b < bays; b++) {
          const u = -width * 0.44 + (b + 0.5) * bayW;
          const winW = Math.max(0.04, bayW - pilasterW);
          const winCenterY = rBot + spandrelH + glassH * 0.5;

          // Recessed window glass pane (deep behind pilasters & mullions!)
          const gOff = half - recessDepth * 0.92;
          const [gx, gy, gz] = toWorld(u, winCenterY, gOff);
          const rnd = hash12f(seedBase + tierIdx * 97 + f * 31 + r * 13 + b * 7);
          const bucket =
            rnd > 0.72 ? glassWarm : rnd > 0.50 ? glassAmber : glassDark;
          pushBox(bucket, winW * 0.96, glassH * 0.96, 0.022, gx, gy, gz, 0, ry, 0);

          // Recessed 3D bronze/iron window mullion frame (proud of glass, behind stone pilasters)
          const fOff = half - recessDepth * 0.52;
          // Center vertical mullion
          const [mx, my, mz] = toWorld(u, winCenterY, fOff);
          pushBox(frame, Math.max(0.014, winW * 0.12), glassH * 0.98, 0.026, mx, my, mz, 0, ry, 0);
          // Mid horizontal transom bar
          const [tx, ty, tz] = toWorld(u, winCenterY + glassH * 0.08, fOff);
          pushBox(frame, winW * 0.98, Math.max(0.016, glassH * 0.09), 0.026, tx, ty, tz, 0, ry, 0);
          // Upper headlintel frame bar
          const [hx, hy, hz] = toWorld(u, rBot + rowH - 0.02, fOff + 0.008);
          pushBox(frame, winW * 1.0, 0.024, 0.032, hx, hy, hz, 0, ry, 0);
        }
      }
    }

    // Projecting stepped rooftop cornice belt-course
    pushBox(stone, width + 0.08, 0.12, width + 0.08, 0, yTop - 0.02, 0);
    pushBox(crown, width + 0.10, 0.045, width + 0.10, 0, yTop + 0.055, 0);

    // Raised hollow rooftop parapet wall + crenellated Art Deco merlons
    const paraH = 0.24;
    const paraT = 0.048;
    const paraHalf = width * 0.5 + 0.01;
    pushBox(stone, width + 0.06, paraH, paraT, 0, yTop + paraH * 0.5 + 0.04, paraHalf);
    pushBox(stone, width + 0.06, paraH, paraT, 0, yTop + paraH * 0.5 + 0.04, -paraHalf);
    pushBox(stone, paraT, paraH, width + 0.06, paraHalf, yTop + paraH * 0.5 + 0.04, 0);
    pushBox(stone, paraT, paraH, width + 0.06, -paraHalf, yTop + paraH * 0.5 + 0.04, 0);

    // Parapet center merlon pediments on all 4 facades
    const merlonW = width * 0.28;
    pushBox(stone, merlonW, 0.14, paraT + 0.02, 0, yTop + paraH + 0.08, paraHalf);
    pushBox(stone, merlonW, 0.14, paraT + 0.02, 0, yTop + paraH + 0.08, -paraHalf);
    pushBox(stone, paraT + 0.02, 0.14, merlonW, paraHalf, yTop + paraH + 0.08, 0);
    pushBox(stone, paraT + 0.02, 0.14, merlonW, -paraHalf, yTop + paraH + 0.08, 0);
  };

  // --- Waterfront Granite Podium Foundation (extends down to y = -4.8 so bases ALWAYS plunge deeply below water) ---
  pushBox(stone, 1.16, 6.2, 1.16, 0, -1.7, 0);
  // Stepped water-table granite plinth ledges just above the waterline
  pushBox(stone, 1.24, 0.22, 1.24, 0, -0.35, 0);
  pushBox(stone, 1.20, 0.28, 1.20, 0, 1.48, 0);
  pushBox(crown, 1.22, 0.05, 1.22, 0, 1.63, 0);
  // Vertical waterfront arcade piers + subtle warm ground-floor lobby slits on the podium
  for (let f = 0; f < 4; f++) {
    const ang = (f * Math.PI) / 2;
    const sin = Math.sin(ang);
    const cos = Math.cos(ang);
    for (let i = -2; i <= 2; i++) {
      const u = i * 0.23;
      pushBox(stone, 0.09, 2.8, 0.09, sin * 0.59 + cos * u, 0.15, cos * 0.59 - sin * u, 0, ang, 0);
    }
    // Recessed warm bronze waterfront colonnade windows near the bay level
    for (let i = -1; i <= 1; i++) {
      const u = i * 0.23 + 0.115;
      pushBox(
        i === 0 ? glassAmber : glassDark,
        0.11,
        0.72,
        0.025,
        sin * 0.57 + cos * u,
        0.48,
        cos * 0.57 - sin * u,
        0,
        ang,
        0
      );
      pushBox(
        frame,
        0.018,
        0.76,
        0.032,
        sin * 0.578 + cos * u,
        0.48,
        cos * 0.578 - sin * u,
        0,
        ang,
        0
      );
    }
  }

  // --- 4 True Stepped Art Deco Tiers ---
  // Tier 1: Main skyscraper shaft (y = 1.6 .. 7.8)
  addSetbackTier(1.6, 7.8, 1.0, 4, 7, 0, true);
  // Tier 2: First major setback (y = 7.8 .. 10.6)
  addSetbackTier(7.8, 10.6, 0.74, 3, 4, 1, true);
  // Tier 3: Second setback (y = 10.6 .. 12.6)
  addSetbackTier(10.6, 12.6, 0.50, 2, 3, 2, false);
  // Tier 4: Third setback / ribbed belfry lantern (y = 12.6 .. 13.75)
  pushBox(stone, 0.34, 1.15, 0.34, 0, 13.175, 0);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      pushBox(crown, 0.05, 1.24, 0.05, sx * 0.16, 13.2, sz * 0.16);
    }
  }
  for (let f = 0; f < 4; f++) {
    const ang = (f * Math.PI) / 2;
    const sin = Math.sin(ang);
    const cos = Math.cos(ang);
    // Warm recessed vertical lancet slits on belfry
    for (const u of [-0.075, 0, 0.075]) {
      pushBox(
        u === 0 ? glassWarm : glassAmber,
        0.042,
        0.78,
        0.025,
        sin * 0.166 + cos * u,
        13.16,
        cos * 0.166 - sin * u,
        0,
        ang,
        0
      );
      pushBox(
        frame,
        0.012,
        0.82,
        0.032,
        sin * 0.172 + cos * u,
        13.16,
        cos * 0.172 - sin * u,
        0,
        ang,
        0
      );
    }
  }
  pushBox(crown, 0.39, 0.07, 0.39, 0, 13.76, 0);

  // --- Tier 5: Sculpted Stepped Art Deco Crown & Spire (NO gold pyramid cone!) ---
  if (variant === 'empire') {
    // Empire State ziggurat stepped crown + ribbed mooring mast + tiered needle spire
    const steps: Array<[number, number, number]> = [
      [0.28, 0.44, 13.78],
      [0.21, 0.42, 14.22],
      [0.145, 0.38, 14.64],
    ];
    for (const [w, sh, yb] of steps) {
      pushBox(stone, w, sh, w, 0, yb + sh * 0.5, 0);
      pushBox(crown, w + 0.035, 0.055, w + 0.035, 0, yb + sh, 0);
      // Thin vertical glowing slits recessed around the mast collar
      for (let f = 0; f < 4; f++) {
        const ang = (f * Math.PI) / 2;
        pushBox(
          glassWarm,
          w * 0.28,
          sh * 0.58,
          0.022,
          Math.sin(ang) * (w * 0.49),
          yb + sh * 0.48,
          Math.cos(ang) * (w * 0.49),
          0,
          ang,
          0
        );
      }
    }
    // Ribbed cylindrical observation mast + stepped rings + needle spire
    pushCyl(crown, 0.075, 0.095, 0.72, 12, 0, 15.38, 0);
    pushCyl(crown, 0.11, 0.11, 0.06, 12, 0, 15.16, 0);
    pushCyl(crown, 0.09, 0.09, 0.05, 12, 0, 15.56, 0);
    pushCyl(glassWarm, 0.078, 0.078, 0.14, 12, 0, 15.38, 0);
    pushCyl(crown, 0.012, 0.048, 1.38, 8, 0, 16.42, 0);
    pushCyl(crown, 0.04, 0.04, 0.06, 8, 0, 15.92, 0);
  } else {
    // Chrysler-inspired terraced Art Deco metallic arch-crown with recessed warm sunburst windows
    const tiers: Array<[number, number, number]> = [
      [0.32, 0.42, 13.78],
      [0.255, 0.40, 14.16],
      [0.195, 0.38, 14.52],
      [0.138, 0.34, 14.86],
    ];
    for (let ti = 0; ti < tiers.length; ti++) {
      const [tw, th, yb] = tiers[ti];
      // Chamfered 8-sided metallic terraced arch shell
      pushCyl(crown, tw * 0.62, tw * 0.74, th, 8, 0, yb + th * 0.5, 0, 0, Math.PI / 8, 0);
      // Horizontal terraced rim rib
      pushCyl(stone, tw * 0.77, tw * 0.77, 0.05, 8, 0, yb + th * 0.94, 0, 0, Math.PI / 8, 0);
      // Protruding chevron ribs & glowing triangular sunburst lancets on 4 cardinal faces
      for (let f = 0; f < 4; f++) {
        const ang = (f * Math.PI) / 2;
        const sin = Math.sin(ang);
        const cos = Math.cos(ang);
        // Sunburst warm window slit peeking beneath each terraced arch
        pushBox(
          glassWarm,
          tw * 0.42,
          th * 0.42,
          0.03,
          sin * (tw * 0.58),
          yb + th * 0.42,
          cos * (tw * 0.58),
          0,
          ang,
          0
        );
        // Vertical crown rib framing the sunburst
        pushBox(
          crown,
          0.025,
          th * 0.95,
          0.04,
          sin * (tw * 0.65),
          yb + th * 0.5,
          cos * (tw * 0.65),
          0,
          ang,
          0
        );
      }
    }
    // Faceted Art Deco tapered stainless needle spire
    pushCyl(crown, 0.042, 0.088, 0.52, 8, 0, 15.46, 0, 0, Math.PI / 8, 0);
    pushCyl(crown, 0.010, 0.036, 1.32, 4, 0, 16.38, 0, 0, Math.PI / 4, 0);
  }

  return {
    stone: mergeParts(stone),
    frame: mergeParts(frame),
    crown: mergeParts(crown),
    glassDark: mergeParts(glassDark),
    glassWarm: mergeParts(glassWarm),
    glassAmber: mergeParts(glassAmber),
  };
}

interface GatsbyPierKit {
  woodLight: THREE.BufferGeometry;
  woodDark: THREE.BufferGeometry;
  iron: THREE.BufferGeometry;
  wetCollars: THREE.BufferGeometry;
  rope: THREE.BufferGeometry;
  brassTrim: THREE.BufferGeometry;
  lanternBronze: THREE.BufferGeometry;
  lanternGlass: THREE.BufferGeometry;
  seawallStone: THREE.BufferGeometry;
  seawallEarth: THREE.BufferGeometry;
}

/**
 * Thick multi-part Gatsby pier with individual gapped timber planks, 2-bay diagonal X-bracing trusses,
 * heavy submerged pilings with wet waterline collars, cast-iron mooring bollards with coiled hemp rope,
 * sculpted granite seawall landing, and an ornate octagonal bronze-mullioned Art Deco beacon lantern.
 */
function buildGatsbyPierKit(): GatsbyPierKit {
  const woodLight: THREE.BufferGeometry[] = [];
  const woodDark: THREE.BufferGeometry[] = [];
  const iron: THREE.BufferGeometry[] = [];
  const wetCollars: THREE.BufferGeometry[] = [];
  const rope: THREE.BufferGeometry[] = [];
  const brassTrim: THREE.BufferGeometry[] = [];
  const lanternBronze: THREE.BufferGeometry[] = [];
  const lanternGlass: THREE.BufferGeometry[] = [];
  const seawallStone: THREE.BufferGeometry[] = [];
  const seawallEarth: THREE.BufferGeometry[] = [];

  const deckTopY = 5.10;
  const plankH = 0.085;
  const plankCenterY = deckTopY - plankH * 0.5;

  // 1. 28 Individual thick timber deck planks with crisp 0.035m physical air gaps!
  const plankCount = 28;
  const zStart = -2.55;
  const pitch = 0.21;
  for (let i = 0; i < plankCount; i++) {
    const pz = zStart + i * pitch;
    const jitterY = (hash12f(i * 19.3) - 0.5) * 0.012;
    const jitterW = (hash12f(i * 7.1) - 0.5) * 0.04;
    const target = i % 3 === 0 ? woodDark : woodLight;
    pushBox(target, 2.38 + jitterW, plankH, 0.172, 0, plankCenterY + jitterY, pz);
    // Subtle dark iron deck spike plates along outer stringers
    if (i % 2 === 0) {
      for (const sx of [-0.94, 0.94]) {
        pushBox(iron, 0.06, 0.016, 0.06, sx, deckTopY + 0.004, pz);
      }
    }
  }

  // Edge bullnose curb beams framing the plank ends
  for (const sx of [-1.18, 1.18]) {
    pushBox(woodDark, 0.10, 0.14, 5.95, sx, deckTopY - 0.02, 0.30);
  }

  // 2. Heavy longitudinal stringers & transverse bent cap beams beneath the planks
  for (const sx of [-0.94, 0, 0.94]) {
    pushBox(woodDark, 0.16, 0.26, 6.08, sx, deckTopY - plankH - 0.13, 0.30);
  }
  const bentZs = [-2.28, -0.48, 1.32, 3.12];
  for (const bz of bentZs) {
    pushBox(woodDark, 2.54, 0.24, 0.26, 0, deckTopY - plankH - 0.38, bz);
    // Heavy wrought-iron tie-straps wrapping cap-beam to pilings
    for (const px of [-0.98, 0.98]) {
      pushBox(iron, 0.34, 0.28, 0.30, px, deckTopY - plankH - 0.38, bz);
    }
  }

  // 3. Heavy timber pilings plunging 3.6m BELOW water (y = -1.6m -> bottom -5.2m)
  const capBottomY = deckTopY - plankH - 0.50; // ~4.52
  const pileBotY = -5.2;
  const pileH = capBottomY - pileBotY;
  const pileMidY = (capBottomY + pileBotY) * 0.5;
  const midLedgerY = 1.92;
  const lowLedgerY = -0.52;

  for (let bi = 0; bi < bentZs.length; bi++) {
    const bz = bentZs[bi];
    for (const px of [-0.98, 0.98]) {
      pushCyl(woodDark, 0.155, 0.175, pileH, 10, px, pileMidY, bz);
      // Glossy dark wet waterline collar wrapping piling where bay waves lap it
      pushCyl(wetCollars, 0.184, 0.188, 1.15, 10, px, -1.55, bz);
      // Iron band rings at ledger connections
      pushCyl(iron, 0.18, 0.18, 0.08, 10, px, midLedgerY, bz);
      pushCyl(iron, 0.18, 0.18, 0.08, 10, px, lowLedgerY, bz);
    }

    // Transverse horizontal waler tie beams at two stories
    pushBox(woodLight, 2.34, 0.15, 0.13, 0, midLedgerY, bz + 0.19);
    pushBox(woodLight, 2.34, 0.15, 0.13, 0, lowLedgerY, bz + 0.19);

    // Transverse 3D diagonal X-bracing trusses (upper & lower bays)
    pushBeamBetween(
      woodLight,
      new THREE.Vector3(-0.96, capBottomY - 0.08, bz + 0.18),
      new THREE.Vector3(0.96, midLedgerY + 0.04, bz + 0.18),
      0.11,
      0.12
    );
    pushBeamBetween(
      woodLight,
      new THREE.Vector3(0.96, capBottomY - 0.08, bz - 0.18),
      new THREE.Vector3(-0.96, midLedgerY + 0.04, bz - 0.18),
      0.11,
      0.12
    );
    pushBeamBetween(
      woodLight,
      new THREE.Vector3(-0.96, midLedgerY - 0.06, bz + 0.18),
      new THREE.Vector3(0.96, lowLedgerY + 0.04, bz + 0.18),
      0.11,
      0.12
    );
    pushBeamBetween(
      woodLight,
      new THREE.Vector3(0.96, midLedgerY - 0.06, bz - 0.18),
      new THREE.Vector3(-0.96, lowLedgerY + 0.04, bz - 0.18),
      0.11,
      0.12
    );
    // Iron center gusset bolt plates where X-braces cross
    pushBox(iron, 0.18, 0.18, 0.44, 0, (capBottomY + midLedgerY) * 0.5, bz);
    pushBox(iron, 0.18, 0.18, 0.44, 0, (midLedgerY + lowLedgerY) * 0.5, bz);

    // Longitudinal outer stringer walers & diagonal X-braces between bents
    if (bi < bentZs.length - 1) {
      const bzNext = bentZs[bi + 1];
      const zMid = (bz + bzNext) * 0.5;
      const spanZ = bzNext - bz;
      for (const px of [-0.98, 0.98]) {
        const outX = px + Math.sign(px) * 0.19;
        pushBox(woodDark, 0.11, 0.15, spanZ + 0.25, outX, midLedgerY, zMid);
        pushBox(woodDark, 0.11, 0.15, spanZ + 0.25, outX, lowLedgerY, zMid);
        // Upper longitudinal X-brace bay
        pushBeamBetween(
          woodLight,
          new THREE.Vector3(outX, capBottomY - 0.12, bz),
          new THREE.Vector3(outX, midLedgerY + 0.06, bzNext),
          0.095,
          0.11
        );
        pushBeamBetween(
          woodLight,
          new THREE.Vector3(outX, midLedgerY + 0.06, bz),
          new THREE.Vector3(outX, capBottomY - 0.12, bzNext),
          0.095,
          0.11
        );
        // Lower longitudinal X-brace bay
        pushBeamBetween(
          woodLight,
          new THREE.Vector3(outX, midLedgerY - 0.06, bz),
          new THREE.Vector3(outX, lowLedgerY + 0.06, bzNext),
          0.095,
          0.11
        );
        pushBeamBetween(
          woodLight,
          new THREE.Vector3(outX, lowLedgerY + 0.06, bz),
          new THREE.Vector3(outX, midLedgerY - 0.06, bzNext),
          0.095,
          0.11
        );
        pushBox(iron, 0.14, 0.16, 0.16, outX, (capBottomY + midLedgerY) * 0.5, zMid);
        pushBox(iron, 0.14, 0.16, 0.16, outX, (midLedgerY + lowLedgerY) * 0.5, zMid);
      }
    }
  }

  // Timber fender bumpers flanking the pierhead
  for (const px of [-1.22, 1.22]) {
    pushCyl(woodDark, 0.12, 0.14, 6.2, 8, px, 1.2, -2.28);
    pushCyl(wetCollars, 0.148, 0.152, 1.15, 8, px, -1.55, -2.28);
  }

  // 4. Timber handrails, chamfered posts with brass pyramidal caps & vertical balusters
  const railPostZs = [-2.28, -0.48, 1.32, 3.12];
  for (const rx of [-1.09, 1.09]) {
    // Broad bevelled top rail & mid rail
    pushBox(woodDark, 0.12, 0.085, 5.58, rx, deckTopY + 1.01, 0.42);
    pushBox(woodLight, 0.08, 0.055, 5.52, rx, deckTopY + 0.54, 0.42);
    // Brass handrail cap trim strip
    pushBox(brassTrim, 0.06, 0.018, 5.54, rx, deckTopY + 1.06, 0.42);
    for (const pz of railPostZs) {
      pushBox(woodDark, 0.14, 1.12, 0.14, rx, deckTopY + 0.54, pz);
      pushCyl(brassTrim, 0.02, 0.105, 0.09, 4, rx, deckTopY + 1.14, pz, 0, Math.PI / 4, 0);
    }
    // Vertical balusters between posts
    for (let z = -2.0; z <= 2.9; z += 0.36) {
      if (railPostZs.some((p) => Math.abs(p - z) < 0.15)) continue;
      pushBox(woodLight, 0.045, 0.96, 0.045, rx, deckTopY + 0.50, z);
    }
  }
  // Short seaward return rail wings flanking the beacon plinth (open vista in center!)
  for (const side of [-1, 1]) {
    pushBox(woodDark, 0.56, 0.08, 0.11, side * 0.80, deckTopY + 1.01, -2.28);
    pushBox(woodLight, 0.56, 0.05, 0.075, side * 0.80, deckTopY + 0.54, -2.28);
  }

  // 5. Four heavy cast-iron mooring bollards with coiled 3D hemp rope loops
  const bollardCoords: Array<[number, number]> = [
    [-0.84, -1.78],
    [0.84, -1.78],
    [-0.84, 0.84],
    [0.84, 0.84],
  ];
  for (const [bx, bz] of bollardCoords) {
    // Bolted square iron base plate
    pushBox(iron, 0.34, 0.055, 0.34, bx, deckTopY + 0.028, bz);
    for (const dx of [-0.12, 0.12]) {
      for (const dz of [-0.12, 0.12]) {
        pushCyl(iron, 0.022, 0.022, 0.04, 6, bx + dx, deckTopY + 0.068, bz + dz);
      }
    }
    // Waisted bollard drum + flared mushroom cap
    pushCyl(iron, 0.095, 0.115, 0.34, 12, bx, deckTopY + 0.22, bz);
    pushCyl(iron, 0.145, 0.115, 0.08, 12, bx, deckTopY + 0.42, bz);
    pushCyl(iron, 0.135, 0.145, 0.035, 12, bx, deckTopY + 0.475, bz);
    // 3 stacked coiled loops of braided hemp mooring rope
    for (let li = 0; li < 3; li++) {
      const t = new THREE.TorusGeometry(0.126, 0.024, 8, 18);
      t.rotateX(Math.PI * 0.5 + (li - 1) * 0.06);
      t.translate(bx, deckTopY + 0.16 + li * 0.048, bz);
      rope.push(t);
    }
  }

  // 6. Ornate Octagonal Bronze Art Deco Beacon Lantern at z = -2.18 (all real 3D mullioned grille!)
  const lz = -2.18;
  // 3-step octagonal granite & bronze plinth bolted to pier planks
  pushCyl(seawallStone, 0.52, 0.56, 0.14, 8, 0, deckTopY + 0.07, lz, 0, Math.PI / 8, 0);
  pushCyl(lanternBronze, 0.42, 0.46, 0.14, 8, 0, deckTopY + 0.21, lz, 0, Math.PI / 8, 0);
  pushCyl(lanternBronze, 0.32, 0.36, 0.12, 8, 0, deckTopY + 0.34, lz, 0, Math.PI / 8, 0);

  // Fluted cast-bronze pedestal column (y = 5.50 .. 6.72)
  pushCyl(lanternBronze, 0.15, 0.23, 1.18, 8, 0, deckTopY + 0.99, lz, 0, Math.PI / 8, 0);
  for (let m = 0; m < 8; m++) {
    const ma = (m / 8) * Math.PI * 2;
    pushBox(
      brassTrim,
      0.036,
      1.08,
      0.048,
      Math.cos(ma) * 0.185,
      deckTopY + 0.98,
      lz + Math.sin(ma) * 0.185,
      0,
      -ma,
      0
    );
  }
  // Decorative mid-shaft bronze astragal collars
  pushCyl(brassTrim, 0.24, 0.24, 0.06, 8, 0, deckTopY + 0.68, lz, 0, Math.PI / 8, 0);
  pushCyl(brassTrim, 0.22, 0.22, 0.055, 8, 0, deckTopY + 1.32, lz, 0, Math.PI / 8, 0);

  // Cantilevered octagonal gallery platform with miniature bronze safety rail
  const galY = deckTopY + 1.58; // 6.68
  pushCyl(lanternBronze, 0.46, 0.28, 0.14, 8, 0, galY, lz, 0, Math.PI / 8, 0);
  pushCyl(brassTrim, 0.48, 0.48, 0.045, 8, 0, galY + 0.09, lz, 0, Math.PI / 8, 0);
  // 8 gallery rail stanchions + upper ring
  for (let m = 0; m < 8; m++) {
    const ma = (m / 8) * Math.PI * 2;
    pushCyl(
      lanternBronze,
      0.014,
      0.016,
      0.20,
      6,
      Math.cos(ma) * 0.44,
      galY + 0.20,
      lz + Math.sin(ma) * 0.44
    );
    const maNext = ((m + 1) / 8) * Math.PI * 2;
    pushBeamBetween(
      brassTrim,
      new THREE.Vector3(Math.cos(ma) * 0.44, galY + 0.29, lz + Math.sin(ma) * 0.44),
      new THREE.Vector3(Math.cos(maNext) * 0.44, galY + 0.29, lz + Math.sin(maNext) * 0.44),
      0.018,
      0.018
    );
  }

  // Real 3D Octagonal Bronze Mullioned Lantern Housing & Diamond Grille (y = 6.77 .. 7.57)
  const cageBotY = galY + 0.10;
  const cageTopY = cageBotY + 0.80;
  const cageMidY = (cageBotY + cageTopY) * 0.5;
  const cageR = 0.36;

  // Thick bronze base & cornice rings
  pushCyl(lanternBronze, cageR + 0.05, cageR + 0.04, 0.075, 8, 0, cageBotY, lz, 0, Math.PI / 8, 0);
  pushCyl(lanternBronze, cageR + 0.06, cageR + 0.05, 0.085, 8, 0, cageTopY, lz, 0, Math.PI / 8, 0);
  pushCyl(brassTrim, cageR + 0.035, cageR + 0.035, 0.028, 8, 0, cageMidY, lz, 0, Math.PI / 8, 0);

  for (let m = 0; m < 8; m++) {
    const a0 = (m / 8) * Math.PI * 2 + Math.PI / 8;
    const a1 = ((m + 1) / 8) * Math.PI * 2 + Math.PI / 8;
    const p0x = Math.cos(a0) * cageR;
    const p0z = lz + Math.sin(a0) * cageR;
    const p1x = Math.cos(a1) * cageR;
    const p1z = lz + Math.sin(a1) * cageR;

    // Thick profiled corner bronze mullion
    pushCyl(lanternBronze, 0.026, 0.028, 0.82, 6, p0x, cageMidY, p0z);
    // Diagonal diamond lattice grille bars across EVERY glass face!
    pushBeamBetween(
      lanternBronze,
      new THREE.Vector3(p0x, cageBotY + 0.04, p0z),
      new THREE.Vector3(p1x, cageTopY - 0.04, p1z),
      0.016,
      0.016
    );
    pushBeamBetween(
      lanternBronze,
      new THREE.Vector3(p1x, cageBotY + 0.04, p1z),
      new THREE.Vector3(p0x, cageTopY - 0.04, p0z),
      0.016,
      0.016
    );
    // Upper horizontal cornice eave rib
    pushBeamBetween(
      brassTrim,
      new THREE.Vector3(p0x * 1.09, cageTopY + 0.03, lz + (p0z - lz) * 1.09),
      new THREE.Vector3(p1x * 1.09, cageTopY + 0.03, lz + (p1z - lz) * 1.09),
      0.022,
      0.022
    );
  }

  // Recessed octagonal beveled glass panes inside the bronze cage
  pushCyl(lanternGlass, cageR - 0.045, cageR - 0.045, 0.72, 8, 0, cageMidY, lz, 0, Math.PI / 8, 0);

  // Stepped tiered Art Deco bronze cupola cap + louvered vent drum + finial spike (NO smooth cone!)
  pushCyl(lanternBronze, 0.36, 0.44, 0.14, 8, 0, cageTopY + 0.11, lz, 0, Math.PI / 8, 0);
  pushCyl(brassTrim, 0.37, 0.37, 0.035, 8, 0, cageTopY + 0.19, lz, 0, Math.PI / 8, 0);
  pushCyl(lanternBronze, 0.25, 0.33, 0.15, 8, 0, cageTopY + 0.28, lz, 0, Math.PI / 8, 0);
  pushCyl(lanternBronze, 0.13, 0.19, 0.16, 8, 0, cageTopY + 0.43, lz, 0, Math.PI / 8, 0);
  pushCyl(brassTrim, 0.07, 0.07, 0.08, 8, 0, cageTopY + 0.54, lz);
  pushCyl(brassTrim, 0.01, 0.035, 0.36, 8, 0, cageTopY + 0.75, lz);

  // 7. Sculpted Long Island East Egg Seawall, Abutment & Riprap Coastal Shoreline (strictly submerged below y = -1.6m)
  // Pier landward granite abutment wall anchoring z = +3.1 .. +7.2
  pushBox(seawallStone, 4.8, 9.6, 3.6, 0, 0.35, 5.1);
  pushBox(seawallStone, 5.1, 0.28, 3.9, 0, 5.20, 5.1); // Ashlar coping slab
  pushBox(seawallStone, 5.2, 0.22, 0.28, 0, 5.44, 3.3); // Pier-head stone parapet curb
  // Flanking curving seawall wing walls plunging deeply into the bay
  for (const side of [-1, 1]) {
    pushBox(seawallStone, 5.4, 7.6, 2.8, side * 4.4, -0.6, 6.2, 0, -side * 0.32, 0);
    pushBox(seawallStone, 5.7, 0.26, 3.1, side * 4.4, 3.3, 6.2, 0, -side * 0.32, 0);
    // Low coastal parapet on seawall
    pushBox(seawallStone, 5.4, 0.55, 0.42, side * 4.4, 3.68, 4.95, 0, -side * 0.32, 0);
    // Faceted East Egg coastal riprap boulders along the waterline
    for (let k = 0; k < 10; k++) {
      const rx = side * (1.7 + k * 0.88 + (hash12f(k * 13 + side) - 0.5) * 0.35);
      const rz = 3.55 + k * 0.26 + (hash12f(k * 23 - side) - 0.5) * 0.45;
      const rad = 0.65 + hash12f(k * 31 + side * 7) * 0.55;
      const rock = new THREE.DodecahedronGeometry(rad, 0);
      rock.scale(1.15, 0.72, 1.05);
      rock.rotateY(hash12f(k * 5) * Math.PI);
      rock.translate(rx, -1.65 + rad * 0.28, rz);
      seawallStone.push(rock);
    }
    // Dark nocturnal grassy East Egg bluff embankment behind the seawall
    const bluff = new THREE.CylinderGeometry(3.8, 6.6, 7.2, 10);
    bluff.scale(1.35, 1.0, 0.95);
    bluff.translate(side * 5.8, -0.4, 10.6);
    seawallEarth.push(bluff);
  }
  // Central East Egg estate bluff rising softly behind the abutment
  const centerBluff = new THREE.CylinderGeometry(5.6, 9.2, 8.8, 12);
  centerBluff.scale(1.4, 1.0, 0.85);
  centerBluff.translate(0, 0.4, 11.4);
  seawallEarth.push(centerBluff);

  // Foreground riprap rocks nestled around pier's landward piles
  for (const bx of [-1.4, 1.4, -2.1, 2.1]) {
    const rock = new THREE.DodecahedronGeometry(0.62, 0);
    rock.scale(1.25, 0.62, 1.1);
    rock.rotateY(bx * 1.4);
    rock.translate(bx, -1.52, 2.95 + Math.abs(bx) * 0.3);
    seawallStone.push(rock);
  }

  return {
    woodLight: mergeParts(woodLight),
    woodDark: mergeParts(woodDark),
    iron: mergeParts(iron),
    wetCollars: mergeParts(wetCollars),
    rope: mergeParts(rope),
    brassTrim: mergeParts(brassTrim),
    lanternBronze: mergeParts(lanternBronze),
    lanternGlass: mergeParts(lanternGlass),
    seawallStone: mergeParts(seawallStone),
    seawallEarth: mergeParts(seawallEarth),
  };
}

/**
 * Animated Long Island Sound bay water with real vertex micro-wave undulation,
 * Fresnel cool moonlight glints, broken golden Manhattan skyline reflections,
 * and an animated shimmering emerald Green-Light reflection path under Gatsby's dock.
 */
function createLongIslandBayWaterMaterial(dockAngle: number): THREE.ShaderMaterial {
  const dockX = Math.cos(dockAngle) * 14.0;
  const dockZ = Math.sin(dockAngle) * 14.0;
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uDockPos: { value: new THREE.Vector2(dockX, dockZ) },
      uDockDir: { value: new THREE.Vector2(Math.cos(dockAngle), Math.sin(dockAngle)) },
      uFogColor: { value: new THREE.Color('#142238') },
      uMoonDir: { value: new THREE.Vector3(0.84, 0.27, -0.46).normalize() },
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vWaveNorm;
      varying float vWaveH;

      float waveHeight(vec2 p, float t) {
        float h = 0.0;
        h += sin(p.x * 0.42 + p.y * 0.18 + t * 1.15) * 0.065;
        h += sin(p.x * -0.27 + p.y * 0.56 - t * 0.92) * 0.048;
        h += sin(p.x * 0.94 - p.y * 0.72 + t * 1.65) * 0.028;
        h += cos(p.x * 1.52 + p.y * 1.18 - t * 2.05) * 0.016;
        h += sin(length(p) * 0.85 - t * 1.40) * 0.022;
        return h;
      }

      void main() {
        // Mesh is rotated -PI/2 around X, so local (x, y) lies in world XZ plane and +z points world +Y
        vec3 pos = position;
        float h = waveHeight(pos.xy, uTime);
        float eps = 0.22;
        float hx = waveHeight(pos.xy + vec2(eps, 0.0), uTime);
        float hy = waveHeight(pos.xy + vec2(0.0, eps), uTime);
        pos.z += h;

        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        // Convert local XY gradient into world XZ normal (worldZ = -localY)
        vec3 worldN = normalize(vec3(-(hx - h) / eps, 1.0, (hy - h) / eps));

        vLocalPos = pos;
        vWorldPos = worldPos.xyz;
        vWaveNorm = worldN;
        vWaveH = h;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec2 uDockPos;
      uniform vec2 uDockDir;
      uniform vec3 uFogColor;
      uniform vec3 uMoonDir;

      varying vec3 vLocalPos;
      varying vec3 vWorldPos;
      varying vec3 vWaveNorm;
      varying float vWaveH;

      void main() {
        vec2 xz = vLocalPos.xy;
        float dist = length(xz);

        // Layered high-frequency animated micro-ripples so close-ups look crisp & photographic
        float r1 = sin(xz.x * 4.6 + xz.y * 2.9 + uTime * 2.0);
        float r2 = cos(xz.x * -3.4 + xz.y * 5.3 - uTime * 2.4);
        float r3 = sin(xz.x * 9.8 - xz.y * 7.6 + uTime * 3.1);
        vec3 micro = vec3((r1 + r3 * 0.45) * 0.085, 0.0, (r2 - r3 * 0.42) * 0.085);
        vec3 N = normalize(vWaveNorm + micro);
        vec3 V = normalize(cameraPosition - vWorldPos);

        // Fresnel curve & deep authentic midnight Atlantic indigo (no washed-out baby-blue plane!)
        float ndotv = max(dot(N, V), 0.0);
        float fresnel = pow(1.0 - ndotv, 3.8);
        vec3 deepCol = vec3(0.010, 0.022, 0.048);
        vec3 midCol = vec3(0.022, 0.052, 0.105);
        vec3 skyRefl = vec3(0.075, 0.140, 0.235);
        vec3 col = mix(deepCol, midCol, smoothstep(-0.08, 0.12, vWaveH) * 0.58 + fresnel * 0.48);
        col = mix(col, skyRefl, fresnel * 0.46);

        // Crisp cool-silver moonlight glints restricted tightly to wave crests
        vec3 H = normalize(uMoonDir + V);
        float moonSpec = pow(max(dot(N, H), 0.0), 110.0) * 1.45;
        float moonBroad = pow(max(dot(N, H), 0.0), 22.0) * 0.14;
        col += vec3(0.76, 0.86, 1.0) * (moonSpec + moonBroad);

        // Broken golden Manhattan skyline reflection columns anchored beneath surrounding towers
        float ang = atan(-xz.y, xz.x);
        float towerBand = pow(max(0.0, sin(ang * 9.0 + 1.2) * 0.5 + 0.5), 3.6);
        // Stronger golden pool directly aligned beneath lower-right waterfront tower (a = 1.56 rad)
        float heroRefl = exp(-pow((ang - 1.56) / 0.28, 2.0)) * smoothstep(10.0, 15.5, dist) * (1.0 - smoothstep(23.5, 31.0, dist));
        float rWaveA = sin(dist * 5.2 - uTime * 2.0 + N.x * 14.0);
        float rWaveB = cos(ang * 38.0 + dist * 2.4 + uTime * 1.4 + N.z * 11.0);
        float warmRipple = smoothstep(0.05, 0.92, (rWaveA * 0.62 + rWaveB * 0.38) * 0.5 + 0.5);
        float skylineMask = smoothstep(10.0, 16.5, dist) * (1.0 - smoothstep(25.0, 42.0, dist));
        col += vec3(0.92, 0.66, 0.28) * (towerBand * skylineMask * 0.28 + heroRefl * 0.44) * warmRipple;

        // Subtle dark contact AO ring where waterfront podiums sit into the bay + faint wave-lap foam
        float podiumRing = exp(-pow((dist - 21.8) / 2.6, 2.0));
        col *= 1.0 - podiumRing * 0.38;
        float lapFoam = exp(-pow((dist - 19.6) / 0.65, 2.0)) * (0.04 + 0.05 * sin(ang * 24.0 + uTime * 2.4));
        col += vec3(0.32, 0.44, 0.60) * lapFoam;

        // Animated emerald Green-Light reflection ribbon stretching seaward from Gatsby's beacon!
        vec2 worldXZ = vec2(vLocalPos.x, -vLocalPos.y);
        vec2 toWater = worldXZ - uDockPos;
        float along = dot(toWater, -uDockDir); // positive toward origin / viewer
        float across = dot(toWater, vec2(-uDockDir.y, uDockDir.x));
        float emeraldWave = 0.50 + 0.50 * sin(along * 5.2 - uTime * 3.0 + N.x * 16.0);
        float spread = mix(0.60, 2.9, clamp(along / 12.0, 0.0, 1.0));
        float emeraldBeam = exp(-pow(across / spread, 2.0)) *
          smoothstep(-1.4, 0.8, along) *
          (1.0 - smoothstep(6.5, 16.5, along));
        col += vec3(0.08, 0.86, 0.50) * emeraldBeam * emeraldWave * 0.80;

        // Subtle shoreline wet-foam sheen around pilings & East Egg seawall
        float wallEdge = exp(-pow((along + 3.4) / 0.85, 2.0)) * exp(-pow(across / 5.2, 2.0));
        col += vec3(0.38, 0.52, 0.68) * wallEdge * (0.14 + 0.12 * sin(across * 3.2 + uTime * 2.0));

        // Layered atmospheric distance fog blending cleanly into 12F's #142238 night horizon
        float fogAmt = smoothstep(14.0, 68.0, dist);
        col = mix(col, uFogColor, fogAmt * 0.90);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

/** 9F · 狄更斯 · 雾都钟楼 (Victorian brick gabled skyline + Gothic Big Ben + grounded cast-iron Thames bridge & fog wisps) */
export const Floor09DickensLondon: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const brick = useMemo(() => getVictorianBrickTextures(), []);
  const clockTex = useMemo(() => createClockFaceTexture(), []);
  const lampGlowTex = useMemo(() => createSoftGlowTexture('#FFF4CC', '#FFA43C'), []);
  const mistBandMat = useMemo(() => buildFeatheredMistBandMaterial('#B8C2CC', 0.34), []);
  const mistTex = useMemo(() => createMistBandTexture(), []);

  const bodyRef = useRef<THREE.InstancedMesh>(null);
  const roofRef = useRef<THREE.InstancedMesh>(null);
  const chimneyRef = useRef<THREE.InstancedMesh>(null);
  const pierRef = useRef<THREE.InstancedMesh>(null);
  const deckRef = useRef<THREE.InstancedMesh>(null);
  const archRef = useRef<THREE.InstancedMesh>(null);
  const lampPostRef = useRef<THREE.InstancedMesh>(null);
  const lampGlobeRef = useRef<THREE.InstancedMesh>(null);
  const mistGroupRef = useRef<THREE.Group>(null);

  const count = 28;
  const bridgeCount = 12;

  const { pitchedRoofGeo } = useMemo(() => {
    const g = new THREE.ConeGeometry(0.76, 1, 4);
    g.rotateY(Math.PI * 0.25);
    return { pitchedRoofGeo: g };
  }, []);

  useDispose([pitchedRoofGeo, mistBandMat]);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    // Victorian gabled London brick buildings (avoid blocking benA = 2.62)
    if (bodyRef.current && roofRef.current && chimneyRef.current) {
      let bIdx = 0;
      for (let i = 0; i < count; i++) {
        let a = (i / count) * Math.PI * 2 + (i % 2) * 0.04;
        if (Math.abs(a - 2.62) < 0.14) a += a > 2.62 ? 0.14 : -0.14;
        const r = 21.5 + (i % 3) * 5.2;
        const w = 3.2 + (i % 3) * 0.9;
        const d = 3.0 + ((i + 1) % 3) * 0.85;
        const h = 19 + (i % 5) * 3.6;
        const baseY = -16;

        dummy.position.set(Math.cos(a) * r, baseY + h * 0.5, Math.sin(a) * r);
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        bodyRef.current.setMatrixAt(bIdx, dummy.matrix);

        dummy.position.set(Math.cos(a) * r, baseY + h + 1.85, Math.sin(a) * r);
        dummy.scale.set(w * 1.04, 3.8, d * 1.04);
        dummy.updateMatrix();
        roofRef.current.setMatrixAt(bIdx, dummy.matrix);

        dummy.position.set(
          Math.cos(a) * r + Math.sin(a) * (w * 0.2),
          baseY + h + 1.55,
          Math.sin(a) * r - Math.cos(a) * (w * 0.2)
        );
        dummy.scale.set(0.55, 3.6, 0.55);
        dummy.updateMatrix();
        chimneyRef.current.setMatrixAt(bIdx, dummy.matrix);
        bIdx++;
      }
      bodyRef.current.instanceMatrix.needsUpdate = true;
      roofRef.current.instanceMatrix.needsUpdate = true;
      chimneyRef.current.instanceMatrix.needsUpdate = true;
    }

    // Grounded Victorian cast-iron Thames bridge (piers plunge down to y = -7.5 beneath river!)
    if (pierRef.current && deckRef.current && archRef.current && lampPostRef.current && lampGlobeRef.current) {
      for (let i = 0; i < bridgeCount; i++) {
        const a = (i / bridgeCount) * Math.PI * 2;
        const nextA = ((i + 0.5) / bridgeCount) * Math.PI * 2;
        const r = 15.2;

        // Masonry stone piers firmly embedded into dark Thames river
        dummy.position.set(Math.cos(a) * r, -3.9, Math.sin(a) * r);
        dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
        dummy.scale.set(1.25, 7.6, 1.9);
        dummy.updateMatrix();
        pierRef.current.setMatrixAt(i, dummy.matrix);

        // Continuous riveted deck beam connecting piers
        dummy.position.set(Math.cos(nextA) * r, -0.15, Math.sin(nextA) * r);
        dummy.rotation.set(0, -nextA + Math.PI * 0.5, 0);
        dummy.scale.set(8.2, 0.55, 1.7);
        dummy.updateMatrix();
        deckRef.current.setMatrixAt(i, dummy.matrix);

        // Arched cast-iron rib seated squarely between adjacent piers
        dummy.position.set(Math.cos(nextA) * r, -2.5, Math.sin(nextA) * r);
        dummy.rotation.set(0, -nextA + Math.PI * 0.5, 0);
        dummy.scale.set(1, 0.72, 1);
        dummy.updateMatrix();
        archRef.current.setMatrixAt(i, dummy.matrix);

        // Scrolled gas-lamp post mounted atop each pier
        dummy.position.set(Math.cos(a) * (r - 0.65), 1.95, Math.sin(a) * (r - 0.65));
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampPostRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(Math.cos(a) * (r - 0.65), 3.92, Math.sin(a) * (r - 0.65));
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampGlobeRef.current.setMatrixAt(i, dummy.matrix);
      }
      pierRef.current.instanceMatrix.needsUpdate = true;
      deckRef.current.instanceMatrix.needsUpdate = true;
      archRef.current.instanceMatrix.needsUpdate = true;
      lampPostRef.current.instanceMatrix.needsUpdate = true;
      lampGlobeRef.current.instanceMatrix.needsUpdate = true;
    }
  }, []);

  useFrame((state, delta) => {
    if (!isFloorNear(8, 0.85)) return;
    mistBandMat.uniforms.uTime.value = state.clock.elapsedTime;
    if (mistGroupRef.current) {
      mistGroupRef.current.rotation.y += Math.min(delta, 0.05) * 0.014;
    }
  });

  const benA = 2.62;
  return (
    <CulledFloor floorIdx={8}>
      {/* Dark reflective River Thames surface */}
      <mesh position={[0, -5.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 78, 64]} />
        <meshStandardMaterial color="#18222C" roughness={0.28} metalness={0.48} />
      </mesh>

      {/* Instanced Victorian brick skyline + pitched slate roofs + chimney pots */}
      <instancedMesh ref={bodyRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={brick.map}
          emissiveMap={brick.emissiveMap}
          emissive="#FFB85C"
          emissiveIntensity={0.68}
          color="#A69A90"
          roughness={0.9}
        />
      </instancedMesh>
      <instancedMesh ref={roofRef} args={[pitchedRoofGeo, undefined, count]} frustumCulled={false}>
        <meshStandardMaterial color="#252C34" roughness={0.82} metalness={0.22} />
      </instancedMesh>
      <instancedMesh ref={chimneyRef} args={[undefined, undefined, count]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#4A3830" roughness={0.92} />
      </instancedMesh>

      {/* Hero Gothic Palace of Westminster / Big Ben Clock Tower dead-center */}
      <group position={[Math.cos(benA) * 20.5, -13.2, Math.sin(benA) * 20.5]} rotation={[0, -benA - Math.PI * 0.5, 0]}>
        {/* Lower flanking Westminster Gothic wing */}
        <mesh position={[-5.2, 8.2, -0.8]}>
          <boxGeometry args={[6.8, 16.4, 3.2]} />
          <meshStandardMaterial map={brick.map} emissiveMap={brick.emissiveMap} emissive="#FFBA62" emissiveIntensity={0.55} color="#A69882" roughness={0.9} />
        </mesh>
        <mesh position={[-5.2, 17.5, -0.8]}>
          <boxGeometry args={[7.0, 2.2, 3.0]} />
          <meshStandardMaterial color="#2A323A" roughness={0.8} />
        </mesh>

        {/* Main Gothic stone shaft + corner buttress pilasters */}
        <mesh position={[0, 10, 0]}>
          <boxGeometry args={[3.6, 20, 3.6]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#B8A990" roughness={0.9} />
        </mesh>
        {[-1.78, 1.78].map((px) =>
          [-1.78, 1.78].map((pz) => (
            <mesh key={`bt-${px}-${pz}`} position={[px, 10.6, pz]}>
              <boxGeometry args={[0.42, 21.4, 0.42]} />
              <meshStandardMaterial color="#9E8F76" roughness={0.88} />
            </mesh>
          ))
        )}

        {/* Clock belfry block + projecting cornice ledge */}
        <mesh position={[0, 19.65, 0]}>
          <boxGeometry args={[4.6, 0.55, 4.6]} />
          <meshStandardMaterial color="#8F8068" roughness={0.86} />
        </mesh>
        <mesh position={[0, 21.8, 0]}>
          <boxGeometry args={[4.25, 4.15, 4.25]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#C6B69C" roughness={0.88} />
        </mesh>
        {/* 4 iconic corner Gothic spire pinnacles */}
        {[-2.08, 2.08].map((px) =>
          [-2.08, 2.08].map((pz) => (
            <group key={`pin-${px}-${pz}`} position={[px, 24.0, pz]}>
              <mesh position={[0, 0.65, 0]}>
                <boxGeometry args={[0.48, 1.3, 0.48]} />
                <meshStandardMaterial color="#C8B89C" roughness={0.86} />
              </mesh>
              <mesh position={[0, 2.15, 0]} rotation={[0, Math.PI * 0.25, 0]}>
                <coneGeometry args={[0.36, 1.85, 4]} />
                <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.38} metalness={0.82} />
              </mesh>
            </group>
          ))
        )}

        {/* 4 glowing opal clock dials with crisp amber belfry glow */}
        {[
          { pos: [0, 21.8, 2.16] as [number, number, number], rot: [0, 0, 0] as [number, number, number] },
          { pos: [0, 21.8, -2.16] as [number, number, number], rot: [0, Math.PI, 0] as [number, number, number] },
          { pos: [2.16, 21.8, 0] as [number, number, number], rot: [0, Math.PI * 0.5, 0] as [number, number, number] },
          { pos: [-2.16, 21.8, 0] as [number, number, number], rot: [0, -Math.PI * 0.5, 0] as [number, number, number] },
        ].map((f, idx) => (
          <mesh key={idx} position={f.pos} rotation={f.rot}>
            <circleGeometry args={[1.58, 28]} />
            <meshStandardMaterial map={clockTex} emissiveMap={clockTex} emissive="#FFE09C" emissiveIntensity={1.42} />
          </mesh>
        ))}
        <sprite position={[0, 21.8, 2.38]} scale={[5.2, 5.2, 1]}>
          <spriteMaterial map={lampGlowTex} color="#FFD280" transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.28} />
        </sprite>

        {/* Steep dark-slate Gothic pyramid spire + brass louvre belt + weathervane */}
        <mesh position={[0, 24.3, 0]}>
          <boxGeometry args={[3.4, 0.9, 3.4]} />
          <meshStandardMaterial color="#2C333B" roughness={0.78} metalness={0.4} />
        </mesh>
        <mesh position={[0, 27.6, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[2.9, 6.4, 4]} />
          <meshStandardMaterial color="#303842" roughness={0.76} metalness={0.38} />
        </mesh>
        <mesh position={[0, 31.4, 0]}>
          <cylinderGeometry args={[0.04, 0.14, 2.4, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.9} />
        </mesh>
        <mesh position={[0, 30.8, 0]}>
          <sphereGeometry args={[0.24, 10, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.26} metalness={0.92} />
        </mesh>
      </group>

      {/* Instanced grounded Thames river bridge (masonry piers + continuous deck + cast-iron arches + gas lamps) */}
      <instancedMesh ref={pierRef} args={[undefined, undefined, bridgeCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#4A4D52" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={deckRef} args={[undefined, undefined, bridgeCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#2A2F35" roughness={0.62} metalness={0.65} />
      </instancedMesh>
      <instancedMesh ref={archRef} args={[undefined, undefined, bridgeCount]} frustumCulled={false}>
        <torusGeometry args={[3.5, 0.22, 8, 22, Math.PI]} />
        <meshStandardMaterial color="#242930" roughness={0.58} metalness={0.72} />
      </instancedMesh>
      <instancedMesh ref={lampPostRef} args={[undefined, undefined, bridgeCount]} frustumCulled={false}>
        <cylinderGeometry args={[0.055, 0.11, 3.85, 8]} />
        <meshStandardMaterial color="#23272D" roughness={0.52} metalness={0.78} />
      </instancedMesh>
      <instancedMesh ref={lampGlobeRef} args={[undefined, undefined, bridgeCount]} frustumCulled={false}>
        <sphereGeometry args={[0.28, 12, 10]} />
        <meshStandardMaterial color="#FFE1A8" emissive="#FFA842" emissiveIntensity={1.45} />
      </instancedMesh>
      {/* Warm round gas-lamp glow halos at hero piers */}
      {[1.58, 2.09, 2.62, 3.14, 3.66].map((a, idx) => (
        <sprite key={`halo-${idx}`} position={[Math.cos(a) * 14.55, 3.92, Math.sin(a) * 14.55]} scale={[2.1, 2.1, 1]}>
          <spriteMaterial map={lampGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.55} />
        </sprite>
      ))}

      {/* Soft layered drifting Victorian Thames fog (no hard ring edges) */}
      <group ref={mistGroupRef}>
        <mesh position={[0, -1.2, 0]}>
          <cylinderGeometry args={[18.8, 20.4, 5.2, 48, 1, true]} />
          <primitive object={mistBandMat} attach="material" />
        </mesh>
        {[2.2, 2.7, 3.25, 3.8].map((a, i) => (
          <sprite key={`fog-${i}`} position={[Math.cos(a) * 17.5, -0.4 + (i % 2) * 0.9, Math.sin(a) * 17.5]} scale={[14, 5.2, 1]}>
            <spriteMaterial map={mistTex} color="#AAB4BE" transparent opacity={0.28} depthWrite={false} />
          </sprite>
        ))}
      </group>
    </CulledFloor>
  );
};

/** 10F · 托尔斯泰 · 冬铁道 (Instanced stone viaduct + continuous-glide Imperial Russian steam train + billowing steam plume + snow-laden pines) */
// ============================================================================
// 10F Private Builders (Sculpted Imperial Steam Train, Pullman Coach & Turbulent Steam)
// ============================================================================

/** Organic multi-octave fBm wispy smoke puff texture (torn cloud silhouette — ZERO smooth rubber ball!) */
function createTurbulentSteamTexture(): THREE.CanvasTexture {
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
    vnoise(x * 2.07 + 13.1, y * 2.07 + 7.4) * 0.28 +
    vnoise(x * 4.19 + 29.7, y * 4.19 + 19.2) * 0.14 +
    vnoise(x * 8.11 + 5.3, y * 8.11 + 41.8) * 0.08;

  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const nx = (x / S) * 2 - 1;
      const ny = (y / S) * 2 - 1;
      const dist = Math.hypot(nx * 0.92, ny * 1.10);
      const n = fbm(x * 0.022 + 3.1, y * 0.022 + 1.7);
      const wisp = fbm(x * 0.048 + n * 1.6, y * 0.048 - n * 1.2);
      const radial = Math.max(0, 1 - dist / (0.68 + n * 0.42));
      const alpha = Math.pow(radial, 1.55) * (0.35 + wisp * 0.95);
      const shade = 0.72 + wisp * 0.28 - ny * 0.08;
      const i = (y * S + x) * 4;
      img.data[i] = Math.round(Math.min(255, 224 * shade));
      img.data[i + 1] = Math.round(Math.min(255, 232 * shade));
      img.data[i + 2] = Math.round(Math.min(255, 245 * shade));
      img.data[i + 3] = Math.round(Math.max(0, Math.min(255, alpha * 235)));
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface TrainCoachKit {
  body: THREE.BufferGeometry;
  roof: THREE.BufferGeometry;
  snow: THREE.BufferGeometry;
  metal: THREE.BufferGeometry;
  brass: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
}

/** Multi-part Imperial Pullman passenger carriage with recessed 3D mullioned windows, pilasters, curved clerestory roof & snow drift */
function buildPullmanCoachKit(): TrainCoachKit {
  const body: THREE.BufferGeometry[] = [];
  const roof: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  const metal: THREE.BufferGeometry[] = [];
  const brass: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];

  // Recessed dark inner shell core behind window reveals
  pushBox(body, 1.30, 1.22, 3.30, 0, 0.90, 0);
  // Lower wainscoted skirt panelling below windows
  pushBox(body, 1.44, 0.46, 3.34, 0, 0.52, 0);
  // Upper frieze header above windows
  pushBox(body, 1.46, 0.24, 3.36, 0, 1.40, 0);
  // End vestibule bulkheads + accordion gangway bellows
  for (const sz of [-1, 1]) {
    pushBox(body, 1.44, 1.26, 0.14, 0, 0.92, sz * 1.66);
    pushBox(metal, 0.92, 1.12, 0.20, 0, 0.92, sz * 1.79);
    // Boarding corner steps + brass grab rails
    for (const sx of [-1, 1]) {
      pushBox(metal, 0.14, 0.05, 0.30, sx * 0.68, 0.20, sz * 1.60);
      pushBox(metal, 0.14, 0.05, 0.30, sx * 0.68, 0.34, sz * 1.60);
      pushCyl(brass, 0.014, 0.014, 0.72, 6, sx * 0.74, 0.78, sz * 1.66);
    }
  }
  // Horizontal brass waist-band molding & window sill trim along both sides
  for (const sx of [-1, 1]) {
    pushBox(brass, 0.04, 0.045, 3.38, sx * 0.73, 0.73, 0);
    pushBox(brass, 0.04, 0.032, 3.38, sx * 0.73, 1.29, 0);
    // 5 Vertical framing pilasters carving genuine recessed window bays
    for (const pz of [-1.48, -0.74, 0.0, 0.74, 1.48]) {
      pushBox(body, 0.10, 0.62, 0.16, sx * 0.69, 1.02, pz);
      pushBox(brass, 0.025, 0.56, 0.04, sx * 0.745, 1.02, pz);
    }
    // 4 Recessed 3D mullioned amber windows per side
    for (const wz of [-1.11, -0.37, 0.37, 1.11]) {
      // Recessed warm interior glass pane sitting -0.07m behind pilasters!
      pushBox(glass, 0.022, 0.46, 0.54, sx * 0.655, 1.02, wz);
      // Center vertical mullion & upper transom bar proud of glass
      pushBox(brass, 0.032, 0.48, 0.036, sx * 0.685, 1.02, wz);
      pushBox(brass, 0.032, 0.032, 0.56, sx * 0.685, 1.13, wz);
      // Beveled projecting sill ledge
      pushBox(body, 0.07, 0.038, 0.60, sx * 0.72, 0.77, wz);
    }
  }

  // Curved upper-only arched clerestory roof (strictly ABOVE windows y >= 1.48!) + vent windows + contoured snow drift
  const coachArch = new THREE.CylinderGeometry(0.79, 0.79, 3.52, 18);
  coachArch.rotateX(Math.PI * 0.5);
  coachArch.scale(1.0, 0.30, 1.0);
  coachArch.translate(0, 1.49, 0);
  roof.push(coachArch);
  pushBox(roof, 0.86, 0.22, 3.16, 0, 1.72, 0);
  pushBox(brass, 0.90, 0.03, 3.20, 0, 1.84, 0);
  // Subtle warm clerestory transom slits
  for (const sx of [-1, 1]) {
    for (const wz of [-1.1, -0.37, 0.37, 1.1]) {
      pushBox(glass, 0.025, 0.085, 0.42, sx * 0.435, 1.73, wz);
    }
  }
  // Curved snow blanket hugging arched clerestory crown (NOT a flat slab!)
  const snowCrown = new THREE.CylinderGeometry(0.49, 0.49, 3.18, 12);
  snowCrown.rotateX(Math.PI * 0.5);
  snowCrown.scale(1.0, 0.24, 1.0);
  snowCrown.translate(0, 1.85, 0);
  snow.push(snowCrown);
  for (const sx of [-1, 1]) {
    pushBox(snow, 0.34, 0.06, 3.44, sx * 0.56, 1.66, 0, 0, 0, -sx * 0.26);
  }

  // Underframe steel chassis + twin 4-wheel bogie trucks
  pushBox(metal, 1.24, 0.16, 3.52, 0, 0.30, 0);
  for (const tz of [-1.06, 1.06]) {
    pushBox(metal, 1.54, 0.14, 0.92, 0, 0.24, tz);
    for (const az of [-0.28, 0.28]) {
      pushCyl(metal, 0.23, 0.23, 1.62, 12, 0, 0.21, tz + az, 0, 0, Math.PI * 0.5);
    }
  }

  return {
    body: mergeParts(body),
    roof: mergeParts(roof),
    snow: mergeParts(snow),
    metal: mergeParts(metal),
    brass: mergeParts(brass),
    glass: mergeParts(glass),
  };
}

interface SteamLocoKit {
  boiler: THREE.BufferGeometry;
  cab: THREE.BufferGeometry;
  snow: THREE.BufferGeometry;
  brass: THREE.BufferGeometry;
  iron: THREE.BufferGeometry;
  glass: THREE.BufferGeometry;
  cowcatcher: THREE.BufferGeometry;
}

function buildSteamLocoKit(): SteamLocoKit {
  const boiler: THREE.BufferGeometry[] = [];
  const cab: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  const brass: THREE.BufferGeometry[] = [];
  const iron: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const cowcatcher: THREE.BufferGeometry[] = [];

  // Underframe chassis + driving wheels + side piston cylinders + connecting rods
  pushBox(iron, 1.38, 0.28, 4.46, 0, 0.44, 0.08);
  for (const wz of [-1.42, -0.58, 0.32, 1.26]) {
    const r = wz < 0.8 ? 0.34 : 0.24;
    pushCyl(iron, r, r, 1.56, 16, 0, r * 0.85, wz, 0, 0, Math.PI * 0.5);
    pushCyl(brass, 0.06, 0.06, 1.66, 8, 0, r * 0.85, wz, 0, 0, Math.PI * 0.5);
  }
  for (const sx of [-1, 1]) {
    pushBox(iron, 0.26, 0.06, 3.05, sx * 0.72, 0.78, 0.48); // Running-board catwalk
    pushBox(brass, 0.04, 0.075, 2.72, sx * 0.82, 0.30, -0.10); // Coupling rod
    pushCyl(iron, 0.19, 0.19, 0.68, 12, sx * 0.76, 0.40, 1.48, Math.PI * 0.5, 0, 0); // Piston cylinder
    // Brass boiler handrails
    pushCyl(brass, 0.018, 0.018, 2.68, 6, sx * 0.70, 1.28, 0.56, Math.PI * 0.5, 0, 0);
  }

  // Riveted steel boiler barrel + smokebox door front + 4 brass straps
  pushCyl(boiler, 0.66, 0.68, 2.88, 24, 0, 1.12, 0.56, Math.PI * 0.5, 0, 0);
  pushCyl(iron, 0.54, 0.64, 0.14, 18, 0, 1.12, 2.02, Math.PI * 0.5, 0, 0);
  for (const bz of [-0.55, 0.12, 0.80, 1.52]) {
    const t = new THREE.TorusGeometry(0.682, 0.028, 8, 24);
    t.translate(0, 1.12, bz);
    brass.push(t);
  }

  // Brass steam dome, sand dome & flanged tall smokestack
  pushCyl(brass, 0.24, 0.31, 0.46, 16, 0, 1.88, 0.26);
  const dCap = new THREE.SphereGeometry(0.24, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5);
  dCap.translate(0, 2.11, 0.26);
  brass.push(dCap);
  pushCyl(boiler, 0.22, 0.27, 0.38, 14, 0, 1.84, 0.94);
  pushCyl(iron, 0.28, 0.19, 0.94, 14, 0, 2.02, 1.48);
  const stackRim = new THREE.TorusGeometry(0.26, 0.042, 8, 18);
  stackRim.rotateX(Math.PI * 0.5);
  stackRim.translate(0, 2.48, 1.48);
  brass.push(stackRim);

  // Sculpted engineer cab with upper-only arched roof (clear of side windows!), snow drift & recessed 3D mullioned windows
  pushBox(cab, 1.48, 1.46, 1.48, 0, 1.24, -1.36);
  const cabRoofArch = new THREE.CylinderGeometry(0.86, 0.86, 1.66, 18);
  cabRoofArch.rotateX(Math.PI * 0.5);
  cabRoofArch.scale(1.0, 0.26, 1.0);
  cabRoofArch.translate(0, 1.94, -1.36);
  boiler.push(cabRoofArch);
  const cabSnowCap = new THREE.CylinderGeometry(0.76, 0.76, 1.62, 14);
  cabSnowCap.rotateX(Math.PI * 0.5);
  cabSnowCap.scale(1.0, 0.16, 1.0);
  cabSnowCap.translate(0, 2.10, -1.36);
  snow.push(cabSnowCap);
  for (const sx of [-1, 1]) {
    // Cab recessed side window + brass frame & center mullion
    pushBox(glass, 0.025, 0.42, 0.54, sx * 0.745, 1.38, -1.34);
    pushBox(brass, 0.04, 0.036, 0.62, sx * 0.76, 1.60, -1.34);
    pushBox(brass, 0.04, 0.036, 0.62, sx * 0.76, 1.16, -1.34);
    pushBox(brass, 0.04, 0.44, 0.036, sx * 0.76, 1.38, -1.34);
    pushBox(brass, 0.04, 0.46, 0.036, sx * 0.76, 1.38, -1.62);
    pushBox(brass, 0.04, 0.46, 0.036, sx * 0.76, 1.38, -1.06);
  }

  // Real slatted crimson-iron cowcatcher grille (NO plain pyramid cone!)
  pushBox(cowcatcher, 1.42, 0.10, 0.16, 0, 0.56, 2.16);
  pushBox(cowcatcher, 1.46, 0.08, 0.10, 0, 0.12, 2.66);
  for (let i = -5; i <= 5; i++) {
    const xBot = i * 0.135;
    const xTop = i * 0.115;
    pushBeamBetween(
      cowcatcher,
      new THREE.Vector3(xTop, 0.56, 2.16),
      new THREE.Vector3(xBot, 0.12, 2.68 - Math.abs(i) * 0.055),
      0.038,
      0.038
    );
  }

  // Headlamp brass housing
  pushCyl(brass, 0.24, 0.22, 0.30, 14, 0, 1.62, 1.98, Math.PI * 0.5, 0, 0);

  return {
    boiler: mergeParts(boiler),
    cab: mergeParts(cab),
    snow: mergeParts(snow),
    brass: mergeParts(brass),
    iron: mergeParts(iron),
    glass: mergeParts(glass),
    cowcatcher: mergeParts(cowcatcher),
  };
}

export const Floor10TolstoyWinter: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const steamTex = useMemo(() => createTurbulentSteamTexture(), []);
  const snowDotTex = useMemo(() => createSoftGlowTexture('#FFFFFF', '#D8ECFF'), []);
  const headlampGlowTex = useMemo(() => createSoftGlowTexture('#FFF8DC', '#FFBF5E'), []);
  const beamMat = useMemo(() => createVolumetricBeamMaterial('#FFE8B0', 0.10, 2.2), []);
  const coachKit = useMemo(() => buildPullmanCoachKit(), []);
  const locoKit = useMemo(() => buildSteamLocoKit(), []);

  const snowRef = useRef<THREE.Points>(null);
  const pierRef = useRef<THREE.InstancedMesh>(null);
  const pierCapRef = useRef<THREE.InstancedMesh>(null);
  const deckRef = useRef<THREE.InstancedMesh>(null);
  const archRef = useRef<THREE.InstancedMesh>(null);
  const parapetRef = useRef<THREE.InstancedMesh>(null);
  const lampRef = useRef<THREE.InstancedMesh>(null);
  const trainRef = useRef<THREE.Group>(null);
  const steamRefs = useRef<Array<THREE.Sprite | null>>([]);
  const steamCount = 14;

  const snowCount = 180;
  const spanCount = 12;

  const { snowGeo, snowSpruceTransforms, birchTransforms, snowRockTransforms } = useMemo(() => {
    const pos = new Float32Array(snowCount * 3);
    for (let i = 0; i < snowCount; i++) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const r = 4.2 + ((i * 31) % 100) * 0.2;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = ((i * 0.43) % 12.5) - 0.5;
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const sGeo = new THREE.BufferGeometry();
    sGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));

    // Strictly clear of r = 19.2 stone viaduct ring (inner r=12.2–14.2, outer r=23.6–31.0)
    const spruces: NatureInstanceTransform[] = Array.from({ length: 18 }, (_, i) => {
      const a = (i / 18) * Math.PI * 2 + 0.08;
      const isInner = i < 7;
      const r = isInner ? 12.4 + (i % 3) * 0.85 : 23.8 + (i % 4) * 2.1;
      const h = isInner ? 4.4 + (i % 3) * 0.85 : 6.4 + (i % 4) * 1.1;
      return {
        position: [Math.cos(a) * r, -1.4, Math.sin(a) * r],
        height: h,
        scaleXZ: 0.96,
        rotationY: a * 1.7,
      };
    });
    const birches: NatureInstanceTransform[] = Array.from({ length: 12 }, (_, i) => {
      const a = (i / 12) * Math.PI * 2 + 0.22;
      const isInner = i < 5;
      const r = isInner ? 12.8 + (i % 2) * 1.1 : 24.4 + (i % 3) * 2.4;
      const h = isInner ? 4.8 + (i % 2) * 0.9 : 6.8 + (i % 3) * 0.95;
      return {
        position: [Math.cos(a) * r, -1.4, Math.sin(a) * r],
        height: h,
        scaleXZ: 0.92,
        rotationY: -a + i * 0.65,
      };
    });
    const rocks: NatureInstanceTransform[] = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + 0.4;
      const r = i % 2 === 0 ? 13.0 : 25.0;
      return {
        position: [Math.cos(a) * r, -1.48, Math.sin(a) * r],
        height: 1.2 + (i % 3) * 0.42,
        scaleXZ: 1.25,
        rotationY: i * 0.9,
      };
    });

    return { snowGeo: sGeo, snowSpruceTransforms: spruces, birchTransforms: birches, snowRockTransforms: rocks };
  }, []);

  useDispose([
    snowGeo,
    beamMat,
    steamTex,
    coachKit.body,
    coachKit.roof,
    coachKit.snow,
    coachKit.metal,
    coachKit.brass,
    coachKit.glass,
    locoKit.boiler,
    locoKit.cab,
    locoKit.snow,
    locoKit.brass,
    locoKit.iron,
    locoKit.glass,
    locoKit.cowcatcher,
  ]);

  const snowSpeeds = useMemo(
    () => Array.from({ length: snowCount }, (_, i) => 0.45 + (i % 5) * 0.14),
    []
  );

  useEffect(() => {
    const dummy = new THREE.Object3D();

    // Instanced arched stone railway viaduct (r = 19.2, rail deck top at y = 4.86)
    if (
      pierRef.current &&
      pierCapRef.current &&
      deckRef.current &&
      archRef.current &&
      parapetRef.current &&
      lampRef.current
    ) {
      for (let i = 0; i < spanCount; i++) {
        const a = (i / spanCount) * Math.PI * 2;
        const midA = ((i + 0.5) / spanCount) * Math.PI * 2;
        const r = 19.2;

        dummy.position.set(Math.cos(a) * r, 1.45, Math.sin(a) * r);
        dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
        dummy.scale.set(1.48, 6.0, 2.25);
        dummy.updateMatrix();
        pierRef.current.setMatrixAt(i, dummy.matrix);

        // Stepped chamfered masonry cap crown on each viaduct pier
        dummy.position.set(Math.cos(a) * r, 4.02, Math.sin(a) * r);
        dummy.scale.set(1.78, 0.34, 2.52);
        dummy.updateMatrix();
        pierCapRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(Math.cos(midA) * r, 4.46, Math.sin(midA) * r);
        dummy.rotation.set(0, -midA + Math.PI * 0.5, 0);
        dummy.scale.set(10.5, 0.78, 2.38);
        dummy.updateMatrix();
        deckRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(Math.cos(midA) * r, 1.4, Math.sin(midA) * r);
        dummy.rotation.set(0, -midA + Math.PI * 0.5, 0);
        dummy.scale.set(1.12, 0.85, 1);
        dummy.updateMatrix();
        archRef.current.setMatrixAt(i, dummy.matrix);

        // Snow-capped inner viaduct parapet ledge
        dummy.position.set(Math.cos(midA) * (r - 1.06), 4.94, Math.sin(midA) * (r - 1.06));
        dummy.rotation.set(0, -midA + Math.PI * 0.5, 0);
        dummy.scale.set(10.5, 0.22, 0.34);
        dummy.updateMatrix();
        parapetRef.current.setMatrixAt(i, dummy.matrix);

        // Mounted cleanly OUTSIDE & BELOW parapet ledge so zero glowing globe ever clips a passing carriage!
        dummy.position.set(Math.cos(a) * (r - 1.28), 4.38, Math.sin(a) * (r - 1.28));
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lampRef.current.setMatrixAt(i, dummy.matrix);
      }
      pierRef.current.instanceMatrix.needsUpdate = true;
      pierCapRef.current.instanceMatrix.needsUpdate = true;
      deckRef.current.instanceMatrix.needsUpdate = true;
      archRef.current.instanceMatrix.needsUpdate = true;
      parapetRef.current.instanceMatrix.needsUpdate = true;
      lampRef.current.instanceMatrix.needsUpdate = true;
    }
  }, []);

  useFrame((state, delta) => {
    if (!isFloorNear(9, 0.85)) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    // Continuous smooth forward glide crossing hero vista
    if (trainRef.current) {
      trainRef.current.rotation.y = -2.42 + Math.sin(t * 0.08) * 0.015 - t * 0.014;
    }

    // Turbulent curling 14-layer wispy fBm steam plume (warm amber ember glow at stack mouth -> cool moonlit mist aloft)
    for (let i = 0; i < steamCount; i++) {
      const sp = steamRefs.current[i];
      if (!sp) continue;
      const phase = (t * 0.42 + i / steamCount) % 1;
      const easeUp = Math.pow(phase, 0.78);
      const lift = easeUp * 4.4;
      const trail = Math.pow(phase, 1.18) * 6.8;
      const curlX = Math.sin(phase * 7.5 + i * 1.9 + t * 0.8) * (0.14 + phase * 0.48);
      const curlY = Math.cos(phase * 5.2 + i * 2.3) * 0.16 * phase;
      sp.position.set(curlX, 2.52 + lift + curlY, 1.48 - trail);
      const sc = 0.72 + phase * 3.85;
      sp.scale.set(sc * (1.12 + (i % 3) * 0.12), sc * (0.68 + (i % 2) * 0.14), 1);
      const mat = sp.material as THREE.SpriteMaterial;
      mat.rotation = i * 0.78 + phase * (i % 2 === 0 ? 1.4 : -1.1);
      mat.opacity = Math.sin(phase * Math.PI) * (0.34 - phase * 0.10);
      if (phase < 0.22) {
        mat.color.set('#E2CEB8');
      } else {
        mat.color.set('#BACAE0');
      }
    }

    // Gentle wind-curled snowfall
    if (snowRef.current) {
      const attr = snowRef.current.geometry.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < snowCount; i++) {
        let y = arr[i * 3 + 1] - snowSpeeds[i] * dt;
        if (y < -1.0) y = 11.8;
        arr[i * 3 + 1] = y;
      }
      attr.needsUpdate = true;
      snowRef.current.rotation.y += dt * 0.018;
    }
  });

  // Train car angular offsets along circular viaduct (r = 19.2): 0=Loco, 1=Tender, 2..5=Pullman coaches
  const cars = useMemo(
    () => [
      { kind: 'loco' as const, ang: 0.0 },
      { kind: 'tender' as const, ang: -0.19 },
      { kind: 'coach' as const, ang: -0.39 },
      { kind: 'coach' as const, ang: -0.59 },
      { kind: 'coach' as const, ang: -0.79 },
      { kind: 'coach' as const, ang: -0.99 },
    ],
    []
  );

  return (
    <CulledFloor floorIdx={9}>
      {/* Textured undulating winter snowfield */}
      <mesh position={[0, -1.4, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[8.5, 72, 64]} />
        <meshStandardMaterial map={pbr.lunarAlbedo} color="#DCE7F3" roughness={0.94} />
      </mesh>

      {/* Instanced arched stone viaduct with chamfered pier caps & exterior corbel lanterns */}
      <instancedMesh ref={pierRef} args={[undefined, undefined, spanCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={new THREE.Vector2(0.35, 0.35)}
          color="#7F8EA3"
          emissive="#18202C"
          emissiveIntensity={0.22}
          roughness={0.92}
        />
      </instancedMesh>
      <instancedMesh ref={pierCapRef} args={[undefined, undefined, spanCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#8E9DB2" emissive="#1A222E" emissiveIntensity={0.20} roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={deckRef} args={[undefined, undefined, spanCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#7C8A9E" emissive="#18202C" emissiveIntensity={0.18} roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={archRef} args={[undefined, undefined, spanCount]} frustumCulled={false}>
        <torusGeometry args={[3.9, 0.44, 6, 14, Math.PI]} />
        <meshStandardMaterial color="#707E92" emissive="#161E2A" emissiveIntensity={0.18} roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={parapetRef} args={[undefined, undefined, spanCount]} frustumCulled={false}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#E2ECF6" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={lampRef} args={[undefined, undefined, spanCount]} frustumCulled={false}>
        <sphereGeometry args={[0.11, 10, 8]} />
        <meshStandardMaterial color="#FFE6B8" emissive="#FFAE42" emissiveIntensity={1.25} />
      </instancedMesh>
      {/* Subtle warm bounce accents below parapet arches (clear of coach walls!) */}
      {[2.09, 2.62, 3.14, 3.66].map((a, idx) => (
        <sprite key={`vl-${idx}`} position={[Math.cos(a) * 17.88, 4.38, Math.sin(a) * 17.88]} scale={[1.35, 1.35, 1]}>
          <spriteMaterial map={headlampGlowTex} color="#FFB852" transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.24} />
        </sprite>
      ))}

      {/* Continuous steel rails ring resting flush on viaduct */}
      {[18.72, 19.68].map((rr) => (
        <mesh key={rr} position={[0, 4.86, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[rr, 0.045, 5, 64]} />
          <meshStandardMaterial color="#3A4048" metalness={0.85} roughness={0.36} />
        </mesh>
      ))}

      {/* Sculpted Multi-Part Imperial Russian Steam Locomotive + Coal Tender + Recessed-Window Pullman Coaches */}
      <group ref={trainRef} position={[0, 4.88, 0]}>
        {cars.map((car, idx) => {
          const r = 19.2;
          return (
            <group key={idx} position={[Math.cos(car.ang) * r, 0, Math.sin(car.ang) * r]} rotation={[0, -car.ang, 0]}>
              {car.kind === 'loco' && (
                <>
                  <mesh geometry={locoKit.boiler}>
                    <meshStandardMaterial color="#344254" emissive="#121822" emissiveIntensity={0.22} roughness={0.44} metalness={0.66} />
                  </mesh>
                  <mesh geometry={locoKit.cab}>
                    <meshStandardMaterial color="#3C4A5C" emissive="#141C26" emissiveIntensity={0.24} roughness={0.58} metalness={0.38} />
                  </mesh>
                  <mesh geometry={locoKit.snow}>
                    <meshStandardMaterial color="#DCE6F2" roughness={0.94} />
                  </mesh>
                  <mesh geometry={locoKit.brass}>
                    <meshStandardMaterial color={BRUSHED_BRASS_HEX} emissive="#423012" emissiveIntensity={0.18} roughness={0.30} metalness={0.88} />
                  </mesh>
                  <mesh geometry={locoKit.iron}>
                    <meshStandardMaterial color="#2C3542" roughness={0.52} metalness={0.68} />
                  </mesh>
                  <mesh geometry={locoKit.cowcatcher}>
                    <meshStandardMaterial color="#7C2D2A" roughness={0.58} metalness={0.38} />
                  </mesh>
                  <mesh geometry={locoKit.glass}>
                    <meshStandardMaterial color="#FFE4A8" emissive="#E89A3C" emissiveIntensity={1.25} roughness={0.22} />
                  </mesh>
                  {/* Restrained firebox ember under cab grate */}
                  <sprite position={[-0.78, 0.56, -1.28]} scale={[1.15, 0.72, 1]}>
                    <spriteMaterial map={headlampGlowTex} color="#FF7A28" transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.36} />
                  </sprite>
                  {/* Blazing headlamp + warm volumetric cone */}
                  <mesh position={[0, 1.62, 2.12]}>
                    <sphereGeometry args={[0.17, 12, 10]} />
                    <meshStandardMaterial color="#FFF6D8" emissive="#FFD070" emissiveIntensity={1.85} />
                  </mesh>
                  <sprite position={[0, 1.62, 2.26]} scale={[2.0, 2.0, 1]}>
                    <spriteMaterial map={headlampGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.62} />
                  </sprite>
                  <mesh position={[0, 1.48, 5.2]} rotation={[-Math.PI * 0.5, 0, 0]}>
                    <cylinderGeometry args={[0.16, 1.55, 6.0, 16, 1, true]} />
                    <primitive object={beamMat} attach="material" />
                  </mesh>
                  {/* Organic 14-layer turbulent curling steam plume */}
                  {Array.from({ length: steamCount }).map((_, si) => (
                    <sprite
                      key={`st-${si}`}
                      ref={(el) => {
                        steamRefs.current[si] = el;
                      }}
                      position={[0, 2.55 + si * 0.28, 1.48 - si * 0.42]}
                    >
                      <spriteMaterial map={steamTex} color="#BACAE0" transparent opacity={0.26} depthWrite={false} />
                    </sprite>
                  ))}
                </>
              )}

              {car.kind === 'tender' && (
                <>
                  {/* Riveted beveled steel tender body + brass stripe + faceted coal mound + twin axles */}
                  <mesh position={[0, 0.74, 0]}>
                    <boxGeometry args={[1.44, 0.90, 2.68]} />
                    <meshStandardMaterial color="#344052" emissive="#121822" emissiveIntensity={0.22} roughness={0.56} metalness={0.52} />
                  </mesh>
                  <mesh position={[0, 1.22, 0]}>
                    <boxGeometry args={[1.54, 0.12, 2.76]} />
                    <meshStandardMaterial color="#404D60" roughness={0.52} metalness={0.56} />
                  </mesh>
                  <mesh position={[0, 1.15, 0]}>
                    <boxGeometry args={[1.48, 0.04, 2.70]} />
                    <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.34} metalness={0.86} />
                  </mesh>
                  <mesh position={[0, 1.32, 0]} scale={[1.18, 0.40, 1.85]}>
                    <dodecahedronGeometry args={[0.56, 0]} />
                    <meshStandardMaterial color="#1E2024" roughness={0.94} />
                  </mesh>
                  {[-0.78, 0.78].map((az) => (
                    <mesh key={`ta-${az}`} position={[0, 0.22, az]} rotation={[0, 0, Math.PI * 0.5]}>
                      <cylinderGeometry args={[0.23, 0.23, 1.56, 12]} />
                      <meshStandardMaterial color="#2C3542" metalness={0.74} roughness={0.44} />
                    </mesh>
                  ))}
                </>
              )}

              {car.kind === 'coach' && (
                <>
                  <mesh geometry={coachKit.body}>
                    <meshStandardMaterial color="#623832" emissive="#1E100E" emissiveIntensity={0.26} roughness={0.62} metalness={0.14} />
                  </mesh>
                  <mesh geometry={coachKit.roof}>
                    <meshStandardMaterial color="#364152" emissive="#121822" emissiveIntensity={0.20} roughness={0.72} metalness={0.28} />
                  </mesh>
                  <mesh geometry={coachKit.snow}>
                    <meshStandardMaterial color="#DCE6F2" roughness={0.94} />
                  </mesh>
                  <mesh geometry={coachKit.metal}>
                    <meshStandardMaterial color="#2F3946" roughness={0.54} metalness={0.66} />
                  </mesh>
                  <mesh geometry={coachKit.brass}>
                    <meshStandardMaterial color={BRUSHED_BRASS_HEX} emissive="#3B2B10" emissiveIntensity={0.18} roughness={0.32} metalness={0.86} />
                  </mesh>
                  <mesh geometry={coachKit.glass}>
                    <meshStandardMaterial color="#F4CB82" emissive="#E4963A" emissiveIntensity={1.08} roughness={0.24} />
                  </mesh>
                </>
              )}
            </group>
          );
        })}
      </group>

      {/* Multi-tiered snow-laden boreal spruce forest clear of viaduct */}
      {/* 2.5D twilight winter forest horizon (Rockwell Kent Maine Coast, CMA 1922.1132 CC0) */}
      <ParallaxHorizonBand
        textureUrl="/textures/backdrops/backdrop_10f_winter.webp"
        floorIdx={9}
        radius={44}
        height={22}
        yOffset={8.4}
        opacity={0.82}
        tintHex="#8AA7CC"
        repeatX={2}
        parallaxY={0.75}
        parallaxRot={0.03}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.pineTreeSnow1}
        transforms={snowSpruceTransforms}
        materialOverride={{ foliageColor: '#213B3D', snowColor: '#DCE8F5', trunkColor: '#4A392E', roughness: 0.92 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.birchTreeSnow1}
        transforms={birchTransforms}
        materialOverride={{ foliageColor: '#3A534E', snowColor: '#E2ECF6', roughness: 0.92 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.rockSnow1}
        transforms={snowRockTransforms}
        materialOverride={{ snowColor: '#DCE8F5', roughness: 0.94 }}
      />

      {/* Soft round falling snowflakes (zero polka dots!) */}
      <points ref={snowRef} geometry={snowGeo} frustumCulled={false}>
        <pointsMaterial map={snowDotTex} color="#FFFFFF" size={0.21} transparent opacity={0.85} depthWrite={false} sizeAttenuation />
      </points>
    </CulledFloor>
  );
};

/** 11F · 马尔克斯 · 马孔多 (Macondo soft sunset clouds, elevated terracotta village & belfry, Zeppelin airship, faceted ice prism & golden butterfly ribbon) */
export const Floor11MarquezMacondo: React.FC = () => {
  const cloudMat = useMemo(() => createCumulusCloudMaterial('#FCE2BE', '#C9A8BC'), []);
  const butterflyMat = useMemo(() => createPaperButterflyMaterial(), []);
  const iceGlowTex = useMemo(() => createSoftGlowTexture('#F2FDFF', '#62C8FF'), []);
  const lanternGlowTex = useMemo(() => createSoftGlowTexture('#FFF2C8', '#FFA83E'), []);
  const mistTex = useMemo(() => createMistBandTexture(), []);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);

  const cloudsRef = useRef<THREE.InstancedMesh>(null);
  const butterfliesRef = useRef<THREE.InstancedMesh>(null);
  const airshipRef = useRef<THREE.Group>(null);
  const propRef = useRef<THREE.Group>(null);
  const iceRef = useRef<THREE.Group>(null);
  const pollenRef = useRef<THREE.Points>(null);

  const cloudCount = 120;
  const butterflyCount = 180;

  const { envelopeGeo, pitchedRoofGeo, riggingGeo, pollenGeo } = useMemo(() => {
    // Classic rounded Zeppelin dirigible profile (never rocket-sharp!)
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 26; i++) {
      const t = i / 26;
      const x = (t - 0.5) * 5.2;
      const r = Math.pow(Math.sin(t * Math.PI), 0.68) * 1.18 * (1 - 0.06 * (1 - t));
      pts.push(new THREE.Vector2(Math.max(0.01, r), x));
    }
    const env = new THREE.LatheGeometry(pts, 32);
    env.rotateZ(-Math.PI * 0.5);

    const roof = new THREE.ConeGeometry(1, 1, 4);
    roof.rotateY(Math.PI * 0.25);

    const linesPos = new Float32Array([
      -1.15, -0.96, 0.44, -0.58, -1.65, 0.22,
      -1.15, -0.96, -0.44, -0.58, -1.65, -0.22,
      0.0, -1.14, 0.5, 0.0, -1.65, 0.22,
      0.0, -1.14, -0.5, 0.0, -1.65, -0.22,
      1.05, -0.96, 0.44, 0.58, -1.65, 0.22,
      1.05, -0.96, -0.44, 0.58, -1.65, -0.22,
    ]);
    const rig = new THREE.BufferGeometry();
    rig.setAttribute('position', new THREE.BufferAttribute(linesPos, 3));

    const pCount = 60;
    const pPos = new Float32Array(pCount * 3);
    for (let i = 0; i < pCount; i++) {
      const a = 2.0 + ((i * 37) % 100) * 0.013;
      const r = 10.5 + ((i * 19) % 100) * 0.095;
      pPos[i * 3] = Math.cos(a) * r;
      pPos[i * 3 + 1] = 3.2 + ((i * 23) % 100) * 0.068;
      pPos[i * 3 + 2] = Math.sin(a) * r;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));

    return { envelopeGeo: env, pitchedRoofGeo: roof, riggingGeo: rig, pollenGeo: pGeo };
  }, []);

  useDispose([cloudMat, butterflyMat, envelopeGeo, pitchedRoofGeo, riggingGeo, pollenGeo]);

  // Keep clouds gently soft & submerged beneath the elevated village mesa
  const cloudSeeds = useMemo(
    () =>
      Array.from({ length: cloudCount }, (_, i) => {
        const a = (i / cloudCount) * Math.PI * 2 * 3 + (i % 5) * 0.11;
        const r = 16.5 + (i % 4) * 6.0;
        const y = -1.6 + (i % 3) * 1.1;
        return {
          a,
          r,
          y,
          sx: 4.8 + (i % 4) * 1.4,
          sy: 0.72 + (i % 3) * 0.22,
          sz: 4.2 + ((i + 1) % 3) * 1.2,
        };
      }),
    []
  );

  const bSeeds = useMemo(
    () =>
      Array.from({ length: butterflyCount }, (_, i) => {
        const isRibbon = i < 120;
        if (isRibbon) {
          const u = i / 120;
          return {
            isRibbon: true,
            u,
            rOff: Math.sin(u * Math.PI * 3.0) * 1.4 + ((i * 17) % 11 - 5) * 0.22,
            yOff: Math.sin(u * Math.PI * 2.0 - 0.3) * 1.0 + ((i * 23) % 9 - 4) * 0.18,
            speed: 0.032 + (i % 5) * 0.006,
            phase: i * 0.65,
            s: 0.42 + (i % 4) * 0.08,
          };
        }
        return {
          isRibbon: false,
          u: (i - 120) / 60,
          rOff: 9.8 + (i % 6) * 1.85,
          yOff: 2.2 + (i % 6) * 1.05,
          speed: 0.14 + (i % 4) * 0.05,
          phase: i * 0.73,
          s: 0.38 + (i % 3) * 0.09,
        };
      }),
    []
  );

  // Elevated Macondo colonial terracotta village cleanly visible above oak credenza!
  const villageHouses = useMemo(
    () => [
      { a: 2.54, r: 19.2, y: 4.95, w: 1.9, h: 1.45, d: 1.7, wall: '#E8D2B2', roof: '#B84B32', rot: 0.16 },
      { a: 2.62, r: 18.4, y: 5.25, w: 1.85, h: 1.65, d: 1.65, wall: '#ECBE88', roof: '#C45938', rot: -0.2 },
      { a: 2.71, r: 19.6, y: 5.15, w: 2.15, h: 1.8, d: 1.85, wall: '#DFB699', roof: '#A6422C', rot: 0.1 },
      { a: 2.80, r: 18.8, y: 4.85, w: 1.75, h: 1.4, d: 1.6, wall: '#F0DFC2', roof: '#C25E3A', rot: -0.14 },
    ],
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    if (!isFloorNear(10, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    butterflyMat.uniforms.uTime.value = t;
    if (cloudsRef.current) {
      for (let i = 0; i < cloudCount; i++) {
        const c = cloudSeeds[i];
        const a = c.a + t * 0.006;
        dummy.position.set(Math.cos(a) * c.r, c.y + Math.sin(t * 0.28 + i) * 0.09, Math.sin(a) * c.r);
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(c.sx, c.sy, c.sz);
        dummy.updateMatrix();
        cloudsRef.current.setMatrixAt(i, dummy.matrix);
      }
      cloudsRef.current.instanceMatrix.needsUpdate = true;
    }
    if (butterfliesRef.current) {
      for (let i = 0; i < butterflyCount; i++) {
        const b = bSeeds[i];
        if (b.isRibbon) {
          const u = (b.u + t * b.speed) % 1;
          const a = 2.02 + u * 1.24;
          const r = 12.2 + b.rOff;
          const y = 5.65 + b.yOff + Math.sin(t * 1.85 + b.phase) * 0.34;
          dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
          dummy.rotation.set(Math.sin(t * 1.4 + b.phase) * 0.18, -a + Math.PI * 0.5, Math.cos(t * 1.1 + b.phase) * 0.2);
          dummy.scale.set(b.s * 1.08, b.s * 0.82, b.s * 1.08);
        } else {
          const a = b.u * Math.PI * 2 + t * b.speed * 0.32;
          dummy.position.set(Math.cos(a) * b.rOff, b.yOff + Math.sin(t * 1.6 + b.phase) * 0.42, Math.sin(a) * b.rOff);
          dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
          dummy.scale.set(b.s, b.s * 0.72, b.s);
        }
        dummy.updateMatrix();
        butterfliesRef.current.setMatrixAt(i, dummy.matrix);
      }
      butterfliesRef.current.instanceMatrix.needsUpdate = true;
    }
    if (airshipRef.current) {
      airshipRef.current.position.y = 8.45 + Math.sin(t * 0.52) * 0.18;
      airshipRef.current.rotation.z = 0.05 + Math.sin(t * 0.34) * 0.025;
    }
    if (propRef.current) {
      propRef.current.rotation.x += dt * 7.5;
    }
    if (iceRef.current) {
      iceRef.current.position.y = 6.05 + Math.sin(t * 0.72) * 0.18;
      iceRef.current.rotation.y += dt * 0.24;
    }
    if (pollenRef.current) {
      pollenRef.current.position.y = Math.sin(t * 0.38) * 0.28;
      pollenRef.current.rotation.y = Math.sin(t * 0.12) * 0.02;
    }
  });

  const airA = 2.40;
  const iceA = 2.20;
  const belfryA = 2.66;

  const { palmTransforms, macondoBushTransforms } = useMemo(() => {
    const palms: NatureInstanceTransform[] = [1.82, 2.08, 2.98, 3.26, 4.45, 5.18, 5.75].map((a, i) => ({
      position: [Math.cos(a) * (17.2 + (i % 3) * 1.4), 0.2, Math.sin(a) * (17.2 + (i % 3) * 1.4)],
      height: 5.7 + (i % 3) * 0.72,
      scaleXZ: 0.96,
      rotationY: a + i * 0.85,
    }));
    const bushes: NatureInstanceTransform[] = [2.46, 2.58, 2.74, 2.86, 2.92, 4.2, 5.0, 5.6].map((a, i) => ({
      position: [Math.cos(a) * (17.8 + (i % 2) * 0.8), i < 5 ? 4.3 : 1.0, Math.sin(a) * (17.8 + (i % 2) * 0.8)],
      height: 1.05 + (i % 3) * 0.22,
      scaleXZ: 1.15,
      rotationY: i * 1.2,
    }));
    return { palmTransforms: palms, macondoBushTransforms: bushes };
  }, []);

  return (
    <CulledFloor floorIdx={10}>
      {/* Soft low-contrast cloud floor + feathered sunset mist sprites (zero hard oval outlines!) */}
      <instancedMesh ref={cloudsRef} args={[undefined, undefined, cloudCount]} frustumCulled={false}>
        <sphereGeometry args={[1, 12, 8]} />
        <primitive object={cloudMat} attach="material" />
      </instancedMesh>
      {[2.05, 2.35, 2.65, 2.95, 3.35, 3.68].map((a, idx) => (
        <sprite
          key={`cl-${idx}`}
          position={[Math.cos(a) * 18.8, idx < 4 ? 3.8 + (idx % 2) * 0.65 : 0.4, Math.sin(a) * 18.8]}
          scale={[13.5, 5.2, 1]}
        >
          <spriteMaterial map={mistTex} color={idx % 2 === 0 ? '#FCE3BE' : '#E7C8D2'} transparent opacity={0.62} depthWrite={false} />
        </sprite>
      ))}

      {/* Elevated Macondo hillside cloud-island & charming terracotta colonial village */}
      <group position={[Math.cos(2.67) * 19.0, 4.35, Math.sin(2.67) * 19.0]} rotation={[0, -2.67 + Math.PI * 0.5, 0]}>
        <mesh scale={[7.8, 0.92, 3.0]}>
          <sphereGeometry args={[1, 20, 12]} />
          <meshStandardMaterial color="#E6C59E" roughness={0.95} />
        </mesh>
      </group>
      {villageHouses.map((h, idx) => (
        <group
          key={`house-${idx}`}
          position={[Math.cos(h.a) * h.r, h.y, Math.sin(h.a) * h.r]}
          rotation={[0, -h.a + Math.PI * 0.5 + h.rot, 0]}
        >
          <mesh position={[0, h.h * 0.5, 0]}>
            <boxGeometry args={[h.w, h.h, h.d]} />
            <meshStandardMaterial map={pbr.travertineAlbedo} color={h.wall} roughness={0.9} />
          </mesh>
          <mesh geometry={pitchedRoofGeo} position={[0, h.h + 0.48, 0]} scale={[h.w * 0.86, 1.05, h.d * 0.86]}>
            <meshStandardMaterial color={h.roof} roughness={0.86} />
          </mesh>
          {[-0.4, 0.4].map((wx) => (
            <mesh key={wx} position={[wx, h.h * 0.54, h.d * 0.51]}>
              <boxGeometry args={[0.28, 0.48, 0.06]} />
              <meshStandardMaterial color="#FFE3A8" emissive="#FFA63E" emissiveIntensity={1.2} />
            </mesh>
          ))}
        </group>
      ))}
      {/* Colonial church belfry cleanly separated right of dirigible with warm terracotta sunset rim */}
      <group position={[Math.cos(belfryA) * 19.2, 5.15, Math.sin(belfryA) * 19.2]} rotation={[0, -belfryA + Math.PI * 0.5, 0]}>
        <mesh position={[0, 1.5, 0]}>
          <boxGeometry args={[1.38, 3.0, 1.38]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#F2E3CA" emissive="#B8824A" emissiveIntensity={0.18} roughness={0.86} />
        </mesh>
        <mesh position={[0, 3.35, 0]}>
          <boxGeometry args={[1.18, 0.78, 1.18]} />
          <meshStandardMaterial color="#E6D2B2" roughness={0.88} />
        </mesh>
        <mesh position={[0, 3.35, 0.6]}>
          <boxGeometry args={[0.42, 0.52, 0.08]} />
          <meshStandardMaterial color="#FFDFA0" emissive="#FF9E38" emissiveIntensity={1.35} />
        </mesh>
        <mesh geometry={pitchedRoofGeo} position={[0, 4.3, 0]} scale={[0.98, 1.28, 0.98]}>
          <meshStandardMaterial color="#A83E28" roughness={0.84} />
        </mesh>
        <mesh position={[0, 5.2, 0]}>
          <cylinderGeometry args={[0.026, 0.036, 0.68, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.25} metalness={0.92} />
        </mesh>
        <mesh position={[0, 5.32, 0]} rotation={[0, 0, Math.PI * 0.5]}>
          <cylinderGeometry args={[0.022, 0.022, 0.38, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.25} metalness={0.92} />
        </mesh>
        <sprite position={[0, 3.35, 0.75]} scale={[2.1, 2.1, 1]}>
          <spriteMaterial map={lanternGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.44} />
        </sprite>
      </group>

      {/* Hero Classic Brass-Banded Zeppelin Airship framed cleanly above-left of village */}
      <group
        ref={airshipRef}
        position={[Math.cos(airA) * 14.6, 8.45, Math.sin(airA) * 14.6]}
        rotation={[0, -airA + Math.PI * 0.36, 0.05]}
        scale={0.92}
      >
        <mesh geometry={envelopeGeo}>
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#F7EFE0" roughness={0.78} />
        </mesh>
        <mesh rotation={[0, Math.PI * 0.5, 0]}>
          <torusGeometry args={[1.18, 0.05, 10, 40]} />
          <meshStandardMaterial color="#9E4232" roughness={0.68} />
        </mesh>
        {[-1.52, -0.78, 0.78, 1.52].map((rx, idx) => {
          const rad = idx === 1 || idx === 2 ? 1.12 : 0.9;
          return (
            <mesh key={idx} position={[rx, 0, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <torusGeometry args={[rad, 0.026, 8, 36]} />
              <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughnessMap={pbr.brassRoughness} roughness={0.3} metalness={0.9} />
            </mesh>
          );
        })}
        <mesh position={[2.68, 0, 0]} rotation={[0, 0, -Math.PI * 0.5]}>
          <coneGeometry args={[0.16, 0.42, 14]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.92} />
        </mesh>
        {/* Refined muted oxblood & ochre brass-trimmed rudder fins */}
        <mesh position={[-1.96, 0.74, 0]} rotation={[0, 0, 0.2]}>
          <boxGeometry args={[1.05, 0.62, 0.055]} />
          <meshStandardMaterial color="#A24234" roughness={0.8} />
        </mesh>
        <mesh position={[-2.48, 0.78, 0]} rotation={[0, 0, 0.2]}>
          <boxGeometry args={[0.08, 0.66, 0.085]} />
          <meshStandardMaterial color="#E6C67A" emissive="#B88C38" emissiveIntensity={0.32} roughness={0.28} metalness={0.92} />
        </mesh>
        <mesh position={[-1.96, -0.68, 0]} rotation={[0, 0, -0.2]}>
          <boxGeometry args={[0.96, 0.56, 0.055]} />
          <meshStandardMaterial color="#A24234" roughness={0.8} />
        </mesh>
        <mesh position={[-1.96, 0, 0.68]} rotation={[0, 0.16, 0]}>
          <boxGeometry args={[0.98, 0.055, 0.64]} />
          <meshStandardMaterial color="#C8935B" roughness={0.78} />
        </mesh>
        <mesh position={[-1.96, 0, -0.68]} rotation={[0, -0.16, 0]}>
          <boxGeometry args={[0.98, 0.055, 0.64]} />
          <meshStandardMaterial color="#C8935B" roughness={0.78} />
        </mesh>
        <lineSegments geometry={riggingGeo}>
          <lineBasicMaterial color="#4A3A28" transparent opacity={0.68} />
        </lineSegments>
        <mesh position={[0, -1.84, 0]}>
          <boxGeometry args={[1.82, 0.48, 0.62]} />
          <meshStandardMaterial map={pbr.oakAlbedo} color="#7A4C2C" roughness={0.74} />
        </mesh>
        <mesh position={[0, -1.56, 0]}>
          <boxGeometry args={[1.92, 0.08, 0.7]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.32} metalness={0.88} />
        </mesh>
        {[-0.56, -0.19, 0.19, 0.56].map((wx) => (
          <React.Fragment key={wx}>
            <mesh position={[wx, -1.82, 0.32]}>
              <boxGeometry args={[0.21, 0.19, 0.04]} />
              <meshStandardMaterial color="#FFF0C4" emissive="#FFA83E" emissiveIntensity={1.55} />
            </mesh>
            <mesh position={[wx, -1.82, -0.32]}>
              <boxGeometry args={[0.21, 0.19, 0.04]} />
              <meshStandardMaterial color="#FFF0C4" emissive="#FFA83E" emissiveIntensity={1.55} />
            </mesh>
          </React.Fragment>
        ))}
        <group ref={propRef} position={[-1.06, -1.84, 0]}>
          <mesh rotation={[0, 0, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.07, 0.07, 0.22, 10]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.92} />
          </mesh>
          <mesh>
            <boxGeometry args={[0.04, 0.88, 0.13]} />
            <meshStandardMaterial color="#E0BE74" roughness={0.3} metalness={0.9} />
          </mesh>
          <mesh rotation={[Math.PI * 0.5, 0, 0]}>
            <boxGeometry args={[0.04, 0.88, 0.13]} />
            <meshStandardMaterial color="#E0BE74" roughness={0.3} metalness={0.9} />
          </mesh>
        </group>
      </group>

      {/* Faceted Glowing Macondo Ice-Crystal Cluster on left-center vista */}
      <group ref={iceRef} position={[Math.cos(iceA) * 13.4, 6.05, Math.sin(iceA) * 13.4]}>
        <sprite scale={[4.2, 4.2, 1]}>
          <spriteMaterial map={iceGlowTex} transparent blending={THREE.AdditiveBlending} depthWrite={false} opacity={0.5} />
        </sprite>
        <mesh rotation={[0.18, 0.35, -0.14]}>
          <octahedronGeometry args={[0.88, 0]} />
          <meshStandardMaterial color="#C8F0FF" emissive="#42B2F5" emissiveIntensity={0.62} transparent opacity={0.78} roughness={0.08} metalness={0.28} />
        </mesh>
        <mesh position={[0.48, -0.22, 0.2]} rotation={[-0.3, 0.9, 0.42]} scale={[0.46, 0.88, 0.46]}>
          <octahedronGeometry args={[0.78, 0]} />
          <meshStandardMaterial color="#E2F8FF" emissive="#6AC8FF" emissiveIntensity={0.55} transparent opacity={0.76} roughness={0.08} metalness={0.26} />
        </mesh>
        <mesh position={[-0.44, -0.16, -0.18]} rotation={[0.42, -0.6, -0.35]} scale={[0.42, 0.82, 0.42]}>
          <octahedronGeometry args={[0.74, 0]} />
          <meshStandardMaterial color="#D6F4FF" emissive="#58BFFF" emissiveIntensity={0.52} transparent opacity={0.74} roughness={0.08} metalness={0.24} />
        </mesh>
      </group>

      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.palmTree1}
        transforms={palmTransforms}
        materialOverride={{ foliageColor: '#4E7A48', trunkColor: '#6C4F38', roughness: 0.9 }}
      />
      <InstancedNatureGLB
        url={NATURE_MODEL_PATHS.bush1}
        transforms={macondoBushTransforms}
        materialOverride={{ foliageColor: '#567B42', roughness: 0.92 }}
      />
      <instancedMesh ref={butterfliesRef} args={[undefined, undefined, butterflyCount]} frustumCulled={false}>
        <planeGeometry args={[1, 0.65, 2, 1]} />
        <primitive object={butterflyMat} attach="material" />
      </instancedMesh>
      <points ref={pollenRef} geometry={pollenGeo} frustumCulled={false}>
        <pointsMaterial map={lanternGlowTex} color="#FFE4A4" size={0.24} transparent opacity={0.58} depthWrite={false} blending={THREE.AdditiveBlending} sizeAttenuation />
      </points>
    </CulledFloor>
  );
};

/** 12F · 菲茨杰拉德 · 绿光 (3D stepped Art Deco Chrysler/Empire skyline + X-braced timber Gatsby pier & bronze mullioned lantern + undulating Long Island Sound bay) */
export const Floor12FitzgeraldDeco: React.FC = () => {
  const dockA = 2.48;
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const stoneNormalScale = useMemo(() => new THREE.Vector2(0.32, 0.32), []);
  const beamMat = useMemo(() => createVolumetricBeamMaterial('#F7D894', 0.036, 2.6), []);
  const emeraldGlowTex = useMemo(() => createSoftGlowTexture('#D8FFF0', '#16E888'), []);
  const waterMat = useMemo(() => createLongIslandBayWaterMaterial(dockA), [dockA]);

  const empireKit = useMemo(() => buildArtDecoTowerKit('empire'), []);
  const chryslerKit = useMemo(() => buildArtDecoTowerKit('chrysler'), []);
  const pierKit = useMemo(() => buildGatsbyPierKit(), []);

  // Shared nocturnal-calibrated materials for the 3D Art Deco skyline
  const stoneMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#526074',
        normalMap: pbr.travertineNormal,
        normalScale: stoneNormalScale,
        roughness: 0.72,
        metalness: 0.14,
      }),
    [pbr.travertineNormal, stoneNormalScale]
  );
  const frameMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#1E2530',
        roughness: 0.42,
        metalness: 0.72,
      }),
    []
  );
  const empireCrownMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#C2A264',
        emissive: '#3D2B10',
        emissiveIntensity: 0.18,
        roughness: 0.28,
        metalness: 0.86,
      }),
    []
  );
  const chryslerCrownMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#B4BCC6',
        emissive: '#342E24',
        emissiveIntensity: 0.20,
        roughness: 0.36,
        metalness: 0.66,
      }),
    []
  );
  const glassDarkMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#101C2E',
        emissive: '#091424',
        emissiveIntensity: 0.16,
        roughness: 0.14,
        metalness: 0.82,
      }),
    []
  );
  const glassWarmMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#ECC886',
        emissive: '#E5A64A',
        emissiveIntensity: 0.72,
        roughness: 0.24,
        metalness: 0.25,
      }),
    []
  );
  const glassAmberMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#9A6F42',
        emissive: '#B67632',
        emissiveIntensity: 0.42,
        roughness: 0.28,
        metalness: 0.28,
      }),
    []
  );

  // Curated Manhattan skyline placement (open bay channel around dockA = 2.48 rad)
  const { empireTransforms, chryslerTransforms } = useMemo(() => {
    interface TowerSpec {
      a: number;
      r: number;
      w: number;
      sy: number;
      yOff: number;
      yawOff?: number;
    }
    const empire: TowerSpec[] = [
      // Right-center hero tower visible right above the climbing staircase in 12f_hero
      { a: 2.16, r: 23.8, w: 4.5, sy: 0.90, yOff: -0.25, yawOff: 0.18 },
      // Lower-right waterfront tower descending right into the waves under the stairs
      { a: 1.56, r: 22.0, w: 4.2, sy: 0.78, yOff: -0.55, yawOff: -0.14 },
      // Flanking midground & 360° skyline towers
      { a: 3.16, r: 26.8, w: 4.6, sy: 0.88, yOff: -0.2 },
      { a: 3.82, r: 27.6, w: 4.8, sy: 0.96, yOff: 0.0 },
      { a: 4.54, r: 25.4, w: 4.3, sy: 0.82, yOff: -0.3 },
      { a: 5.22, r: 28.2, w: 4.7, sy: 0.92, yOff: -0.1 },
      { a: 5.88, r: 24.8, w: 4.4, sy: 0.84, yOff: -0.25 },
      { a: 0.46, r: 26.2, w: 4.6, sy: 0.90, yOff: -0.2 },
      { a: 1.12, r: 30.8, w: 4.8, sy: 0.98, yOff: 0.0 },
    ];
    const chrysler: TowerSpec[] = [
      // Left foreground hero Chrysler tower framing Gatsby's pier cleanly below the top-left poem!
      { a: 2.90, r: 24.6, w: 4.3, sy: 0.72, yOff: -0.35, yawOff: -0.18 },
      // Tall upper-right Chrysler companion tower behind the Empire hero
      { a: 1.92, r: 27.4, w: 4.3, sy: 0.96, yOff: -0.12, yawOff: 0.12 },
      // Distant misty backdrop silhouettes catching the 12m layered fog
      { a: 2.52, r: 44.5, w: 5.4, sy: 1.08, yOff: -0.35 },
      { a: 3.48, r: 31.2, w: 4.5, sy: 0.92, yOff: -0.2 },
      { a: 4.18, r: 24.6, w: 4.2, sy: 0.78, yOff: -0.4 },
      { a: 4.88, r: 29.4, w: 4.6, sy: 0.94, yOff: -0.15 },
      { a: 5.56, r: 26.0, w: 4.3, sy: 0.86, yOff: -0.25 },
      { a: 0.14, r: 28.4, w: 4.6, sy: 0.92, yOff: -0.1 },
      { a: 0.80, r: 25.2, w: 4.2, sy: 0.80, yOff: -0.35 },
    ];
    const toMats = (specs: TowerSpec[]) => {
      const dummy = new THREE.Object3D();
      return specs.map((s) => {
        dummy.position.set(Math.cos(s.a) * s.r, s.yOff, Math.sin(s.a) * s.r);
        dummy.rotation.set(0, -s.a + (s.yawOff ?? 0), 0);
        dummy.scale.set(s.w, s.sy, s.w);
        dummy.updateMatrix();
        return dummy.matrix.clone();
      });
    };
    return {
      empireTransforms: toMats(empire),
      chryslerTransforms: toMats(chrysler),
    };
  }, []);

  const searchRef = useRef<THREE.Group>(null);
  const greenOrbRef = useRef<THREE.Mesh>(null);
  const greenGlowRef = useRef<THREE.Sprite>(null);
  const empireRefs = useRef<Array<THREE.InstancedMesh | null>>([]);
  const chryslerRefs = useRef<Array<THREE.InstancedMesh | null>>([]);

  useDispose([
    beamMat,
    waterMat,
    emeraldGlowTex,
    stoneMat,
    frameMat,
    empireCrownMat,
    chryslerCrownMat,
    glassDarkMat,
    glassWarmMat,
    glassAmberMat,
    empireKit.stone,
    empireKit.frame,
    empireKit.crown,
    empireKit.glassDark,
    empireKit.glassWarm,
    empireKit.glassAmber,
    chryslerKit.stone,
    chryslerKit.frame,
    chryslerKit.crown,
    chryslerKit.glassDark,
    chryslerKit.glassWarm,
    chryslerKit.glassAmber,
    pierKit.woodLight,
    pierKit.woodDark,
    pierKit.iron,
    pierKit.wetCollars,
    pierKit.rope,
    pierKit.brassTrim,
    pierKit.lanternBronze,
    pierKit.lanternGlass,
    pierKit.seawallStone,
    pierKit.seawallEarth,
  ]);

  useEffect(() => {
    for (const mesh of empireRefs.current) {
      if (!mesh) continue;
      empireTransforms.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true;
    }
    for (const mesh of chryslerRefs.current) {
      if (!mesh) continue;
      chryslerTransforms.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.instanceMatrix.needsUpdate = true;
    }
  }, [empireTransforms, chryslerTransforms]);

  useFrame((state) => {
    if (!isFloorNear(11, 0.85)) return;
    const t = state.clock.elapsedTime;
    waterMat.uniforms.uTime.value = t;
    if (searchRef.current) {
      searchRef.current.rotation.y = Math.sin(t * 0.28) * 0.18;
    }
    if (greenOrbRef.current) {
      greenOrbRef.current.scale.setScalar(1.0 + Math.sin(t * 2.1) * 0.08);
    }
    if (greenGlowRef.current) {
      const s = 1.45 + Math.sin(t * 2.1) * 0.18;
      greenGlowRef.current.scale.set(s, s, 1);
    }
  });

  const empireLayers = [
    { geo: empireKit.stone, mat: stoneMat },
    { geo: empireKit.frame, mat: frameMat },
    { geo: empireKit.crown, mat: empireCrownMat },
    { geo: empireKit.glassDark, mat: glassDarkMat },
    { geo: empireKit.glassWarm, mat: glassWarmMat },
    { geo: empireKit.glassAmber, mat: glassAmberMat },
  ];
  const chryslerLayers = [
    { geo: chryslerKit.stone, mat: stoneMat },
    { geo: chryslerKit.frame, mat: frameMat },
    { geo: chryslerKit.crown, mat: chryslerCrownMat },
    { geo: chryslerKit.glassDark, mat: glassDarkMat },
    { geo: chryslerKit.glassWarm, mat: glassWarmMat },
    { geo: chryslerKit.glassAmber, mat: glassAmberMat },
  ];

  return (
    <CulledFloor floorIdx={11}>
      {/* Animated undulating Long Island Sound bay water with Fresnel moonlight & skyline/green-light reflections */}
      <mesh position={[0, -1.6, 0]} rotation={[-Math.PI / 2, 0, 0]} material={waterMat}>
        <ringGeometry args={[0.1, 86, 128, 36]} />
      </mesh>

      {/* Instanced Empire State–inspired stepped Art Deco towers (6 draw calls for 9 towers!) */}
      {empireLayers.map((layer, idx) => (
        <instancedMesh
          key={`emp-${idx}`}
          ref={(el) => {
            empireRefs.current[idx] = el;
          }}
          args={[layer.geo, layer.mat, empireTransforms.length]}
          frustumCulled={false}
        />
      ))}

      {/* Instanced Chrysler-inspired terraced Art Deco arch-crown towers (6 draw calls for 9 towers!) */}
      {chryslerLayers.map((layer, idx) => (
        <instancedMesh
          key={`chr-${idx}`}
          ref={(el) => {
            chryslerRefs.current[idx] = el;
          }}
          args={[layer.geo, layer.mat, chryslerTransforms.length]}
          frustumCulled={false}
        />
      ))}

      {/* Grounded Gatsby timber trestle pier, X-braces, bollards, bronze mullioned emerald beacon & Long Island seawall */}
      <group
        position={[Math.cos(dockA) * 15.8, 0, Math.sin(dockA) * 15.8]}
        rotation={[0, -dockA + Math.PI * 0.5, 0]}
      >
        <mesh geometry={pierKit.woodLight}>
          <meshStandardMaterial color="#806042" roughness={0.84} metalness={0.04} />
        </mesh>
        <mesh geometry={pierKit.woodDark}>
          <meshStandardMaterial color="#3E2C1E" roughness={0.90} metalness={0.04} />
        </mesh>
        <mesh geometry={pierKit.wetCollars}>
          <meshStandardMaterial color="#1B1815" roughness={0.22} metalness={0.18} />
        </mesh>
        <mesh geometry={pierKit.iron}>
          <meshStandardMaterial color="#232830" roughness={0.44} metalness={0.82} />
        </mesh>
        <mesh geometry={pierKit.rope}>
          <meshStandardMaterial color="#9E8760" roughness={0.95} metalness={0.0} />
        </mesh>
        <mesh geometry={pierKit.brassTrim}>
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.88} />
        </mesh>
        <mesh geometry={pierKit.lanternBronze}>
          <meshStandardMaterial color="#4E402E" emissive="#1A140C" emissiveIntensity={0.22} roughness={0.34} metalness={0.86} />
        </mesh>
        <mesh geometry={pierKit.lanternGlass}>
          <meshStandardMaterial
            color="#A8FFE4"
            emissive="#1CE486"
            emissiveIntensity={0.34}
            transparent
            opacity={0.36}
            roughness={0.08}
            metalness={0.15}
            depthWrite={false}
          />
        </mesh>
        <mesh geometry={pierKit.seawallStone}>
          <meshStandardMaterial
            color="#4C5664"
            normalMap={pbr.basaltNormal}
            normalScale={stoneNormalScale}
            roughness={0.82}
            metalness={0.08}
          />
        </mesh>
        <mesh geometry={pierKit.seawallEarth}>
          <meshStandardMaterial color="#1B2A26" roughness={0.96} metalness={0.02} />
        </mesh>

        {/* Inner Fresnel prism rings + softly pulsing emerald light core inside the bronze grille */}
        {[7.02, 7.18, 7.34].map((ry) => (
          <mesh key={`fresnel-${ry}`} position={[0, ry, -2.18]} rotation={[Math.PI * 0.5, 0, 0]}>
            <torusGeometry args={[0.20, 0.024, 8, 18]} />
            <meshStandardMaterial color="#D8FFF0" emissive="#1CEB88" emissiveIntensity={1.6} roughness={0.08} />
          </mesh>
        ))}
        <mesh ref={greenOrbRef} position={[0, 7.18, -2.18]}>
          <sphereGeometry args={[0.17, 20, 20]} />
          <meshStandardMaterial color="#E6FFF4" emissive="#18EB86" emissiveIntensity={2.0} roughness={0.1} />
        </mesh>
        <sprite ref={greenGlowRef} position={[0, 7.18, -2.18]} scale={[1.42, 1.42, 1]}>
          <spriteMaterial
            map={emeraldGlowTex}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
            opacity={0.34}
          />
        </sprite>
        {/* Warm-emerald beacon illumination revealing bronze cage, bollards & timber plank gaps */}
        <pointLight position={[0, 7.18, -1.92]} intensity={1.85} distance={10.5} decay={2} color="#3CEB9A" />
      </group>

      {/* Subtle jazz-age sweeping searchlights */}
      <group ref={searchRef}>
        {[0.8, 2.38, 4.4].map((a, idx) => (
          <mesh key={idx} position={[Math.cos(a) * 19, 6.5, Math.sin(a) * 19]} rotation={[0.4, -a, -0.28]}>
            <cylinderGeometry args={[0.42, 2.5, 28, 20, 1, true]} />
            <primitive object={beamMat} attach="material" />
          </mesh>
        ))}
      </group>
    </CulledFloor>
  );
};
