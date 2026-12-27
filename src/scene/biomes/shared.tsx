import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { cameraTelemetry } from '../../store/useLibraryStore';
import { FORMA_MODEL_PATHS, useEnhancedGLTF } from '../FormaAssets';
import { getProceduralPBRSuite } from '../pbrTextures';
import { VISUAL_TOKENS } from '../visualTokens';

export const FH = VISUAL_TOKENS.spiral.floorHeight;
export const STONE_NORMAL_SCALE = new THREE.Vector2(0.72, 0.72);
export const SOFT_CURB_NORMAL_SCALE = new THREE.Vector2(0.48, 0.48);
export const SAND_NORMAL_SCALE = new THREE.Vector2(0.42, 0.42);

export type ExtendedPBRSuite = ReturnType<typeof getProceduralPBRSuite> & {
  travertineNormal?: THREE.Texture;
  travertineRoughness?: THREE.Texture;
  basaltAlbedo?: THREE.Texture;
  basaltNormal?: THREE.Texture;
  basaltRoughness?: THREE.Texture;
  plasterAlbedo?: THREE.Texture;
  plasterNormal?: THREE.Texture;
  plasterRoughness?: THREE.Texture;
};

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Deterministic sculpted terraced & dune-rippled heightfield for 1F seabed */
export function getSeabedHeight(x: number, z: number): number {
  const r = Math.hypot(x, z);
  const basinMask = smoothstep(4.2, 8.0, r);
  const step1 = smoothstep(7.2, 8.4, r) * 0.28;
  const step2 = smoothstep(12.2, 13.6, r) * 0.34;
  const step3 = smoothstep(17.8, 19.6, r) * 0.42;
  const terrace = step1 + step2 + step3;
  const dunes =
    Math.sin(x * 0.34 + Math.cos(z * 0.22) * 1.45) * 0.34 +
    Math.cos(z * 0.42 - Math.sin(x * 0.31) * 1.15) * 0.24 +
    Math.sin((x * 0.72 + z * 0.48)) * 0.14 +
    Math.cos((x * 0.38 - z * 0.85)) * 0.08;
  const bowl = smoothstep(22.0, 75.0, r) * 1.15;
  const wallFlatMask = 1.0 - smoothstep(8.2, 9.0, r) * (1.0 - smoothstep(10.0, 11.2, r)) * 0.72;
  return -0.08 + basinMask * (terrace + dunes * wallFlatMask + bowl);
}

/**
 * Builds a sloped helical travertine retaining wall anchored flat into y = -1.35m seabed
 * whose beveled top tracks the exact rising underside of the 1F spiral bookcase.
 */
export function buildSlopedRetainingWallGeo(
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number,
  segs = 36
): THREE.BufferGeometry {
  const endTurns = (VISUAL_TOKENS.spiral.totalFloors - 1) * VISUAL_TOKENS.spiral.turnsPerFloor * 0.952;
  const endHeight = (VISUAL_TOKENS.spiral.totalFloors - 1) * FH * 0.952;
  const startRad = (startDeg * Math.PI) / 180;
  const endRad = (endDeg * Math.PI) / 180;
  const botY = -1.35;

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const rings: Array<{ cos: number; sin: number; topY: number; u: number }> = [];
  for (let s = 0; s <= segs; s++) {
    const a = startRad + (s / segs) * (endRad - startRad);
    const rise = a > 0 ? (a / (Math.PI * 2 * endTurns)) * endHeight : 0;
    rings.push({ cos: Math.cos(a), sin: Math.sin(a), topY: 0.14 + rise, u: (s / segs) * 4.5 });
  }

  const addQuadStrip = (
    getP0: (r: (typeof rings)[0]) => [number, number, number],
    getP1: (r: (typeof rings)[0]) => [number, number, number],
    getN: (r: (typeof rings)[0]) => [number, number, number],
    flip = false
  ) => {
    const baseV = positions.length / 3;
    for (let s = 0; s <= segs; s++) {
      const r = rings[s];
      const p0 = getP0(r);
      const p1 = getP1(r);
      const n = getN(r);
      positions.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
      normals.push(n[0], n[1], n[2], n[0], n[1], n[2]);
      uvs.push(r.u, 0, r.u, 1);
    }
    for (let s = 0; s < segs; s++) {
      const a = baseV + s * 2;
      if (flip) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      else indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  };

  addQuadStrip((r) => [r.cos * innerR, r.topY, r.sin * innerR], (r) => [r.cos * outerR, r.topY, r.sin * outerR], () => [0, 1, 0]);
  addQuadStrip((r) => [r.cos * innerR, botY, r.sin * innerR], (r) => [r.cos * innerR, r.topY, r.sin * innerR], (r) => [-r.cos, 0, -r.sin]);
  addQuadStrip((r) => [r.cos * outerR, r.topY, r.sin * outerR], (r) => [r.cos * outerR, botY, r.sin * outerR], (r) => [r.cos, 0, r.sin]);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a clean quad-strip circular or annular travertine slab (or partial arc)
 * with optional single-chamfer beveled top trim and planar XZ UVs.
 */
export function buildCleanRingSlabGeometry(
  innerR: number,
  outerR: number,
  depth: number,
  bevel = 0.025,
  startAngle = 0,
  endAngle = Math.PI * 2,
  radialSegs = 36,
  uvScale = 0.12
): THREE.BufferGeometry {
  const span = endAngle - startAngle;
  const isFull = Math.abs(span - Math.PI * 2) < 1e-4;
  const b = bevel > 0 ? Math.min(bevel, depth * 0.42, (outerR - innerR) * 0.25) : 0;

  const profile: Array<[number, number]> = [];
  if (innerR <= 0.001) {
    profile.push([0, 0]);
    if (b > 0) {
      profile.push([outerR - b, 0]);
      profile.push([outerR, -b]);
    } else {
      profile.push([outerR, 0]);
    }
    profile.push([outerR, -depth]);
  } else {
    profile.push([innerR, -depth]);
    if (b > 0) {
      profile.push([innerR, -b]);
      profile.push([innerR + b, 0]);
      profile.push([outerR - b, 0]);
      profile.push([outerR, -b]);
    } else {
      profile.push([innerR, 0]);
      profile.push([outerR, 0]);
    }
    profile.push([outerR, -depth]);
  }

  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let p = 0; p < profile.length - 1; p++) {
    const [r0, y0] = profile[p];
    const [r1, y1] = profile[p + 1];
    const dr = r1 - r0;
    const dy = y1 - y0;
    const segLen = Math.hypot(dr, dy) || 1e-5;
    const nr = -dy / segLen;
    const ny = dr / segLen;
    const isTopFace = Math.abs(ny) > 0.55;

    const baseVert = positions.length / 3;
    for (let s = 0; s <= radialSegs; s++) {
      const a = startAngle + (s / radialSegs) * span;
      const cosA = Math.cos(a);
      const sinA = Math.sin(a);

      const x0 = cosA * r0;
      const z0 = sinA * r0;
      const x1 = cosA * r1;
      const z1 = sinA * r1;

      positions.push(x0, y0, z0, x1, y1, z1);
      normals.push(cosA * nr, ny, sinA * nr, cosA * nr, ny, sinA * nr);

      if (isTopFace) {
        uvs.push(x0 * uvScale + 0.5, z0 * uvScale + 0.5, x1 * uvScale + 0.5, z1 * uvScale + 0.5);
      } else {
        const arcU = a * ((r0 + r1) * 0.5) * uvScale;
        uvs.push(arcU, y0 * uvScale * 2.0, arcU, y1 * uvScale * 2.0);
      }
    }

    for (let s = 0; s < radialSegs; s++) {
      const a = baseVert + s * 2;
      const bIdx = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, c, bIdx, bIdx, c, d);
    }
  }

  if (!isFull && innerR > 0.001) {
    const addEndCap = (angle: number, flip: boolean) => {
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const nx = flip ? sinA : -sinA;
      const nz = flip ? -cosA : cosA;
      const v0 = positions.length / 3;
      const corners: Array<[number, number]> = [
        [innerR, -depth],
        [innerR, 0],
        [outerR, 0],
        [outerR, -depth],
      ];
      for (const [cr, cy] of corners) {
        positions.push(cosA * cr, cy, sinA * cr);
        normals.push(nx, 0, nz);
        uvs.push(cr * uvScale, cy * uvScale * 2.0);
      }
      if (flip) {
        indices.push(v0, v0 + 1, v0 + 2, v0, v0 + 2, v0 + 3);
      } else {
        indices.push(v0, v0 + 2, v0 + 1, v0, v0 + 3, v0 + 2);
      }
    };
    addEndCap(startAngle, true);
    addEndCap(endAngle, false);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

/** Curved travertine stairwell bulkhead wall enclosing descending 1F stair spine beneath 2F plaza */
export function buildStairBulkheadGeo(
  innerR = 5.56,
  outerR = 5.74,
  startDeg = -48,
  endDeg = 10,
  radialSegs = 22
): THREE.BufferGeometry {
  return buildCleanRingSlabGeometry(
    innerR,
    outerR,
    1.55,
    0.025,
    (startDeg * Math.PI) / 180,
    (endDeg * Math.PI) / 180,
    radialSegs,
    0.14
  );
}

/** Builds a low sloped wet-sand contact skirt around 1F reef boulders */
export function buildBoulderSkirtGeometry(radialSegs = 24): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0.32, 0.11),
    new THREE.Vector2(0.95, 0.02),
    new THREE.Vector2(1.48, -0.18),
  ];
  const geo = new THREE.LatheGeometry(pts, radialSegs);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, pos.getX(i) * 0.42 + 0.5, pos.getZ(i) * 0.42 + 0.5);
  }
  uv.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an organic multi-frond kelp cluster:
 * tapered ribbed curved TubeGeometry stalk + 4 curved 3-segment-wide tapered leaf blades + basal holdfast.
 */
export function buildKelpClusterGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const appendPart = (part: THREE.BufferGeometry) => {
    const pPos = part.attributes.position;
    const pNorm = part.attributes.normal;
    const pUv = part.attributes.uv;
    const pIdx = part.index;
    const offset = positions.length / 3;

    for (let i = 0; i < pPos.count; i++) {
      positions.push(pPos.getX(i), pPos.getY(i), pPos.getZ(i));
      normals.push(pNorm.getX(i), pNorm.getY(i), pNorm.getZ(i));
      uvs.push(pUv ? pUv.getX(i) : 0, pUv ? pUv.getY(i) : 0);
    }
    if (pIdx) {
      for (let i = 0; i < pIdx.count; i++) {
        indices.push(offset + pIdx.getX(i));
      }
    } else {
      for (let i = 0; i < pPos.count; i++) {
        indices.push(offset + i);
      }
    }
    part.dispose();
  };

  const holdfast = new THREE.SphereGeometry(0.052, 10, 6);
  const hfPos = holdfast.attributes.position;
  for (let i = 0; i < hfPos.count; i++) {
    const x = hfPos.getX(i);
    const y = hfPos.getY(i);
    const z = hfPos.getZ(i);
    const angle = Math.atan2(z, x);
    const flute = 1.0 + 0.22 * Math.cos(angle * 5.0);
    hfPos.setXYZ(i, x * flute * 1.15, y * 0.55 - 0.01, z * flute * 1.15);
  }
  holdfast.computeVertexNormals();
  appendPart(holdfast);

  const stalkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(0.022, 0.28, 0.014),
    new THREE.Vector3(-0.018, 0.64, -0.016),
    new THREE.Vector3(0.012, 0.96, 0.01),
  ]);
  const tubularSegs = 18;
  const radialSegs = 7;
  const stalk = new THREE.TubeGeometry(stalkCurve, tubularSegs, 1.0, radialSegs, false);
  const stPos = stalk.attributes.position;
  const ringStride = radialSegs + 1;
  for (let s = 0; s <= tubularSegs; s++) {
    const t = s / tubularSegs;
    const center = stalkCurve.getPointAt(t);
    const radius = 0.018 * (1 - t * 0.78) * (1 + 0.11 * Math.sin(t * 28.0));
    for (let r = 0; r < ringStride; r++) {
      const idx = s * ringStride + r;
      const dx = stPos.getX(idx) - center.x;
      const dy = stPos.getY(idx) - center.y;
      const dz = stPos.getZ(idx) - center.z;
      stPos.setXYZ(idx, center.x + dx * radius, center.y + dy * radius, center.z + dz * radius);
    }
  }
  stalk.computeVertexNormals();
  appendPart(stalk);

  const bladeConfigs = [
    { yaw: 0.2, attachY: 0.14, len: 0.54, splay: 0.14, phase: 0.0 },
    { yaw: 1.82, attachY: 0.29, len: 0.64, splay: 0.17, phase: 1.4 },
    { yaw: 3.45, attachY: 0.45, len: 0.56, splay: 0.15, phase: 2.7 },
    { yaw: 5.05, attachY: 0.62, len: 0.44, splay: 0.12, phase: 4.1 },
  ];

  for (const cfg of bladeConfigs) {
    const blade = new THREE.PlaneGeometry(0.135, 1, 3, 12);
    const pos = blade.attributes.position;
    const attachPt = stalkCurve.getPointAt(Math.min(0.95, cfg.attachY));
    const cosY = Math.cos(cfg.yaw);
    const sinY = Math.sin(cfg.yaw);

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const ly = pos.getY(i);
      const t = ly + 0.5;
      const widthEnv = Math.pow(Math.sin(t * Math.PI * 0.92 + 0.06), 0.72) * (1 - t * 0.35);
      const bx = lx * widthEnv;
      const edgeNorm = Math.abs(lx) / 0.0675;
      const cupZ = -edgeNorm * 0.014 + Math.sin(t * 16.0 + cfg.phase) * 0.008 * edgeNorm;
      const outArc = cfg.splay * Math.sin(t * Math.PI * 0.72) + Math.sin(t * Math.PI * 1.9 + cfg.phase) * 0.025 * t;
      const upY = t * cfg.len * (1.0 - 0.18 * t * t);
      const twist = t * 0.45;
      const tx = bx * Math.cos(twist) - cupZ * Math.sin(twist);
      const tz = bx * Math.sin(twist) + cupZ * Math.cos(twist) + outArc;
      const wx = attachPt.x + tx * cosY - tz * sinY;
      const wz = attachPt.z + tx * sinY + tz * cosY;
      pos.setXYZ(i, wx, attachPt.y + upY, wz);
    }
    blade.computeVertexNormals();
    appendPart(blade);
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/** Builds a chamfered octagonal tapered stone obelisk shaft */
export function buildChamferedObeliskShaftGeometry(
  baseHalf: number,
  topHalf: number,
  height: number,
  chamferRatio = 0.24
): THREE.BufferGeometry {
  const ringPts = (half: number): Array<[number, number]> => {
    const c = half * (1 - chamferRatio);
    return [
      [c, half],
      [-c, half],
      [-half, c],
      [-half, -c],
      [-c, -half],
      [c, -half],
      [half, -c],
      [half, c],
    ];
  };
  const b = ringPts(baseHalf);
  const t = ringPts(topHalf);
  const positions: number[] = [];
  const uvs: number[] = [];

  for (let i = 0; i < 8; i++) {
    const next = (i + 1) % 8;
    const bx0 = b[i][0];
    const bz0 = b[i][1];
    const bx1 = b[next][0];
    const bz1 = b[next][1];
    const tx0 = t[i][0];
    const tz0 = t[i][1];
    const tx1 = t[next][0];
    const tz1 = t[next][1];

    positions.push(
      bx0, 0, bz0,
      tx0, height, tz0,
      bx1, 0, bz1,
      bx1, 0, bz1,
      tx0, height, tz0,
      tx1, height, tz1
    );
    const u0 = i / 8;
    const u1 = (i + 1) / 8;
    uvs.push(u0, 0, u0, 1, u1, 0, u1, 0, u0, 1, u1, 1);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

export function isWithinActiveRange(floorIdx: number): boolean {
  return (
    Math.abs(floorIdx - cameraTelemetry.currentFloorIndex) <=
    VISUAL_TOKENS.spiral.cullFloorRange
  );
}

/** Deterministic sculpted multi-crater lunar heightfield for 6F Lunar Observatory */
const LUNAR_CRATERS: Array<{ x: number; z: number; r: number; depth: number; rim: number; peak: number }> = [
  { x: 9.0, z: 16.5, r: 6.2, depth: 1.05, rim: 0.78, peak: 0.32 },
  { x: -11.5, z: 22.0, r: 8.5, depth: 1.35, rim: 0.92, peak: 0.42 },
  { x: 22.0, z: 24.0, r: 7.4, depth: 1.15, rim: 0.85, peak: 0.25 },
  { x: -2.0, z: 32.0, r: 10.5, depth: 1.55, rim: 1.12, peak: 0.55 },
  { x: -22.0, z: 8.0, r: 6.8, depth: 1.0, rim: 0.72, peak: 0.22 },
  { x: 18.0, z: -6.0, r: 5.8, depth: 0.88, rim: 0.65, peak: 0.18 },
  { x: 4.5, z: 11.2, r: 3.1, depth: 0.48, rim: 0.38, peak: 0.0 },
  { x: 14.0, z: 11.5, r: 3.6, depth: 0.55, rim: 0.42, peak: 0.08 },
  { x: -6.8, z: 13.8, r: 2.8, depth: 0.42, rim: 0.32, peak: 0.0 },
  { x: 27.5, z: 12.0, r: 9.2, depth: 1.4, rim: 0.95, peak: 0.35 },
];

export function getLunarHeight(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  // Gently lower central void basin under the spiral staircase, rise subtly toward distant lunar horizon
  const bowl = smoothstep(8.0, 62.0, dist) * 2.8 - smoothstep(0.0, 10.0, dist) * 0.6;
  const micro =
    Math.sin(x * 0.17 + Math.cos(z * 0.13) * 1.6) * 0.35 +
    Math.cos(z * 0.21 - Math.sin(x * 0.19) * 1.3) * 0.28 +
    Math.sin((x - z) * 0.43) * 0.09;
  let h = -2.2 + bowl + micro * smoothstep(5.5, 13.0, dist);
  for (let i = 0; i < LUNAR_CRATERS.length; i++) {
    const c = LUNAR_CRATERS[i];
    const d = Math.hypot(x - c.x, z - c.z) / c.r;
    if (d < 1.55) {
      if (d < 1.0) {
        const floorCurve = Math.pow(d, 3.2);
        h += -c.depth * (1 - floorCurve);
        if (c.peak > 0 && d < 0.26) {
          h += c.peak * (1 - d / 0.26) * (1 - d / 0.26);
        }
      }
      const rimEnv = Math.exp(-Math.pow((d - 1.0) / 0.22, 2.0));
      h += c.rim * rimEnv;
    }
  }
  return h;
}

let cachedCurtainWall: {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
} | null = null;

/** Cached high-resolution architectural glass curtain-wall + limestone spandrel PBR suite for 3F skyline */
export function getCurtainWallTextures() {
  if (cachedCurtainWall) return cachedCurtainWall;
  const w = 512;
  const h = 1024;
  const colCanvas = document.createElement('canvas');
  const rghCanvas = document.createElement('canvas');
  const emiCanvas = document.createElement('canvas');
  colCanvas.width = rghCanvas.width = emiCanvas.width = w;
  colCanvas.height = rghCanvas.height = emiCanvas.height = h;
  const cCtx = colCanvas.getContext('2d')!;
  const rCtx = rghCanvas.getContext('2d')!;
  const eCtx = emiCanvas.getContext('2d')!;

  // Limestone / architectural concrete mullion frame base
  cCtx.fillStyle = '#D9D8D3';
  cCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#D8D8D8'; // matte stone mullions ~0.85
  rCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  const cols = 8;
  const rows = 24;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let ry = 0; ry < rows; ry++) {
    const isMech = ry === 0 || ry === rows - 1 || ry === 11;
    // Recessed horizontal spandrel shadow band
    cCtx.fillStyle = isMech ? '#B6BCC4' : '#C8CCD1';
    cCtx.fillRect(0, ry * cellH, w, cellH * 0.24);
    for (let cx = 0; cx < cols; cx++) {
      const gx = cx * cellW + 5;
      const gy = ry * cellH + cellH * 0.24;
      const gw = cellW - 10;
      const gh = cellH * 0.68;
      if (isMech) {
        // Louvered mechanical floor vents
        cCtx.fillStyle = '#8C97A4';
        cCtx.fillRect(gx, gy, gw, gh);
        for (let lv = 0; lv < 4; lv++) {
          cCtx.fillStyle = '#6E7986';
          cCtx.fillRect(gx, gy + lv * (gh / 4), gw, 2);
        }
        rCtx.fillStyle = '#9E9E9E';
        rCtx.fillRect(gx, gy, gw, gh);
        continue;
      }
      const seed = Math.sin(ry * 19.37 + cx * 73.11) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const grad = cCtx.createLinearGradient(gx, gy, gx, gy + gh);
      if (frac > 0.72) {
        grad.addColorStop(0, '#9FB7CE');
        grad.addColorStop(0.55, '#BFD2E3');
        grad.addColorStop(1, '#8BA4BC');
      } else if (frac > 0.32) {
        grad.addColorStop(0, '#7E99B2');
        grad.addColorStop(0.6, '#A3BACE');
        grad.addColorStop(1, '#6C849B');
      } else {
        grad.addColorStop(0, '#627B93');
        grad.addColorStop(0.5, '#7F99B0');
        grad.addColorStop(1, '#586F85');
      }
      cCtx.fillStyle = grad;
      cCtx.fillRect(gx, gy, gw, gh);

      // Subtle interior floorplate blinds line
      if (frac < 0.45) {
        cCtx.fillStyle = 'rgba(232,226,214,0.34)';
        cCtx.fillRect(gx, gy, gw, gh * (0.2 + (frac * 0.6)));
      }
      // Crisp dark mullion reveal along top/left window frame
      cCtx.fillStyle = 'rgba(42,54,68,0.45)';
      cCtx.fillRect(gx, gy, gw, 2);
      cCtx.fillRect(gx, gy, 2, gh);

      // Glossy low roughness on glass panes (~0.14)
      rCtx.fillStyle = '#242424';
      rCtx.fillRect(gx, gy, gw, gh);

      // Very restrained warm morning interior accent lights (never triggering bloom)
      if (frac > 0.86) {
        eCtx.fillStyle = 'rgba(255, 224, 178, 0.28)';
        eCtx.fillRect(gx + 2, gy + 2, gw - 4, gh - 4);
      }
    }
  }

  const mkTex = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    return tex;
  };

  cachedCurtainWall = {
    map: mkTex(colCanvas, true),
    roughnessMap: mkTex(rghCanvas, false),
    emissiveMap: mkTex(emiCanvas, true),
  };
  return cachedCurtainWall;
}

let cachedSolarTex: THREE.CanvasTexture | null = null;

/** Cached warm convective solar photosphere granulation texture for 7F Orrery Sun */
export function getSolarPhotosphereTexture(): THREE.CanvasTexture {
  if (cachedSolarTex) return cachedSolarTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size * 0.45, size * 0.42, 10, size * 0.5, size * 0.5, size * 0.65);
  grad.addColorStop(0, '#FFF1C9');
  grad.addColorStop(0.55, '#F2BE68');
  grad.addColorStop(1, '#CC7D2E');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 480; i++) {
    const sx = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const sy = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const x = Math.abs(sx) * size;
    const y = Math.abs(sy) * size;
    const r = 6 + (i % 7) * 4.5;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const bright = i % 3 !== 0;
    g.addColorStop(0, bright ? 'rgba(255, 240, 192, 0.34)' : 'rgba(176, 86, 20, 0.28)');
    g.addColorStop(1, 'rgba(242, 178, 72, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  cachedSolarTex = tex;
  return tex;
}

export interface PavilionTransform {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

/**
 * Renders all classical Forma travertine pavilions via a single set of InstancedMeshes
 * (1 draw call per GLB primitive across all placements) with castShadow disabled for 60 FPS.
 */
export const InstancedFormaPavilions: React.FC<{
  transforms: PavilionTransform[];
  tintHex?: string;
  hideStele?: boolean;
}> = ({ transforms, tintHex, hideStele = true }) => {
  const model = useEnhancedGLTF(
    FORMA_MODEL_PATHS.pavilion,
    tintHex ? { tintHex } : undefined
  );

  const parts = useMemo(() => {
    model.updateMatrixWorld(true);
    const list: Array<{
      geometry: THREE.BufferGeometry;
      material: THREE.Material | THREE.Material[];
      localMatrix: THREE.Matrix4;
    }> = [];
    model.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (hideStele && obj.name && obj.name.toLowerCase().includes('interior_stele')) {
        return;
      }
      list.push({
        geometry: obj.geometry,
        material: obj.material,
        localMatrix: obj.matrixWorld.clone(),
      });
    });
    return list;
  }, [model, hideStele]);

  const refs = useRef<Array<THREE.InstancedMesh | null>>([]);

  useEffect(() => {
    const parentDummy = new THREE.Object3D();
    const finalMat = new THREE.Matrix4();
    parts.forEach((part, pIdx) => {
      const instMesh = refs.current[pIdx];
      if (!instMesh) return;
      for (let i = 0; i < transforms.length; i++) {
        const t = transforms[i];
        parentDummy.position.set(...t.position);
        const rot = t.rotation ?? [0, 0, 0];
        parentDummy.rotation.set(rot[0], rot[1], rot[2]);
        parentDummy.scale.setScalar(t.scale ?? 1);
        parentDummy.updateMatrix();
        finalMat.multiplyMatrices(parentDummy.matrix, part.localMatrix);
        instMesh.setMatrixAt(i, finalMat);
      }
      instMesh.count = transforms.length;
      instMesh.instanceMatrix.needsUpdate = true;
    });
  }, [parts, transforms]);

  return (
    <group>
      {parts.map((part, pIdx) => (
        <instancedMesh
          key={`pav-part-${pIdx}`}
          ref={(el) => {
            refs.current[pIdx] = el;
          }}
          args={[part.geometry, undefined, Math.max(1, transforms.length)]}
          material={part.material}
          receiveShadow
          frustumCulled={false}
        />
      ))}
    </group>
  );
};

export const FormaOrbitalSatellite = React.forwardRef<THREE.Group>((_, ref) => {
  const model = useEnhancedGLTF(FORMA_MODEL_PATHS.satellite);
  return (
    <group ref={ref}>
      <primitive object={model} scale={1.15} />
    </group>
  );
});
FormaOrbitalSatellite.displayName = 'FormaOrbitalSatellite';
