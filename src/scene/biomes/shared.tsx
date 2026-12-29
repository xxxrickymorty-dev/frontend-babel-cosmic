import React, { useEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { SPIRAL_CONFIG, pilgrimTelemetry } from '../../world/contracts';
import { FORMA_MODEL_PATHS, useEnhancedGLTF } from '../FormaAssets';
import { getProceduralPBRSuite } from '../pbrTextures';

export const FH = SPIRAL_CONFIG.floorHeight;
export const BRUSHED_BRASS_HEX = '#C6A96C';
export const STONE_NORMAL_SCALE = new THREE.Vector2(0.72, 0.72);
export const SOFT_CURB_NORMAL_SCALE = new THREE.Vector2(0.48, 0.48);
export const SAND_NORMAL_SCALE = new THREE.Vector2(0.42, 0.42);

export type ExtendedPBRSuite = ReturnType<typeof getProceduralPBRSuite>;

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
    Math.sin(x * 0.72 + z * 0.48) * 0.14 +
    Math.cos(x * 0.38 - z * 0.85) * 0.08;
  const bowl = smoothstep(22.0, 75.0, r) * 1.15;
  const wallFlatMask =
    1.0 - smoothstep(8.2, 9.0, r) * (1.0 - smoothstep(10.0, 11.2, r)) * 0.72;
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
  const endTurns =
    (SPIRAL_CONFIG.totalFloors - 1) * SPIRAL_CONFIG.turnsPerFloor * 0.952;
  const endHeight = (SPIRAL_CONFIG.totalFloors - 1) * FH * 0.952;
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
    rings.push({
      cos: Math.cos(a),
      sin: Math.sin(a),
      topY: 0.14 + rise,
      u: (s / segs) * 4.5,
    });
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

  addQuadStrip(
    (r) => [r.cos * innerR, r.topY, r.sin * innerR],
    (r) => [r.cos * outerR, r.topY, r.sin * outerR],
    () => [0, 1, 0]
  );
  addQuadStrip(
    (r) => [r.cos * innerR, botY, r.sin * innerR],
    (r) => [r.cos * innerR, r.topY, r.sin * innerR],
    (r) => [-r.cos, 0, -r.sin]
  );
  addQuadStrip(
    (r) => [r.cos * outerR, r.topY, r.sin * outerR],
    (r) => [r.cos * outerR, botY, r.sin * outerR],
    (r) => [r.cos, 0, r.sin]
  );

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

/**
 * Builds a closed, sculpted helical travertine bookcase footing with an overhanging
 * plinth cornice molding that hugs the 1F curve cleanly and eases into seabed sand.
 */
export function buildSculptedBookcaseFootingGeo(
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number,
  segs = 48
): THREE.BufferGeometry {
  const endTurns =
    (SPIRAL_CONFIG.totalFloors - 1) * SPIRAL_CONFIG.turnsPerFloor * 0.895;
  const endHeight = (SPIRAL_CONFIG.totalFloors - 1) * FH * 0.895;
  const startRad = (startDeg * Math.PI) / 180;
  const endRad = (endDeg * Math.PI) / 180;
  const rampStartRad = (20 * Math.PI) / 180;
  const botY = -1.28;

  const rings: Array<{ cos: number; sin: number; topY: number; u: number }> = [];
  for (let s = 0; s <= segs; s++) {
    const a = startRad + (s / segs) * (endRad - startRad);
    const rise = a > 0 ? (a / (Math.PI * 2 * endTurns)) * endHeight : 0;
    const baseTop = Math.max(0.06, rise - 0.1);
    const buryFrac = smoothstep(rampStartRad, endRad, a);
    const topY = baseTop * (1 - buryFrac) + -0.36 * buryFrac;
    rings.push({ cos: Math.cos(a), sin: Math.sin(a), topY, u: (s / segs) * 4.5 });
  }

  const getProfile = (topY: number): Array<[number, number]> => [
    [innerR - 0.03, topY],
    [outerR + 0.04, topY],
    [outerR + 0.04, topY - 0.08],
    [outerR, topY - 0.13],
    [outerR, botY],
    [innerR, botY],
    [innerR, topY - 0.13],
    [innerR - 0.03, topY - 0.08],
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const pCount = 8;

  for (let e = 0; e < pCount; e++) {
    const nextE = (e + 1) % pCount;
    const baseV = positions.length / 3;
    for (let s = 0; s <= segs; s++) {
      const r = rings[s];
      const prof = getProfile(r.topY);
      const [r0, y0] = prof[e];
      const [r1, y1] = prof[nextE];
      positions.push(r.cos * r0, y0, r.sin * r0, r.cos * r1, y1, r.sin * r1);
      uvs.push(r.u, e / pCount, r.u, (e + 1) / pCount);
    }
    for (let s = 0; s < segs; s++) {
      const a = baseV + s * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  const addEndCap = (ring: (typeof rings)[0], flip: boolean) => {
    const prof = getProfile(ring.topY);
    const v0 = positions.length / 3;
    for (const [pr, py] of prof) {
      positions.push(ring.cos * pr, py, ring.sin * pr);
      uvs.push(pr * 0.25, py * 0.25);
    }
    for (let i = 1; i < pCount - 1; i++) {
      if (flip) indices.push(v0, v0 + i, v0 + i + 1);
      else indices.push(v0, v0 + i + 1, v0 + i);
    }
  };
  addEndCap(rings[0], true);
  addEndCap(rings[rings.length - 1], false);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Builds a tapered classical fluted travertine column shaft (unit height 0..1) */
export function buildFlutedColumnShaftGeo(
  baseR = 0.44,
  topR = 0.35,
  flutes = 16,
  segY = 14
): THREE.BufferGeometry {
  const segRadial = flutes * 4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const entasis = Math.sin(v * Math.PI) * 0.016;
    const baseRad = baseR + (topR - baseR) * v + entasis;
    const fluteMask = Math.pow(Math.sin(Math.min(1, Math.max(0.02, v)) * Math.PI), 0.32);

    for (let ir = 0; ir <= segRadial; ir++) {
      const u = ir / segRadial;
      const theta = u * Math.PI * 2;
      const flutePhase = (u * flutes) % 1;
      const concave =
        flutePhase > 0.14 && flutePhase < 0.86
          ? Math.sin(((flutePhase - 0.14) / 0.72) * Math.PI)
          : 0;
      const r = baseRad - concave * 0.024 * fluteMask;
      positions.push(Math.cos(theta) * r, v, Math.sin(theta) * r);
      uvs.push(u * 2.5, v * 4.0);
    }
  }

  const stride = segRadial + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ir = 0; ir < segRadial; ir++) {
      const a = iy * stride + ir;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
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

/** Builds an organic tapered & twisted 3D kelp cluster */
export function buildTaperedKelpClusterGeo(): THREE.BufferGeometry {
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
      for (let i = 0; i < pIdx.count; i++) indices.push(offset + pIdx.getX(i));
    } else {
      for (let i = 0; i < pPos.count; i++) indices.push(offset + i);
    }
    part.dispose();
  };

  const holdfast = new THREE.SphereGeometry(0.055, 8, 5);
  holdfast.scale(1.2, 0.55, 1.2);
  holdfast.computeVertexNormals();
  appendPart(holdfast);

  const stalkCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.02, 0),
    new THREE.Vector3(0.02, 0.28, 0.015),
    new THREE.Vector3(-0.016, 0.62, -0.014),
    new THREE.Vector3(0.01, 0.94, 0.01),
  ]);
  const stalk = new THREE.TubeGeometry(stalkCurve, 12, 0.013, 5, false);
  stalk.computeVertexNormals();
  appendPart(stalk);

  const bladeConfigs = [
    { yaw: 0.1, attachY: 0.06, len: 0.86, splay: 0.22, phase: 0.0 },
    { yaw: 1.12, attachY: 0.16, len: 0.94, splay: 0.24, phase: 0.9 },
    { yaw: 2.25, attachY: 0.28, len: 0.88, splay: 0.21, phase: 1.8 },
    { yaw: 3.38, attachY: 0.4, len: 0.82, splay: 0.2, phase: 2.7 },
    { yaw: 4.52, attachY: 0.52, len: 0.72, splay: 0.18, phase: 3.6 },
    { yaw: 5.56, attachY: 0.64, len: 0.58, splay: 0.15, phase: 4.5 },
  ];

  for (const cfg of bladeConfigs) {
    const blade = new THREE.PlaneGeometry(0.24, 1.0, 2, 10);
    const pos = blade.attributes.position;
    const attachPt = stalkCurve.getPointAt(Math.min(0.92, cfg.attachY));
    const cosY = Math.cos(cfg.yaw);
    const sinY = Math.sin(cfg.yaw);

    for (let i = 0; i < pos.count; i++) {
      const lx = pos.getX(i);
      const v = pos.getY(i) + 0.5;
      const widthEnv =
        Math.sin(Math.pow(v, 0.52) * Math.PI * 0.92 + 0.08) *
        Math.pow(Math.max(0, 1 - v), 0.72);
      const bx = lx * widthEnv;
      const edgeNorm = Math.abs(lx) / 0.12;
      const midribCup =
        -edgeNorm * 0.015 + Math.sin(v * 14.0 + cfg.phase) * 0.012 * edgeNorm;
      const outArch =
        cfg.splay * Math.sin(v * Math.PI * 0.76) +
        Math.sin(v * Math.PI * 2.2 + cfg.phase) * 0.036 * v;
      const upY = v * cfg.len * (1.0 - 0.14 * v * v);
      const twist = v * (1.15 + cfg.phase * 0.12);
      const tx = bx * Math.cos(twist) - midribCup * Math.sin(twist);
      const tz = bx * Math.sin(twist) + midribCup * Math.cos(twist) + outArch;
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
    const [bx0, bz0] = b[i];
    const [bx1, bz1] = b[next];
    const [tx0, tz0] = t[i];
    const [tx1, tz1] = t[next];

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

export function getActiveFloorIndex(): number {
  return Math.max(
    0,
    Math.min(SPIRAL_CONFIG.totalFloors - 1, pilgrimTelemetry.currentFloorIndex)
  );
}

export function isWithinActiveRange(floorIdx: number, _range = 1): boolean {
  return floorIdx === getActiveFloorIndex();
}

/** Deterministic sculpted multi-crater lunar heightfield for 14F Verne Lunar Mare */
const LUNAR_CRATERS: Array<{
  x: number;
  z: number;
  r: number;
  depth: number;
  rim: number;
  peak: number;
}> = [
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

/** Cached high-resolution architectural glass curtain-wall + limestone spandrel PBR suite */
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

  cCtx.fillStyle = '#D9D8D3';
  cCtx.fillRect(0, 0, w, h);
  rCtx.fillStyle = '#D8D8D8';
  rCtx.fillRect(0, 0, w, h);
  eCtx.fillStyle = '#000000';
  eCtx.fillRect(0, 0, w, h);

  const cols = 8;
  const rows = 24;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let ry = 0; ry < rows; ry++) {
    const isMech = ry === 0 || ry === rows - 1 || ry === 11;
    cCtx.fillStyle = isMech ? '#B6BCC4' : '#C8CCD1';
    cCtx.fillRect(0, ry * cellH, w, cellH * 0.24);
    for (let cx = 0; cx < cols; cx++) {
      const gx = cx * cellW + 5;
      const gy = ry * cellH + cellH * 0.24;
      const gw = cellW - 10;
      const gh = cellH * 0.68;
      if (isMech) {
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

      if (frac < 0.45) {
        cCtx.fillStyle = 'rgba(232,226,214,0.34)';
        cCtx.fillRect(gx, gy, gw, gh * (0.2 + frac * 0.6));
      }
      cCtx.fillStyle = 'rgba(42,54,68,0.45)';
      cCtx.fillRect(gx, gy, gw, 2);
      cCtx.fillRect(gx, gy, 2, gh);

      rCtx.fillStyle = '#242424';
      rCtx.fillRect(gx, gy, gw, gh);

      if (frac > 0.8) {
        eCtx.fillStyle = 'rgba(255, 224, 178, 0.52)';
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

export interface PavilionTransform {
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: number;
}

/**
 * Renders classical Forma travertine pavilions via a single set of InstancedMeshes
 * (1 draw call per GLB primitive across all placements).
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

/** Helper wrapper that strictly isolates each floor's exterior world so neighboring floors never bleed in */
export const CulledFloor: React.FC<{
  floorIdx: number;
  maxDist?: number;
  minFloorFloat?: number;
  children: React.ReactNode;
}> = ({ floorIdx, children }) => {
  const ref = useRef<THREE.Group>(null);
  const checkVisible = () => floorIdx === getActiveFloorIndex();
  useFrame(() => {
    if (ref.current) {
      ref.current.visible = checkVisible();
    }
  });
  return (
    <group ref={ref} position={[0, floorIdx * FH, 0]} visible={checkVisible()}>
      {children}
    </group>
  );
};

let cachedStainedGlass: THREE.CanvasTexture | null = null;
/** Procedural Gothic stained-glass lancet & rose tracery texture (ruby, sapphire, gold, lead cames) */
export function createStainedGlassTexture(): THREE.CanvasTexture {
  if (cachedStainedGlass) return cachedStainedGlass;
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0F1626';
  ctx.fillRect(0, 0, w, h);

  // Outer rich jewel mosaic grid
  const palette = ['#8C1D2A', '#1B3F8B', '#D49A2A', '#6B2158', '#1F5F6B', '#C95A28', '#E6BA4C'];
  const rows = 14;
  const cols = 6;
  const cw = w / cols;
  const ch = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const idx = (r * 7 + c * 11 + Math.abs(c - 2.5) * 3) | 0;
      ctx.fillStyle = palette[idx % palette.length];
      ctx.fillRect(c * cw + 3, r * ch + 3, cw - 6, ch - 6);
      // Inner diamond jewel lead facet
      ctx.fillStyle = palette[(idx + 2) % palette.length];
      ctx.beginPath();
      ctx.moveTo(c * cw + cw * 0.5, r * ch + 5);
      ctx.lineTo(c * cw + cw - 5, r * ch + ch * 0.5);
      ctx.lineTo(c * cw + cw * 0.5, r * ch + ch - 5);
      ctx.lineTo(c * cw + 5, r * ch + ch * 0.5);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Twin lower lancet arches
  for (const cx of [w * 0.3, w * 0.7]) {
    ctx.strokeStyle = '#101014';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(cx - 42, h);
    ctx.lineTo(cx - 42, 220);
    ctx.quadraticCurveTo(cx - 38, 175, cx, 155);
    ctx.quadraticCurveTo(cx + 38, 175, cx + 42, 220);
    ctx.lineTo(cx + 42, h);
    ctx.stroke();
  }

  // Upper rose window medallion
  const ry = 108;
  const rr = 66;
  ctx.fillStyle = '#0D0E12';
  ctx.beginPath();
  ctx.arc(w * 0.5, ry, rr + 6, 0, Math.PI * 2);
  ctx.fill();

  const petals = 12;
  for (let i = 0; i < petals; i++) {
    const a0 = (i / petals) * Math.PI * 2;
    const a1 = ((i + 0.84) / petals) * Math.PI * 2;
    ctx.fillStyle = i % 3 === 0 ? '#E8B63E' : i % 3 === 1 ? '#B82834' : '#2458B5';
    ctx.beginPath();
    ctx.moveTo(w * 0.5, ry);
    ctx.arc(w * 0.5, ry, rr, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#FFE394';
  ctx.beginPath();
  ctx.arc(w * 0.5, ry, 19, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#121216';
  ctx.lineWidth = 4;
  ctx.stroke();

  // Heavy central stone mullion bar
  ctx.fillStyle = '#101014';
  ctx.fillRect(w * 0.5 - 5, 172, 10, h - 172);
  ctx.fillRect(0, 326, w, 9);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedStainedGlass = tex;
  return tex;
}

let cachedClockFace: THREE.CanvasTexture | null = null;
/** Procedural glowing Victorian Big-Ben / Westminster clock face texture */
export function createClockFaceTexture(): THREE.CanvasTexture {
  if (cachedClockFace) return cachedClockFace;
  const s = 512;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const c = s * 0.5;

  // Warm backlit opal dial
  const grad = ctx.createRadialGradient(c, c, 20, c, c, 236);
  grad.addColorStop(0, '#FFF1C9');
  grad.addColorStop(0.7, '#F2C978');
  grad.addColorStop(1, '#B88438');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  // Outer brass bezel rings
  ctx.strokeStyle = '#1F1B18';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.arc(c, c, 230, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(c, c, 196, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(c, c, 134, 0, Math.PI * 2);
  ctx.stroke();

  // Roman numerals
  const numerals = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
  ctx.fillStyle = '#161311';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 - Math.PI * 0.5;
    ctx.fillText(numerals[i], c + Math.cos(a) * 165, c + Math.sin(a) * 165);
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 198, c + Math.sin(a) * 198);
    ctx.lineTo(c + Math.cos(a) * 222, c + Math.sin(a) * 222);
    ctx.stroke();
  }

  // Minute ticks
  for (let i = 0; i < 60; i++) {
    if (i % 5 === 0) continue;
    const a = (i / 60) * Math.PI * 2 - Math.PI * 0.5;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(c + Math.cos(a) * 204, c + Math.sin(a) * 204);
    ctx.lineTo(c + Math.cos(a) * 218, c + Math.sin(a) * 218);
    ctx.stroke();
  }

  // Ornate gothic clock hands (10:10 iconic pose)
  ctx.strokeStyle = '#12100E';
  ctx.lineCap = 'round';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.lineTo(c - 72, c - 64);
  ctx.stroke();

  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(c, c);
  ctx.lineTo(c + 124, c - 86);
  ctx.stroke();

  ctx.fillStyle = '#181411';
  ctx.beginPath();
  ctx.arc(c, c, 18, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedClockFace = tex;
  return tex;
}

const glowTexCache = new Map<string, THREE.CanvasTexture>();
/** Soft radial falloff glow texture for cinematic astronomical suns (zero hard bullseye edges) */
export function createSoftGlowTexture(innerHex: string, midHex: string): THREE.CanvasTexture {
  const key = `${innerHex}_${midHex}`;
  const hit = glowTexCache.get(key);
  if (hit) return hit;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const half = size / 2;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, innerHex);
  grad.addColorStop(0.18, innerHex);
  grad.addColorStop(0.38, midHex);
  grad.addColorStop(0.68, `${midHex}38`);
  grad.addColorStop(1.0, `${midHex}00`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  glowTexCache.set(key, tex);
  return tex;
}

/** Shared disposable interface for safe unmount cleanup across all biome files */
export type DisposableResource = { dispose: () => void };

/** Disposes locally created geometries, materials, and textures on unmount */
export function useDispose(
  resources: ReadonlyArray<DisposableResource | null | undefined>
): void {
  const ref = useRef<ReadonlyArray<DisposableResource | null | undefined>>(resources);
  ref.current = resources;
  useEffect(() => {
    return () => {
      for (const r of ref.current) {
        if (r && typeof r.dispose === 'function') r.dispose();
      }
    };
  }, []);
}

/**
 * Strict single-floor `useFrame` guard aligned with `<CulledFloor>`.
 * Prevents the 19 hidden floors from running animations or wasting CPU/GPU work.
 */
export function isFloorNear(floorIdx: number, _pad = 0.85): boolean {
  return floorIdx === getActiveFloorIndex();
}

let cachedWaterRippleNormal: THREE.CanvasTexture | null = null;
/** Tileable procedural water-ripple normal map for 1F seabed, 5F wave troughs, 7F pond, 8F/12F/18F seas */
export function createWaterRippleNormalTexture(): THREE.CanvasTexture {
  if (cachedWaterRippleNormal) return cachedWaterRippleNormal;
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(s, s);
  const d = img.data;

  const hAt = (u: number, v: number) => {
    const a = u * Math.PI * 2;
    const b = v * Math.PI * 2;
    return (
      Math.sin(a * 3 + Math.cos(b * 2) * 0.9) * 0.34 +
      Math.cos(b * 4 - Math.sin(a * 3) * 0.8) * 0.28 +
      Math.sin((a + b) * 5) * 0.16 +
      Math.cos((a * 2 - b * 5) * 1.0) * 0.12
    );
  };

  const eps = 1 / s;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const u = x / s;
      const v = y / s;
      const hx = (hAt(u + eps, v) - hAt(u - eps, v)) * 2.1;
      const hy = (hAt(u, v + eps) - hAt(u, v - eps)) * 2.1;
      const len = Math.hypot(hx, hy, 1);
      const i = (y * s + x) * 4;
      d[i] = Math.round(((-hx / len) * 0.5 + 0.5) * 255);
      d[i + 1] = Math.round(((-hy / len) * 0.5 + 0.5) * 255);
      d[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      d[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.needsUpdate = true;
  cachedWaterRippleNormal = tex;
  return tex;
}

let cachedSeaFoamRing: THREE.CanvasTexture | null = null;
/** Soft radial organic sea-foam lace alpha texture for surf halos (5F/7F/8F/12F/18F) */
export function createSeaFoamRingTexture(): THREE.CanvasTexture {
  if (cachedSeaFoamRing) return cachedSeaFoamRing;
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const half = s * 0.5;
  ctx.clearRect(0, 0, s, s);

  const img = ctx.createImageData(s, s);
  const d = img.data;
  for (let y = 0; y < s; y++) {
    for (let x = 0; x < s; x++) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const r = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      const wobble =
        Math.sin(a * 7) * 0.045 +
        Math.cos(a * 13 + 0.8) * 0.03 +
        Math.sin(a * 21 - 0.5) * 0.018;
      const ringEnv = Math.exp(-Math.pow((r - (0.64 + wobble)) / 0.16, 2));
      const lace =
        0.55 +
        0.45 * Math.sin(r * 28 + Math.sin(a * 9) * 2.2) * Math.cos(a * 11 + r * 14);
      const innerFade = smoothstep(0.32, 0.5, r);
      const outerFade = 1 - smoothstep(0.84, 0.99, r);
      const alpha = Math.max(0, Math.min(1, ringEnv * lace * innerFade * outerFade));
      const i = (y * s + x) * 4;
      d[i] = 240;
      d[i + 1] = 247;
      d[i + 2] = 252;
      d[i + 3] = Math.round(alpha * 230);
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedSeaFoamRing = tex;
  return tex;
}

let cachedMistBand: THREE.CanvasTexture | null = null;
/** Soft feathered puff/mist alpha texture (zero hard edges) for 3F/8F/9F/10F/17F fog & steam */
export function createMistBandTexture(): THREE.CanvasTexture {
  if (cachedMistBand) return cachedMistBand;
  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  const puffs = [
    { x: 0.18, y: 0.56, rx: 0.24, ry: 0.34, a: 0.38 },
    { x: 0.36, y: 0.48, rx: 0.28, ry: 0.38, a: 0.46 },
    { x: 0.56, y: 0.54, rx: 0.3, ry: 0.4, a: 0.48 },
    { x: 0.76, y: 0.5, rx: 0.26, ry: 0.34, a: 0.4 },
    { x: 0.48, y: 0.62, rx: 0.42, ry: 0.3, a: 0.36 },
  ];
  for (const p of puffs) {
    ctx.save();
    ctx.translate(p.x * w, p.y * h);
    ctx.scale(p.rx * w, p.ry * h);
    const g = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1);
    g.addColorStop(0, `rgba(255,255,255,${p.a})`);
    g.addColorStop(0.55, `rgba(255,255,255,${p.a * 0.45})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedMistBand = tex;
  return tex;
}

let cachedLanternFlame: THREE.CanvasTexture | null = null;
/** Warm teardrop flame & halo sprite texture for braziers, candles, Toro & Globe chandeliers */
export function createLanternFlameTexture(): THREE.CanvasTexture {
  if (cachedLanternFlame) return cachedLanternFlame;
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const c = s * 0.5;
  ctx.clearRect(0, 0, s, s);

  const halo = ctx.createRadialGradient(c, c + 6, 2, c, c + 6, 58);
  halo.addColorStop(0, 'rgba(255, 232, 165, 0.92)');
  halo.addColorStop(0.32, 'rgba(255, 164, 58, 0.48)');
  halo.addColorStop(0.7, 'rgba(255, 118, 28, 0.14)');
  halo.addColorStop(1, 'rgba(255, 100, 10, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, s, s);

  ctx.beginPath();
  ctx.moveTo(c, 18);
  ctx.bezierCurveTo(c + 24, 52, c + 22, 88, c, 94);
  ctx.bezierCurveTo(c - 22, 88, c - 24, 52, c, 18);
  ctx.closePath();
  const fg = ctx.createLinearGradient(0, 20, 0, 94);
  fg.addColorStop(0, 'rgba(255, 250, 224, 0.95)');
  fg.addColorStop(0.55, 'rgba(255, 204, 96, 0.95)');
  fg.addColorStop(1, 'rgba(255, 128, 34, 0.72)');
  ctx.fillStyle = fg;
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedLanternFlame = tex;
  return tex;
}

let cachedPetalAlpha: THREE.CanvasTexture | null = null;
/** Delicate notched sakura/rose petal silhouette texture (5F sakura, 7F roses, 13F petals) */
export function createPetalAlphaTexture(): THREE.CanvasTexture {
  if (cachedPetalAlpha) return cachedPetalAlpha;
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const c = s * 0.5;
  ctx.clearRect(0, 0, s, s);

  ctx.beginPath();
  ctx.moveTo(c, 114);
  ctx.bezierCurveTo(22, 88, 12, 38, 42, 16);
  ctx.quadraticCurveTo(56, 8, c, 28);
  ctx.quadraticCurveTo(72, 8, 86, 16);
  ctx.bezierCurveTo(116, 38, 106, 88, c, 114);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, 12, 0, 114);
  g.addColorStop(0, 'rgba(255, 245, 248, 1)');
  g.addColorStop(0.65, 'rgba(255, 214, 226, 0.96)');
  g.addColorStop(1, 'rgba(242, 162, 186, 0.85)');
  ctx.fillStyle = g;
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedPetalAlpha = tex;
  return tex;
}

let cachedGlareNode: THREE.CanvasTexture | null = null;
/** Crisp delicate 4-point glare star node texture for 4F Paradiso, 15F Radiant, 16F Sophon, 19F Cosmic */
export function createGlareNodeTexture(): THREE.CanvasTexture {
  if (cachedGlareNode) return cachedGlareNode;
  const s = 128;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;
  const c = s * 0.5;
  ctx.clearRect(0, 0, s, s);

  const core = ctx.createRadialGradient(c, c, 0, c, c, 34);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.3, 'rgba(255,244,210,0.68)');
  core.addColorStop(1, 'rgba(255,220,160,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, s, s);

  for (const ang of [0, Math.PI * 0.5]) {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(ang);
    const sg = ctx.createLinearGradient(-56, 0, 56, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.5, 'rgba(255,252,235,0.9)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(-56, -2.5, 112, 5);
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  cachedGlareNode = tex;
  return tex;
}

let cachedTudorPlaster: THREE.CanvasTexture | null = null;
/** Warm aged limewash stucco/plaster texture with subtle trowel marks for 6F Globe & 3F/5F architecture */
export function createTudorTimberPlasterTexture(): THREE.CanvasTexture {
  if (cachedTudorPlaster) return cachedTudorPlaster;
  const s = 256;
  const canvas = document.createElement('canvas');
  canvas.width = s;
  canvas.height = s;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E6D6BC';
  ctx.fillRect(0, 0, s, s);
  for (let i = 0; i < 650; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * s;
    const py = Math.abs(y) * s;
    const r = 6 + (i % 14);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(165, 140, 108, 0.08)' : 'rgba(255, 248, 234, 0.09)';
    ctx.beginPath();
    ctx.ellipse(px, py, r * 1.6, r * 0.7, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  const damp = ctx.createLinearGradient(0, s * 0.72, 0, s);
  damp.addColorStop(0, 'rgba(92, 72, 50, 0)');
  damp.addColorStop(1, 'rgba(72, 54, 36, 0.22)');
  ctx.fillStyle = damp;
  ctx.fillRect(0, s * 0.72, s, s * 0.28);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  cachedTudorPlaster = tex;
  return tex;
}

/**
 * Builds a swept concave East-Asian pitched pagoda/pavilion roof with gently upturned corner eaves
 * (replaces bare straight `coneGeometry` on 3F & 5F).
 */
export function buildPitchedEaveRoofGeo(
  radius = 3.2,
  height = 1.45,
  sides = 6,
  rings = 7,
  upturn = 0.28
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const segPerSide = 4;
  const totalU = sides * segPerSide;

  for (let ir = 0; ir <= rings; ir++) {
    const v = ir / rings; // 0 = apex, 1 = outer eave edge
    const rBase = Math.pow(v, 0.88) * radius;
    const slopeY = height * Math.pow(1 - v, 1.38);

    for (let iu = 0; iu <= totalU; iu++) {
      const uFrac = iu / totalU;
      const sector = Math.floor(uFrac * sides) % sides;
      const localT = (uFrac * sides) - Math.floor(uFrac * sides);
      const a0 = (sector / sides) * Math.PI * 2;
      const a1 = ((sector + 1) / sides) * Math.PI * 2;

      const x0 = Math.cos(a0) * rBase;
      const z0 = Math.sin(a0) * rBase;
      const x1 = Math.cos(a1) * rBase;
      const z1 = Math.sin(a1) * rBase;

      const cornerness = Math.pow(Math.abs(localT - 0.5) * 2, 2.2);
      const flare = 1 + 0.14 * cornerness * v * v;
      const x = (x0 + (x1 - x0) * localT) * flare;
      const z = (z0 + (z1 - z0) * localT) * flare;
      const eaveLift = upturn * cornerness * Math.pow(v, 2.6);
      positions.push(x, slopeY + eaveLift, z);
      uvs.push(uFrac * sides, v);
    }
  }

  const stride = totalU + 1;
  for (let ir = 0; ir < rings; ir++) {
    for (let iu = 0; iu < totalU; iu++) {
      const a = ir * stride + iu;
      const b = a + 1;
      const c = a + stride;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an organic multi-lobe foliage cluster (olive canopy, rose garland, pine tuft)
 * replacing crude raw `dodecahedronGeometry` primitives. Disposes all temporary sub-geometries.
 */
export function buildFoliageTuftGeo(lobes = 7, spread = 0.55): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < lobes; i++) {
    const phi = (i / lobes) * Math.PI * 2;
    const isCore = i === 0;
    const r = isCore ? 0.34 : 0.22 + (i % 3) * 0.045;
    const part = new THREE.SphereGeometry(r, 9, 7);
    const sx = isCore ? 1.25 : 1.05 + (i % 2) * 0.18;
    const sy = isCore ? 0.78 : 0.62 + ((i + 1) % 3) * 0.12;
    const sz = isCore ? 1.1 : 0.96;
    part.scale(sx, sy, sz);
    const ox = isCore ? 0 : Math.cos(phi) * spread * (0.55 + (i % 2) * 0.35);
    const oy = isCore ? 0.08 : (i % 3 - 0.8) * spread * 0.24;
    const oz = isCore ? 0 : Math.sin(phi) * spread * (0.55 + (i % 2) * 0.35);
    part.translate(ox, oy, oz);
    part.computeVertexNormals();

    const pPos = part.attributes.position;
    const pNorm = part.attributes.normal;
    const pUv = part.attributes.uv;
    const pIdx = part.index;
    const offset = positions.length / 3;
    for (let k = 0; k < pPos.count; k++) {
      positions.push(pPos.getX(k), pPos.getY(k), pPos.getZ(k));
      normals.push(pNorm.getX(k), pNorm.getY(k), pNorm.getZ(k));
      uvs.push(pUv ? pUv.getX(k) : 0, pUv ? pUv.getY(k) : 0);
    }
    if (pIdx) {
      for (let k = 0; k < pIdx.count; k++) indices.push(offset + pIdx.getX(k));
    } else {
      for (let k = 0; k < pPos.count; k++) indices.push(offset + k);
    }
    part.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  merged.setIndex(indices);
  return merged;
}

/** Scrolling silky ink-wash waterfall foam ShaderMaterial (3F cascading cliff falls) */
export function buildAnimatedWaterfallMaterial(tintHex = '#F7FCFF'): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(tintHex) },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      varying vec2 vUv;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        float s1 = vnoise(vec2(vUv.x * 11.0, vUv.y * 5.0 + uTime * 1.45));
        float s2 = vnoise(vec2(vUv.x * 23.0 + 3.1, vUv.y * 9.0 + uTime * 2.3));
        // Noise-modulated wide side & vertical fades eliminate hard rectangular sheet edges
        float xWarp = vUv.x + (s1 - 0.5) * 0.16;
        float sideFade = smoothstep(0.06, 0.38, xWarp) * (1.0 - smoothstep(0.62, 0.94, xWarp));
        float endFade = smoothstep(0.0, 0.22, vUv.y) * (1.0 - smoothstep(0.76, 1.0, vUv.y));
        float ribbons = smoothstep(0.3, 0.86, s1 * 0.62 + s2 * 0.42);
        float core = mix(0.24, 0.92, ribbons);
        float alpha = core * sideFade * endFade * 0.78;
        gl_FragColor = vec4(uColor, alpha);
      }
    `,
  });
}

/** Soft feathered drifting Shanshui cloud/mist band ShaderMaterial (no hard ring seams) */
export function buildFeatheredMistBandMaterial(
  colorHex = '#EFE8DC',
  opacity = 0.44
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color(colorHex) },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uOpacity;
      varying vec2 vUv;
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float vnoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                   mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        float vFade = smoothstep(0.0, 0.36, vUv.y) * (1.0 - smoothstep(0.58, 1.0, vUv.y));
        float n1 = vnoise(vec2(vUv.x * 6.0 + uTime * 0.025, vUv.y * 2.5));
        float n2 = vnoise(vec2(vUv.x * 13.0 - uTime * 0.018, vUv.y * 4.0 + 1.7));
        float cloud = smoothstep(0.24, 0.86, n1 * 0.62 + n2 * 0.38);
        gl_FragColor = vec4(uColor, vFade * cloud * uOpacity);
      }
    `,
  });
}

/**
 * Projects uniform world/local-space box UVs onto merged procedural geometries
 * so masonry, limestone, and slate PBR maps tile cleanly without stretching.
 */
export function applyWorldBoxUVs(
  geometry: THREE.BufferGeometry,
  uvScale = 0.5
): THREE.BufferGeometry {
  const pos = geometry.getAttribute('position');
  if (!pos) return geometry;
  if (!geometry.getAttribute('normal')) {
    geometry.computeVertexNormals();
  }
  const norm = geometry.getAttribute('normal');
  const count = pos.count;
  const uvs = new Float32Array(count * 2);

  for (let i = 0; i < count; i++) {
    const px = pos.getX(i);
    const py = pos.getY(i);
    const pz = pos.getZ(i);
    const nx = Math.abs(norm.getX(i));
    const ny = Math.abs(norm.getY(i));
    const nz = Math.abs(norm.getZ(i));

    let u = 0;
    let v = 0;
    if (ny >= nx && ny >= nz) {
      u = px * uvScale;
      v = pz * uvScale;
    } else if (nx >= ny && nx >= nz) {
      u = pz * uvScale;
      v = py * uvScale;
    } else {
      u = px * uvScale;
      v = py * uvScale;
    }
    uvs[i * 2] = u;
    uvs[i * 2 + 1] = v;
  }

  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geometry;
}


