import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import {
  SPIRAL_CONFIG,
  getHelixAngleRad,
  pilgrimTelemetry,
  type LiteraryBook,
} from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';
import { acoustics } from '../audio/acoustics';
import { getProceduralPBRSuite } from './pbrTextures';
import { loadGIProbes, injectCorridorGIShader } from './giProbes';

const FH = SPIRAL_CONFIG.floorHeight; // 10.5m
const STEPS_PER_FLOOR = SPIRAL_CONFIG.stepsPerFloor; // 36
const STAIR_R = SPIRAL_CONFIG.stairRadius; // 4.8m
const STAIR_W = SPIRAL_CONFIG.stairWidth; // 1.56m
const RIBBON_R = SPIRAL_CONFIG.ribbonRadius; // 6.55m (low intimate reading credenza)
const TREAD_TOP_OFF = SPIRAL_CONFIG.treadTopOffset; // 0.14m
const MAX_HELIX_FLOOR = SPIRAL_CONFIG.totalFloors - 2; // 18 (19F climbs 189.0m -> 199.5m)
const WINDOW_SIZE = 4; // [cur-1 .. cur+2] O(1) sliding window

/**
 * Projects box-triplanar meter-scale UVs onto extruded stone geometries so
 * bevels, side extrudes, and walking tops share crisp, unstretched grain.
 */
function applyMeterBoxUVs(geo: THREE.BufferGeometry, metersPerTile = 1.6): void {
  geo.computeVertexNormals();
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const uvs = new Float32Array(pos.count * 2);
  const inv = 1 / Math.max(0.1, metersPerTile);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ax = Math.abs(nrm.getX(i));
    const ay = Math.abs(nrm.getY(i));
    const az = Math.abs(nrm.getZ(i));
    if (ay >= ax && ay >= az) {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = z * inv;
    } else if (ax >= az) {
      uvs[i * 2] = z * inv;
      uvs[i * 2 + 1] = y * inv;
    } else {
      uvs[i * 2] = x * inv;
      uvs[i * 2 + 1] = y * inv;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

function buildFloorHelixCurve(
  radius: number,
  yOffset = 0,
  samples = 72
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const angle = t * Math.PI * 2 * SPIRAL_CONFIG.turnsPerFloor;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, t * FH + yOffset, Math.sin(angle) * radius));
  }
  return new THREE.CatmullRomCurve3(pts);
}

/**
 * Ensures Three.js 0.169+ `aoMap` compatibility by copying `uv` into `uv1` if absent.
 */
function ensureUV1(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  if (!geo.attributes.uv1 && geo.attributes.uv) {
    geo.setAttribute('uv1', geo.attributes.uv.clone());
  }
  return geo;
}

/**
 * Extrudes a closed clockwise 2D cross-section `[radialOffset, verticalOffset]`
 * along exactly ONE helical floor turn (0 -> 2*PI, rise = 10.5m), with optional
 * seam-free radial/normal cavity AO vertex colors.
 */
function buildSingleFloorProfileHelix(
  radius: number,
  yOffset: number,
  profilePts: Array<[number, number]>,
  segments = 72,
  uRepeat = 24,
  vMetersPerTile = 2.4,
  evalAO?: (dr: number, dy: number, nR: number, nY: number) => number
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const colors: number[] | null = evalAO ? [] : null;
  const indices: number[] = [];

  const edgeLens: number[] = [];
  for (let e = 0; e < profilePts.length; e++) {
    const p0 = profilePts[e];
    const p1 = profilePts[(e + 1) % profilePts.length];
    edgeLens.push(Math.hypot(p1[0] - p0[0], p1[1] - p0[1]));
  }

  let vOffset = 0;
  let accumPerim = 0;
  const invVMeters = 1 / Math.max(0.1, vMetersPerTile);

  for (let e = 0; e < profilePts.length; e++) {
    const p0 = profilePts[e];
    const p1 = profilePts[(e + 1) % profilePts.length];
    const dr = p1[0] - p0[0];
    const dy = p1[1] - p0[1];
    const len = edgeLens[e] || 1e-5;
    const nR = -dy / len;
    const nY = dr / len;

    const v0 = accumPerim * invVMeters;
    accumPerim += len;
    const v1 = accumPerim * invVMeters;

    const ao0 = evalAO ? evalAO(p0[0], p0[1], nR, nY) : 1.0;
    const ao1 = evalAO ? evalAO(p1[0], p1[1], nR, nY) : 1.0;

    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const angle = t * Math.PI * 2 * SPIRAL_CONFIG.turnsPerFloor;
      const y = t * FH + yOffset;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const cx = cosA * radius;
      const cz = sinA * radius;

      positions.push(
        cx + cosA * p0[0],
        y + p0[1],
        cz + sinA * p0[0],
        cx + cosA * p1[0],
        y + p1[1],
        cz + sinA * p1[0]
      );

      const nx = cosA * nR;
      const nz = sinA * nR;
      normals.push(nx, nY, nz, nx, nY, nz);
      uvs.push(t * uRepeat, v0, t * uRepeat, v1);
      if (colors) {
        colors.push(ao0, ao0 * 0.99, ao0 * 0.97, ao1, ao1 * 0.99, ao1 * 0.97);
      }
    }

    for (let i = 0; i < segments; i++) {
      const a = vOffset + i * 2;
      const b = vOffset + i * 2 + 1;
      const c = vOffset + (i + 1) * 2;
      const d = vOffset + (i + 1) * 2 + 1;
      indices.push(a, c, b, b, c, d);
    }
    vOffset += (segments + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  if (colors) {
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  }
  geo.setIndex(indices);
  return ensureUV1(geo);
}

// ============================================================================
// Archival 4-Material Bookbinding Textures & Sculpted Spine Geometry Helpers
// ============================================================================

interface BookTexturePair {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
}

interface ArchivalBookTextures {
  linen: BookTexturePair;
  vellum: BookTexturePair;
  calfskin: BookTexturePair;
  fabric: BookTexturePair;
  dispose: () => void;
}

function hashSpine(bay: number, row: number, k: number, salt: number): number {
  let x = (bay * 374761393 + row * 668265263 + k * 2147483647 + salt * 1597334677) | 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x = x ^ (x >>> 16);
  return ((x >>> 0) % 100000) / 100000;
}

/**
 * Generates 4 compact 256×256 procedural PBR texture pairs (albedo modulation + normal map)
 * for archival cloth linen, aged matte vellum parchment, pebbled calfskin leather & faded buckram.
 * Albedo bases stay high-value neutral (~0.80–1.0) so per-instance colors tint faithfully.
 */
function createArchivalBookTextures(): ArchivalBookTextures {
  const S = 256;

  const makePair = (
    evalSample: (x: number, y: number) => { lum: number; h: number },
    normalStrength: number
  ): BookTexturePair => {
    const ac = document.createElement('canvas');
    const nc = document.createElement('canvas');
    ac.width = nc.width = S;
    ac.height = nc.height = S;
    const actx = ac.getContext('2d')!;
    const nctx = nc.getContext('2d')!;
    const aImg = actx.createImageData(S, S);
    const heights = new Float32Array(S * S);

    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const s = evalSample(x, y);
        heights[y * S + x] = s.h;
        const c = Math.max(0, Math.min(255, Math.round(s.lum * 255)));
        const i = (y * S + x) * 4;
        aImg.data[i] = c;
        aImg.data[i + 1] = Math.max(0, Math.min(255, Math.round(c * 0.99)));
        aImg.data[i + 2] = Math.max(0, Math.min(255, Math.round(c * 0.96)));
        aImg.data[i + 3] = 255;
      }
    }
    actx.putImageData(aImg, 0, 0);

    const nImg = nctx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      const ym = (y - 1 + S) % S;
      const yp = (y + 1) % S;
      for (let x = 0; x < S; x++) {
        const xm = (x - 1 + S) % S;
        const xp = (x + 1) % S;
        const dx = (heights[y * S + xp] - heights[y * S + xm]) * normalStrength;
        const dy = (heights[yp * S + x] - heights[ym * S + x]) * normalStrength;
        const len = Math.hypot(dx, dy, 1);
        const i = (y * S + x) * 4;
        nImg.data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
        nImg.data[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
        nImg.data[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
        nImg.data[i + 3] = 255;
      }
    }
    nctx.putImageData(nImg, 0, 0);

    const map = new THREE.CanvasTexture(ac);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    map.needsUpdate = true;

    const normalMap = new THREE.CanvasTexture(nc);
    normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.anisotropy = 4;
    normalMap.needsUpdate = true;

    return { map, normalMap };
  };

  // 1. Old woven linen cloth (fine crisscross weave + soft slub + subtle age edge patina)
  const linen = makePair((x, y) => {
    const warp = Math.sin(x * 1.65) * 0.06;
    const weft = Math.cos(y * 1.55) * 0.06;
    const slub = Math.sin(x * 0.19 + Math.cos(y * 0.11) * 2.3) * 0.035;
    const speck = Math.sin(x * 0.87 + y * 0.61) * 0.025;
    const patina = 0.90 + slub + (warp + weft) * 0.65 + speck;
    return { lum: patina, h: warp * 2.2 + weft * 2.2 + slub * 1.8 };
  }, 1.8);

  // 2. Aged matte vellum parchment (mottled organic skin grain + delicate foxing speckles)
  const vellum = makePair((x, y) => {
    const mottle =
      Math.sin(x * 0.09 + Math.cos(y * 0.07) * 2.4) * 0.05 +
      Math.cos(y * 0.12 - Math.sin(x * 0.08) * 1.9) * 0.04;
    const grain = Math.sin(x * 0.72 + y * 0.43) * 0.02;
    const fox = Math.pow(Math.max(0, Math.sin(x * 0.31 + y * 0.27) * Math.cos(x * 0.17 - y * 0.23)), 5.0) * -0.14;
    return { lum: 0.92 + mottle + grain + fox, h: mottle * 1.4 + grain * 1.1 };
  }, 1.1);

  // 3. Worn calfskin leather (fine pebbled morocco grain + rubbed edge shading)
  const calfskin = makePair((x, y) => {
    const pebble =
      Math.sin(x * 0.95 + Math.cos(y * 0.85) * 1.2) *
      Math.cos(y * 1.05 + Math.sin(x * 0.75) * 1.1);
    const crease = Math.sin(x * 0.18 + Math.sin(y * 0.06) * 2.2) * 0.05;
    const patina = 0.87 + pebble * 0.045 + crease;
    return { lum: patina, h: pebble * 0.48 + crease * 1.6 };
  }, 2.4);

  // 4. Faded woven buckram fabric (coarser vertical ribbing + gentle sun-fade mottling)
  const fabric = makePair((x, y) => {
    const rib = Math.sin(x * 2.1) * 0.055 + Math.cos(y * 0.85) * 0.035;
    const fade = Math.sin(y * 0.05) * 0.055 + Math.cos(x * 0.13 + y * 0.09) * 0.04;
    return { lum: 0.88 + rib + fade, h: rib * 2.6 + fade * 1.0 };
  }, 2.0);

  return {
    linen,
    vellum,
    calfskin,
    fabric,
    dispose: () => {
      for (const pair of [linen, vellum, calfskin, fabric]) {
        pair.map.dispose();
        pair.normalMap.dispose();
      }
    },
  };
}

function normalizeSpinePart(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = g.index ? g.toNonIndexed() : g.clone();
  if (!out.getAttribute('normal')) out.computeVertexNormals();
  if (!out.getAttribute('uv')) {
    const count = out.getAttribute('position').count;
    out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  for (const key of Object.keys(out.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      out.deleteAttribute(key);
    }
  }
  g.dispose();
  return out;
}

/** Builds a curved wrap-around spine rib or waist-band arc hugging the rounded -Z book spine */
function buildCurvedSpineBand(
  bhw: number,
  spineBaseZ: number,
  spineBulge: number,
  centerY: number,
  bandHeight: number,
  radialThickness: number,
  segments = 7
): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const halfH = bandHeight * 0.5;
  const arcPts: Array<[number, number]> = [];
  for (let i = 0; i <= segments; i++) {
    const u = (i / segments) * 2 - 1; // -1 .. +1 across book width
    const x = u * bhw * 0.89;
    const z = spineBaseZ - Math.sqrt(Math.max(0, 1 - u * u)) * spineBulge - radialThickness * 0.42;
    arcPts.push([x, z]);
  }
  for (let i = 0; i < segments; i++) {
    const [x0, z0] = arcPts[i];
    const [x1, z1] = arcPts[i + 1];
    const dx = x1 - x0;
    const dz = z1 - z0;
    const segLen = Math.hypot(dx, dz) + 0.0012;
    const ang = -Math.atan2(dz, dx);
    const segGeo = new THREE.BoxGeometry(segLen, halfH * 2, radialThickness);
    segGeo.rotateY(ang);
    segGeo.translate((x0 + x1) * 0.5, centerY, (z0 + z1) * 0.5);
    parts.push(normalizeSpinePart(segGeo));
  }
  const merged = mergeGeometries(parts, false) ?? parts[0];
  for (const p of parts) {
    if (p !== merged) p.dispose();
  }
  return merged;
}

/** Adds radial cavity AO vertex colors to vertical oak dividers (sunlit front -> deep back wall seam) */
function applyDividerCavityAO(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // -0.34 facing stairs -> +0.34 deep against back panel
    const y = pos.getY(i); // -0.64 bottom -> +0.64 top
    const depthT = THREE.MathUtils.clamp((x + 0.34) / 0.68, 0, 1);
    const depthAO = THREE.MathUtils.lerp(0.98, 0.54, Math.pow(depthT, 1.15));
    const shelfJointAO = THREE.MathUtils.smoothstep(Math.abs(y), 0.44, 0.64);
    const shelfMidAO = 1.0 - 0.12 * Math.exp(-Math.pow(y / 0.08, 2));
    const ao = depthAO * (1.0 - 0.16 * shelfJointAO) * shelfMidAO;
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * 0.985;
    colors[i * 3 + 2] = ao * 0.95;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Subtle vertical & recessed-back vertex AO on sculpted book volumes (spines pop, deep crevices recede) */
function applyBookCavityAO(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i); // negative Z is rounded spine facing stairs; positive Z is deep inner rear
    const y = pos.getY(i);
    const depthT = THREE.MathUtils.clamp((z + 0.145) / 0.29, 0, 1);
    const depthAO = THREE.MathUtils.lerp(1.0, 0.50, Math.pow(depthT, 1.1));
    const edgeY = THREE.MathUtils.smoothstep(Math.abs(y), 0.14, 0.20);
    const ao = depthAO * (1.0 - 0.18 * edgeY);
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * 0.99;
    colors[i * 3 + 2] = ao * 0.97;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Deepens tread underside & back edge contact while preserving crisp sunlit walking surface & front nose */
function applyTreadContactAO(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const underAO = THREE.MathUtils.lerp(0.54, 1.0, THREE.MathUtils.smoothstep(y, -0.095, -0.015));
    const backAO = 1.0 - 0.16 * THREE.MathUtils.smoothstep(z, 0.18, 0.44);
    const ao = underAO * backAO;
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * 0.99;
    colors[i * 3 + 2] = ao * 0.96;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

/** Darkens upper riser shadow tucked directly beneath overhanging tread nosing */
function applyRiserContactAO(geo: THREE.BufferGeometry): void {
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i); // spans -0.32 .. -0.04
    const t = THREE.MathUtils.clamp((y + 0.32) / 0.28, 0, 1);
    const underNoseShadow = 1.0 - 0.44 * Math.pow(t, 1.7);
    const bottomCrevice = 1.0 - 0.16 * Math.pow(1 - t, 3.0);
    const ao = THREE.MathUtils.clamp(underNoseShadow * bottomCrevice, 0.50, 0.92);
    colors[i * 3] = ao;
    colors[i * 3 + 1] = ao * 0.975;
    colors[i * 3 + 2] = ao * 0.935;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

interface FloorModuleAssets {
  backWallGeo: THREE.BufferGeometry;
  oakTrimGeo: THREE.BufferGeometry;
  oakTopBeamGeo: THREE.BufferGeometry;
  stoneKickGeo: THREE.BufferGeometry;
  coveGeo: THREE.BufferGeometry;
  stairTravGeo: THREE.BufferGeometry;
  handrailGeo: THREE.BufferGeometry;
  landingPadGeo: THREE.BufferGeometry;
  landingCorbelGeo: THREE.BufferGeometry;
  treadGeo: THREE.BufferGeometry;
  riserGeo: THREE.BufferGeometry;
  nosingGeo: THREE.BufferGeometry;
  balusterGeo: THREE.BufferGeometry;
  dividerGeo: THREE.BufferGeometry;
  bracketGeo: THREE.BufferGeometry;
  outerStrapGeo: THREE.BufferGeometry;
  bookendGeo: THREE.BufferGeometry;
  bookGeo: THREE.BufferGeometry;
  bookPageGeo: THREE.BufferGeometry;
  bookGiltBandGeo: THREE.BufferGeometry;
  bookSubtleBandGeo: THREE.BufferGeometry;
  interactiveBookGeo: THREE.BufferGeometry;
  interactivePageGeo: THREE.BufferGeometry;
  interactiveGiltBandGeo: THREE.BufferGeometry;
  treadMats: THREE.Matrix4[];
  riserMats: THREE.Matrix4[];
  balusterMats: THREE.Matrix4[];
  dividerMats: THREE.Matrix4[];
  bracketMats: THREE.Matrix4[];
  outerStrapMats: THREE.Matrix4[];
  bookendMats: THREE.Matrix4[];
  booksLinenMats: THREE.Matrix4[];
  booksLinenColors: THREE.Color[];
  booksVellumMats: THREE.Matrix4[];
  booksVellumColors: THREE.Color[];
  booksCalfskinMats: THREE.Matrix4[];
  booksCalfskinColors: THREE.Color[];
  booksFabricMats: THREE.Matrix4[];
  booksFabricColors: THREE.Color[];
  bookGiltBandMats: THREE.Matrix4[];
  bookSubtleBandMats: THREE.Matrix4[];
}

function buildFloorModuleAssets(): FloorModuleAssets {
  const segs = 72;
  const oakURepeat = 28;
  const stairURepeat = 24;
  const stoneKickURepeat = 36;

  // Sleek 2-tier waist/chest-high reading credenza profiles (total height 1.42m, compact depth ~0.72m)
  const backWallProfile: Array<[number, number]> = [
    [-0.06, 0.64],
    [-0.04, 0.66],
    [0.04, 0.66],
    [0.06, 0.64],
    [0.06, -0.64],
    [0.04, -0.66],
    [-0.04, -0.66],
    [-0.06, -0.64],
  ];
  const toeProfile: Array<[number, number]> = [
    [-0.34, 0.10],
    [-0.32, 0.12],
    [0.34, 0.12],
    [0.36, 0.10],
    [0.36, 0.0],
    [-0.24, 0.0],
    [-0.26, 0.08],
    [-0.34, 0.09],
  ];
  const stoneKickProfile: Array<[number, number]> = [
    [-0.36, 0.10],
    [0.36, 0.10],
    [0.38, 0.06],
    [0.38, -0.14],
    [-0.36, -0.14],
    [-0.36, 0.06],
  ];
  const shelfOffsets = [0.12, 0.72];
  const shelfProfile: Array<[number, number]> = [
    [-0.36, 0.018],
    [-0.345, 0.032],
    [-0.32, 0.032],
    [0.31, 0.032],
    [0.33, 0.016],
    [0.33, -0.016],
    [0.31, -0.032],
    [-0.28, -0.032],
    [-0.30, -0.018],
    [-0.345, -0.03],
    [-0.36, -0.016],
  ];
  const corProfile: Array<[number, number]> = [
    [-0.42, 0.08],
    [-0.39, 0.12],
    [0.36, 0.12],
    [0.38, 0.08],
    [0.38, 0.03],
    [0.34, 0.0],
    [-0.28, 0.0],
    [-0.30, -0.02],
    [-0.38, -0.02],
    [-0.42, 0.04],
  ];
  const coveProfile: Array<[number, number]> = [
    [-0.32, -0.018],
    [-0.12, -0.018],
    [-0.12, -0.026],
    [-0.32, -0.026],
  ];

  // Stair structural spine & inner/outer stringers aligned flush under treads
  const railHalfW = STAIR_W * 0.5 - 0.06; // 0.72m -> inner r=4.08m, outer r=5.52m
  const stSpineProfile: Array<[number, number]> = [
    [-0.36, 0.04],
    [0.36, 0.04],
    [0.38, -0.02],
    [0.20, -0.34],
    [-0.20, -0.34],
    [-0.38, -0.02],
  ];
  const strProfile: Array<[number, number]> = [
    [-0.085, 0.12],
    [0.085, 0.12],
    [0.105, 0.06],
    [0.075, -0.14],
    [-0.075, -0.14],
    [-0.105, 0.06],
  ];

  // Cavity AO evaluators balanced cleanly with baked 2-bounce corridor GI probes (rich recesses, never crushed black)
  const evalBackWallAO = (_dr: number, dy: number, nR: number) => {
    if (nR > 0.2) return 0.82; // outer rear face
    const cornerDark = THREE.MathUtils.smoothstep(Math.abs(dy), 0.36, 0.66);
    const midShelfShadow = Math.exp(-Math.pow((dy + 0.02) / 0.16, 2));
    return THREE.MathUtils.clamp(0.70 - 0.16 * cornerDark - 0.08 * midShelfShadow, 0.50, 0.72);
  };
  const evalShelfAO = (dr: number, _dy: number, nR: number, nY: number) => {
    const depthT = THREE.MathUtils.clamp((dr + 0.36) / 0.72, 0, 1);
    if (nY < -0.3) return THREE.MathUtils.lerp(0.68, 0.48, depthT); // deep shadow under shelf
    if (nR < -0.45) return 0.98; // crisp sunlit front lip
    return THREE.MathUtils.lerp(0.98, 0.52, Math.pow(depthT, 1.12)); // sunlit ledge -> recessed shadow behind books
  };
  const evalTopBeamAO = (dr: number, _dy: number, nR: number, nY: number) => {
    const depthT = THREE.MathUtils.clamp((dr + 0.42) / 0.80, 0, 1);
    if (nY < -0.35) return THREE.MathUtils.lerp(0.64, 0.46, depthT); // deep recess overhanging upper cubbies
    if (nR < -0.45) return 0.96;
    if (nY > 0.35) {
      const edgeBevel = THREE.MathUtils.smoothstep(Math.abs(dr), 0.26, 0.42);
      return 1.0 - edgeBevel * 0.10; // luminous grazing top rail with crisp softened edges
    }
    return 0.82;
  };
  const evalStairSpineAO = (_dr: number, _dy: number, _nR: number, nY: number) => {
    if (nY < -0.25) return 0.60; // sculptural sweeping underside shadow
    if (nY > 0.3) return 0.96;
    return 0.78;
  };

  const backWallGeo = buildSingleFloorProfileHelix(
    RIBBON_R + 0.24,
    0.70,
    backWallProfile,
    segs,
    oakURepeat * 0.85,
    2.4,
    evalBackWallAO
  );
  const toePlinth = buildSingleFloorProfileHelix(RIBBON_R, 0.0, toeProfile, segs, oakURepeat, 2.0, evalShelfAO);
  const shelfGeos = shelfOffsets.map((yOff) =>
    buildSingleFloorProfileHelix(RIBBON_R, yOff, shelfProfile, segs, oakURepeat, 2.0, evalShelfAO)
  );
  const oakTopBeamGeo = buildSingleFloorProfileHelix(
    RIBBON_R,
    1.30,
    corProfile,
    segs,
    oakURepeat,
    2.0,
    evalTopBeamAO
  );
  const oakTrimGeo = ensureUV1(mergeGeometries([toePlinth, ...shelfGeos])!);

  const stoneKickGeo = buildSingleFloorProfileHelix(
    RIBBON_R + 0.04,
    -0.06,
    stoneKickProfile,
    segs,
    stoneKickURepeat,
    1.6,
    (_dr, _dy, _nR, nY) => (nY < -0.2 ? 0.55 : 0.82)
  );

  const coveGeo = mergeGeometries(
    [0.72, 1.296].map((yOff) =>
      buildSingleFloorProfileHelix(RIBBON_R, yOff, coveProfile, segs, 12, 1.0)
    )
  )!;

  const stSpine = buildSingleFloorProfileHelix(STAIR_R, 0.0, stSpineProfile, segs, stairURepeat, 1.6, evalStairSpineAO);
  const inStr = buildSingleFloorProfileHelix(
    STAIR_R - railHalfW,
    0.04,
    strProfile,
    segs,
    stairURepeat,
    1.6,
    evalStairSpineAO
  );
  const outStr = buildSingleFloorProfileHelix(
    STAIR_R + railHalfW,
    0.04,
    strProfile,
    segs,
    stairURepeat,
    1.6,
    evalStairSpineAO
  );
  const stairTravGeo = ensureUV1(mergeGeometries([stSpine, inStr, outStr])!);

  const innerRail = new THREE.TubeGeometry(
    buildFloorHelixCurve(STAIR_R - railHalfW, TREAD_TOP_OFF + 0.96, segs),
    segs,
    0.036,
    10,
    false
  );
  const outerRail = new THREE.TubeGeometry(
    buildFloorHelixCurve(STAIR_R + railHalfW, TREAD_TOP_OFF + 0.96, segs),
    segs,
    0.036,
    10,
    false
  );
  const handrailGeo = mergeGeometries([innerRail, outerRail])!;

  // Compact stone/oak landing pad bridging stairs (r = 5.45m) flush to low credenza (r = 6.30m)
  const padShape = new THREE.Shape();
  padShape.moveTo(5.45, -0.22);
  padShape.lineTo(6.30, -0.22);
  padShape.lineTo(6.30, 0.115);
  padShape.lineTo(6.27, 0.14);
  padShape.lineTo(5.48, 0.14);
  padShape.lineTo(5.45, 0.115);
  padShape.closePath();
  const landingPadGeo = new THREE.ExtrudeGeometry(padShape, {
    depth: 1.56,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.016,
    bevelSegments: 2,
  });
  landingPadGeo.translate(0, 0, -0.78);
  // Adjust top to sit exactly at TREAD_TOP_OFF (0.14m - bevel handled cleanly by translating -0.016)
  landingPadGeo.translate(0, -0.016, 0);
  applyMeterBoxUVs(landingPadGeo, 1.8);
  ensureUV1(landingPadGeo);

  const corbShape = new THREE.Shape();
  corbShape.moveTo(5.45, -0.22);
  corbShape.lineTo(6.30, -0.22);
  corbShape.lineTo(6.30, -0.52);
  corbShape.lineTo(5.88, -0.34);
  corbShape.lineTo(5.45, -0.58);
  corbShape.closePath();
  const landingCorbelGeo = new THREE.ExtrudeGeometry(corbShape, {
    depth: 0.88,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  landingCorbelGeo.translate(0, 0, -0.44);
  applyMeterBoxUVs(landingCorbelGeo, 1.8);
  ensureUV1(landingCorbelGeo);

  // EXACT chamfered travertine tread: TOP walking surface at EXACT local y = 0.0
  // When placed at y = baseY + TREAD_TOP_OFF, top surface === getStepSurfacePose(stepIdx).treadTopY!
  const bev = 0.012;
  const hw = STAIR_W * 0.5 - bev;
  const trShape = new THREE.Shape();
  trShape.moveTo(-hw, -0.095 + bev);
  trShape.lineTo(hw, -0.095 + bev);
  trShape.lineTo(hw, -bev - 0.012);
  trShape.lineTo(hw - 0.018, -bev);
  trShape.lineTo(-hw + 0.018, -bev);
  trShape.lineTo(-hw, -bev - 0.012);
  trShape.closePath();
  const treadGeo = new THREE.ExtrudeGeometry(trShape, {
    depth: 0.88,
    bevelEnabled: true,
    bevelThickness: bev,
    bevelSize: bev,
    bevelSegments: 2,
  });
  treadGeo.translate(0, 0, -0.44);
  applyMeterBoxUVs(treadGeo, 1.5);
  ensureUV1(treadGeo);
  applyTreadContactAO(treadGeo);

  // Chamfered stone riser sealing gap beneath each tread to the previous step
  const riserGeo = new THREE.BoxGeometry(STAIR_W - 0.08, 0.28, 0.08);
  riserGeo.translate(0, -0.18, -0.38);
  applyMeterBoxUVs(riserGeo, 1.5);
  ensureUV1(riserGeo);
  applyRiserContactAO(riserGeo);

  // Recessed brushed-brass stair-nosing inlay along each tread's leading edge
  const nosingGeo = new THREE.BoxGeometry(STAIR_W - 0.20, 0.010, 0.022);
  nosingGeo.translate(0, -0.002, -0.422);

  // Turned brushed-brass stanchion / baluster spanning tread top to handrail underside (0.96m)
  const balPts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.044, 0.0),
    new THREE.Vector2(0.044, 0.036),
    new THREE.Vector2(0.031, 0.056),
    new THREE.Vector2(0.022, 0.082),
    new THREE.Vector2(0.018, 0.44),
    new THREE.Vector2(0.030, 0.47),
    new THREE.Vector2(0.018, 0.50),
    new THREE.Vector2(0.016, 0.87),
    new THREE.Vector2(0.029, 0.91),
    new THREE.Vector2(0.029, 0.96),
    new THREE.Vector2(0.0, 0.96),
  ];
  const balusterGeo = new THREE.LatheGeometry(balPts, 10);

  // Chamfered vertical oak divider (2-tier credenza height)
  const divShape = new THREE.Shape();
  divShape.moveTo(-0.34, -0.64);
  divShape.lineTo(0.30, -0.64);
  divShape.lineTo(0.34, -0.56);
  divShape.lineTo(0.34, 0.58);
  divShape.lineTo(0.28, 0.64);
  divShape.lineTo(-0.34, 0.64);
  divShape.closePath();
  const dividerGeo = new THREE.ExtrudeGeometry(divShape, {
    depth: 0.056,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.007,
    bevelSegments: 2,
  });
  dividerGeo.center();
  const divUv = dividerGeo.attributes.uv;
  for (let i = 0; i < divUv.count; i++) {
    divUv.setXY(i, divUv.getY(i) * 0.42, divUv.getX(i) * 0.42);
  }
  divUv.needsUpdate = true;
  ensureUV1(dividerGeo);
  applyDividerCavityAO(dividerGeo);

  // Curved brushed-brass corbel shelf bracket with inner scroll strut & filigree rivet (all non-indexed for safe merge)
  const brkShape = new THREE.Shape();
  brkShape.moveTo(0.0, 0.0);
  brkShape.lineTo(0.14, 0.0);
  brkShape.lineTo(0.14, -0.02);
  brkShape.lineTo(0.114, -0.02);
  brkShape.absarc(0.114, -0.114, 0.094, Math.PI * 0.5, Math.PI, false);
  brkShape.lineTo(0.02, -0.14);
  brkShape.lineTo(0.0, -0.14);
  brkShape.closePath();
  const brkBodyRaw = new THREE.ExtrudeGeometry(brkShape, {
    depth: 0.056,
    curveSegments: 12,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  brkBodyRaw.translate(0, 0, -0.028);
  brkBodyRaw.rotateY(-Math.PI / 2);
  const brkStrutRaw = new THREE.BoxGeometry(0.014, 0.012, 0.118);
  brkStrutRaw.rotateX(Math.PI * 0.25);
  brkStrutRaw.translate(0, -0.052, -0.052);
  const brkRivetRaw = new THREE.CylinderGeometry(0.012, 0.012, 0.072, 10);
  brkRivetRaw.rotateZ(Math.PI * 0.5);
  brkRivetRaw.translate(0, -0.044, -0.044);

  const normalizeForMerge = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    const out = g.index ? g.toNonIndexed() : g.clone();
    if (!out.getAttribute('normal')) out.computeVertexNormals();
    // Drop UVs if mismatched; brass bracket uses solid satin normal/roughness maps cleanly via matching uv
    if (!out.getAttribute('uv')) {
      const count = out.getAttribute('position').count;
      out.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
    }
    return out;
  };
  const brkBody = normalizeForMerge(brkBodyRaw);
  const brkStrut = normalizeForMerge(brkStrutRaw);
  const brkRivet = normalizeForMerge(brkRivetRaw);
  brkBodyRaw.dispose();
  brkStrutRaw.dispose();
  brkRivetRaw.dispose();

  const bracketGeo = mergeGeometries([brkBody, brkStrut, brkRivet], false) ?? brkBody;
  if (bracketGeo !== brkBody) {
    brkBody.dispose();
  }
  brkStrut.dispose();
  brkRivet.dispose();

  // Outer brass pilaster strap bracket
  const strapShape = new THREE.Shape();
  strapShape.moveTo(-0.02, -0.28);
  strapShape.lineTo(0.02, -0.28);
  strapShape.lineTo(0.02, 0.28);
  strapShape.lineTo(-0.02, 0.28);
  strapShape.closePath();
  const outerStrapGeo = new THREE.ExtrudeGeometry(strapShape, {
    depth: 0.044,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  outerStrapGeo.center();

  // L-shaped brushed-brass bookend
  const beShape = new THREE.Shape();
  beShape.moveTo(-0.004, 0.0);
  beShape.lineTo(0.075, 0.0);
  beShape.lineTo(0.075, 0.008);
  beShape.lineTo(0.004, 0.008);
  beShape.lineTo(0.004, 0.16);
  beShape.lineTo(-0.004, 0.16);
  beShape.closePath();
  const bookendGeo = new THREE.ExtrudeGeometry(beShape, {
    depth: 0.15,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
  });
  bookendGeo.translate(0, 0, -0.075);

  // Sculpted rounded-spine hardcover museum book with French-joint hinges, cover overhangs & head/tail caps
  const bhw = 0.038;
  const bhd = 0.145;
  const bookTotalH = 0.38;
  const spineBulge = 0.022;
  const bkShape = new THREE.Shape();
  bkShape.moveTo(-bhw, -bhd);
  bkShape.lineTo(bhw, -bhd);
  bkShape.lineTo(bhw, bhd * 0.78);
  // Subtle French-joint hinge groove where cover board meets curved spine
  bkShape.lineTo(bhw - 0.0035, bhd * 0.83);
  bkShape.lineTo(bhw - 0.001, bhd * 0.87);
  bkShape.quadraticCurveTo(bhw * 0.82, bhd + spineBulge * 0.65, 0, bhd + spineBulge);
  bkShape.quadraticCurveTo(-bhw * 0.82, bhd + spineBulge * 0.65, -(bhw - 0.001), bhd * 0.87);
  bkShape.lineTo(-(bhw - 0.0035), bhd * 0.83);
  bkShape.lineTo(-bhw, bhd * 0.78);
  bkShape.closePath();

  const coverCoreRaw = new THREE.ExtrudeGeometry(bkShape, {
    depth: bookTotalH - 0.012,
    curveSegments: 8,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  coverCoreRaw.rotateX(-Math.PI / 2);
  coverCoreRaw.center();

  // Slightly proud upper & lower cover board overhang rims framing the recessed page block
  const boardLipL = new THREE.BoxGeometry(0.0085, bookTotalH + 0.006, bhd * 1.94);
  boardLipL.translate(-bhw + 0.0018, 0, 0.008);
  const boardLipR = new THREE.BoxGeometry(0.0085, bookTotalH + 0.006, bhd * 1.94);
  boardLipR.translate(bhw - 0.0018, 0, 0.008);

  // Subtle rolled headcap & tailcap lip across top & bottom of rounded spine
  const headCap = buildCurvedSpineBand(bhw, -bhd * 0.90, spineBulge, bookTotalH * 0.5 - 0.002, 0.016, 0.012, 7);
  const tailCap = buildCurvedSpineBand(bhw, -bhd * 0.90, spineBulge, -bookTotalH * 0.5 + 0.002, 0.016, 0.012, 7);

  const bookGeo = mergeGeometries(
    [
      normalizeSpinePart(coverCoreRaw),
      normalizeSpinePart(boardLipL),
      normalizeSpinePart(boardLipR),
      normalizeSpinePart(headCap),
      normalizeSpinePart(tailCap),
    ],
    false
  )!;
  applyBookCavityAO(bookGeo);

  // Recessed cream-ivory aged page block tucked cleanly inside overhanging boards
  const bookPageGeo = new THREE.BoxGeometry(0.060, bookTotalH - 0.032, 0.258);
  bookPageGeo.translate(0, 0, 0.012);

  // Full-width curved wrap-around gilt cord ribs + embossed title waist-band cartouche (烫金腰封凹凸)
  const g1 = buildCurvedSpineBand(bhw, -bhd * 0.89, spineBulge, 0.132, 0.008, 0.010, 7);
  const g2 = buildCurvedSpineBand(bhw, -bhd * 0.89, spineBulge, 0.088, 0.007, 0.010, 7);
  const gWaist = buildCurvedSpineBand(bhw, -bhd * 0.89, spineBulge, 0.024, 0.036, 0.013, 7);
  const g3 = buildCurvedSpineBand(bhw, -bhd * 0.89, spineBulge, -0.078, 0.007, 0.010, 7);
  const g4 = buildCurvedSpineBand(bhw, -bhd * 0.89, spineBulge, -0.128, 0.008, 0.010, 7);
  const bookGiltBandGeo = mergeGeometries([g1, g2, gWaist, g3, g4], false)!;
  for (const p of [g1, g2, gWaist, g3, g4]) p.dispose();

  // Subtle blind-tooled / thin antique-brass fillet bands for select linen, vellum & fabric volumes
  const sTop = buildCurvedSpineBand(bhw, -bhd * 0.89, spineBulge, 0.148, 0.007, 0.008, 7);
  const sMid = buildCurvedSpineBand(bhw, -bhd * 0.89, spineBulge, 0.032, 0.012, 0.009, 7);
  const sBot = buildCurvedSpineBand(bhw, -bhd * 0.89, spineBulge, -0.142, 0.007, 0.008, 7);
  const bookSubtleBandGeo = mergeGeometries([sTop, sMid, sBot], false)!;
  for (const p of [sTop, sMid, sBot]) p.dispose();

  // Slightly larger hero interactive literary folio book
  const interactiveBookGeo = bookGeo.clone();
  interactiveBookGeo.scale(1.42, 1.18, 1.18);
  const interactivePageGeo = bookPageGeo.clone();
  interactivePageGeo.scale(1.38, 1.15, 1.15);
  const interactiveGiltBandGeo = bookGiltBandGeo.clone();
  interactiveGiltBandGeo.scale(1.42, 1.18, 1.18);

  // Build local-floor instanced transform matrices
  const dummy = new THREE.Object3D();
  const toMat = (x: number, y: number, z: number, rotY: number, tiltZ = 0, sx = 1, sy = 1, sz = 1) => {
    dummy.position.set(x, y, z);
    dummy.rotation.set(0, rotY, tiltZ);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    return dummy.matrix.clone();
  };

  // 36 treads & risers per floor matching getStepSurfacePose EXACTLY
  const treadMats: THREE.Matrix4[] = [];
  const riserMats: THREE.Matrix4[] = [];
  for (let i = 0; i < STEPS_PER_FLOOR; i++) {
    const t = i / STEPS_PER_FLOOR;
    const angle = t * Math.PI * 2;
    const baseY = t * FH;
    const tx = Math.cos(angle) * STAIR_R;
    const tz = Math.sin(angle) * STAIR_R;
    const mat = toMat(tx, baseY + TREAD_TOP_OFF, tz, -angle);
    treadMats.push(mat);
    riserMats.push(mat);
  }

  // Inner & outer brass stanchions (18 pairs per floor -> every 2nd step)
  const balusterMats: THREE.Matrix4[] = [];
  for (let i = 0; i < 18; i++) {
    const t = i / 18;
    const angle = t * Math.PI * 2;
    const baseY = t * FH;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    balusterMats.push(
      toMat(cosA * (STAIR_R - railHalfW), baseY + TREAD_TOP_OFF, sinA * (STAIR_R - railHalfW), -angle)
    );
    balusterMats.push(
      toMat(cosA * (STAIR_R + railHalfW), baseY + TREAD_TOP_OFF, sinA * (STAIR_R + railHalfW), -angle)
    );
  }

  // 26 vertical oak dividers + paired brass corbels + outer brass straps (scaled to r=6.55m)
  const divCount = 26;
  const divR = RIBBON_R + 0.01;
  const brkR = RIBBON_R - 0.22;
  const dividerHalfThick = 0.036;
  const bracketShelfUndersides = [0.69, 1.27];
  const dividerMats: THREE.Matrix4[] = [];
  const bracketMats: THREE.Matrix4[] = [];
  const outerStrapMats: THREE.Matrix4[] = [];

  for (let i = 0; i < divCount; i++) {
    const t = (i + 0.5) / divCount;
    const angle = t * Math.PI * 2;
    const baseY = t * FH;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const tanX = -sinA;
    const tanZ = cosA;
    dividerMats.push(toMat(cosA * divR, baseY + 0.68, sinA * divR, -angle));
    for (const yUnder of bracketShelfUndersides) {
      bracketMats.push(
        toMat(
          cosA * brkR + tanX * dividerHalfThick,
          baseY + yUnder,
          sinA * brkR + tanZ * dividerHalfThick,
          -angle
        )
      );
      bracketMats.push(
        toMat(
          cosA * brkR - tanX * dividerHalfThick,
          baseY + yUnder,
          sinA * brkR - tanZ * dividerHalfThick,
          -angle + Math.PI
        )
      );
    }
    const strapR = RIBBON_R + 0.34;
    outerStrapMats.push(toMat(cosA * strapR, baseY + 0.68, sinA * strapR, -angle));
  }

  // 4 Low-Saturation Archival Bookbinding Palettes (zero neon blue/red/green!)
  const linenPalette = [
    new THREE.Color('#A49A89'),
    new THREE.Color('#727B82'),
    new THREE.Color('#6E776B'),
    new THREE.Color('#B4A995'),
    new THREE.Color('#5E6772'),
    new THREE.Color('#8A8478'),
  ];
  const vellumPalette = [
    new THREE.Color('#C4B89E'),
    new THREE.Color('#B5A68C'),
    new THREE.Color('#A6987F'),
    new THREE.Color('#BCB29D'),
    new THREE.Color('#AE9F87'),
  ];
  const calfskinPalette = [
    new THREE.Color('#623B34'),
    new THREE.Color('#5E4434'),
    new THREE.Color('#6E503B'),
    new THREE.Color('#404E45'),
    new THREE.Color('#3E4854'),
    new THREE.Color('#52372C'),
  ];
  const fabricPalette = [
    new THREE.Color('#8A6558'),
    new THREE.Color('#6E595E'),
    new THREE.Color('#606C76'),
    new THREE.Color('#988364'),
    new THREE.Color('#647066'),
  ];

  const shelfTops = [0.152, 0.752];
  const baseBookHeight = 0.38;
  const baseBookThick = 0.074;
  const totalArcLen = Math.PI * 2 * (RIBBON_R - 0.10);
  const avgBayArc = totalArcLen / divCount; // ~1.56m per bay

  const booksLinenMats: THREE.Matrix4[] = [];
  const booksLinenColors: THREE.Color[] = [];
  const booksVellumMats: THREE.Matrix4[] = [];
  const booksVellumColors: THREE.Color[] = [];
  const booksCalfskinMats: THREE.Matrix4[] = [];
  const booksCalfskinColors: THREE.Color[] = [];
  const booksFabricMats: THREE.Matrix4[] = [];
  const booksFabricColors: THREE.Color[] = [];
  const bookGiltBandMats: THREE.Matrix4[] = [];
  const bookSubtleBandMats: THREE.Matrix4[] = [];
  const bookendMats: THREE.Matrix4[] = [];

  for (let row = 0; row < 2; row++) {
    const shelfTop = shelfTops[row];
    for (let bay = 0; bay < divCount; bay++) {
      const bayT0 = bay / divCount;
      const bayT1 = (bay + 1) / divCount;
      const isReadingBreak = hashSpine(bay, row, 0, 11) > 0.62;
      const runCount = isReadingBreak
        ? 5 + Math.floor(hashSpine(bay, row, 0, 13) * 4)
        : 8 + Math.floor(hashSpine(bay, row, 0, 17) * 6);
      const startFromRight = hashSpine(bay, row, 0, 19) > 0.66;
      let cursorOffset = 0.14 + hashSpine(bay, row, 0, 23) * 0.08;
      let clusterMat = -1;
      let clusterRemain = 0;

      for (let k = 0; k < runCount; k++) {
        const hT = hashSpine(bay, row, k, 31);
        const hH = hashSpine(bay, row, k, 37);
        const hD = hashSpine(bay, row, k, 41);
        const hPush = hashSpine(bay, row, k, 43);
        const hYaw = hashSpine(bay, row, k, 47);
        const hMat = hashSpine(bay, row, k, 53);
        const hCol = hashSpine(bay, row, k, 59);

        const tScale = 0.50 + hT * 0.68;
        const actualThick = baseBookThick * tScale;
        // Organic ±1–3cm vertical step stagger between neighboring volumes
        const hScale = 0.66 + hH * 0.39;
        const dScale = 0.82 + hD * 0.24;
        const prelimCenter = cursorOffset + actualThick * 0.5;
        if (prelimCenter > avgBayArc - 0.18) break;

        const isLastLean =
          k === runCount - 1 &&
          hashSpine(bay, row, k, 61) > 0.45 &&
          prelimCenter < avgBayArc - 0.28;
        const isFirstLean = k === 0 && hashSpine(bay, row, k, 67) > 0.72;
        const leanMag = 0.075 + hashSpine(bay, row, k, 71) * 0.065;
        const lean = isLastLean
          ? (startFromRight ? leanMag : -leanMag)
          : isFirstLean
            ? (startFromRight ? -leanMag * 0.70 : leanMag * 0.70)
            : (hashSpine(bay, row, k, 73) - 0.5) * 0.025;
        const centerArc = prelimCenter + (isLastLean ? 0.032 : isFirstLean ? -0.012 : 0);
        const fracInBay = startFromRight ? 1 - centerArc / avgBayArc : centerArc / avgBayArc;
        const t = bayT0 + (bayT1 - bayT0) * fracInBay;
        const angle = t * Math.PI * 2;
        const baseY = t * FH;
        const y = baseY + shelfTop + baseBookHeight * hScale * 0.5 - 0.004;
        // Natural ±2.4cm radial push/pull depth stagger strictly inside shelf ledge bounds
        const r = RIBBON_R - 0.10 + (hPush - 0.5) * 0.048;

        const mat = toMat(
          Math.cos(angle) * r,
          y,
          Math.sin(angle) * r,
          -angle + Math.PI * 0.5 + (hYaw - 0.5) * 0.055,
          lean,
          tScale,
          hScale,
          dScale
        );

        // Occasional natural 2-volume matched binding cluster to eliminate artificial alternation
        let matIdx: number;
        if (clusterRemain > 0) {
          matIdx = clusterMat;
          clusterRemain--;
        } else {
          matIdx = Math.floor(hMat * 4);
          if (hashSpine(bay, row, k, 79) > 0.78) {
            clusterMat = matIdx;
            clusterRemain = 1;
          }
        }

        if (matIdx === 0) {
          booksLinenMats.push(mat);
          booksLinenColors.push(linenPalette[Math.floor(hCol * linenPalette.length)]);
          if (hashSpine(bay, row, k, 83) > 0.42) bookSubtleBandMats.push(mat);
        } else if (matIdx === 1) {
          booksVellumMats.push(mat);
          booksVellumColors.push(vellumPalette[Math.floor(hCol * vellumPalette.length)]);
          if (hashSpine(bay, row, k, 89) > 0.58) bookSubtleBandMats.push(mat);
        } else if (matIdx === 2) {
          booksCalfskinMats.push(mat);
          booksCalfskinColors.push(calfskinPalette[Math.floor(hCol * calfskinPalette.length)]);
          bookGiltBandMats.push(mat);
        } else {
          booksFabricMats.push(mat);
          booksFabricColors.push(fabricPalette[Math.floor(hCol * fabricPalette.length)]);
          if (hashSpine(bay, row, k, 97) > 0.55) bookSubtleBandMats.push(mat);
        }

        cursorOffset += actualThick + 0.005 + hashSpine(bay, row, k, 101) * 0.005;
      }

      const endCursor = cursorOffset + 0.02;
      if (endCursor < avgBayArc - 0.16) {
        const beFrac = startFromRight ? 1 - endCursor / avgBayArc : endCursor / avgBayArc;
        const beT = bayT0 + (bayT1 - bayT0) * beFrac;
        const beAngle = beT * Math.PI * 2;
        const beBaseY = beT * FH;
        const beR = RIBBON_R - 0.10;
        bookendMats.push(
          toMat(
            Math.cos(beAngle) * beR,
            beBaseY + shelfTop - 0.002,
            Math.sin(beAngle) * beR,
            -beAngle + Math.PI * 0.5 + (startFromRight ? Math.PI : 0)
          )
        );
      }
    }
  }

  return {
    backWallGeo,
    oakTrimGeo,
    oakTopBeamGeo,
    stoneKickGeo,
    coveGeo,
    stairTravGeo,
    handrailGeo,
    landingPadGeo,
    landingCorbelGeo,
    treadGeo,
    riserGeo,
    nosingGeo,
    balusterGeo,
    dividerGeo,
    bracketGeo,
    outerStrapGeo,
    bookendGeo,
    bookGeo,
    bookPageGeo,
    bookGiltBandGeo,
    bookSubtleBandGeo,
    interactiveBookGeo,
    interactivePageGeo,
    interactiveGiltBandGeo,
    treadMats,
    riserMats,
    balusterMats,
    dividerMats,
    bracketMats,
    outerStrapMats,
    bookendMats,
    booksLinenMats,
    booksLinenColors,
    booksVellumMats,
    booksVellumColors,
    booksCalfskinMats,
    booksCalfskinColors,
    booksFabricMats,
    booksFabricColors,
    bookGiltBandMats,
    bookSubtleBandMats,
  };
}

interface FloorSlotProps {
  assets: FloorModuleAssets;
  pbr: ReturnType<typeof getProceduralPBRSuite>;
  bookTex: ArchivalBookTextures;
  coveMat: THREE.MeshStandardMaterial;
  backWallMat: THREE.MeshStandardMaterial;
  oakTrimMat: THREE.MeshStandardMaterial;
  oakTopBeamMat: THREE.MeshStandardMaterial;
  dividerMat: THREE.MeshStandardMaterial;
  stairTravMat: THREE.MeshStandardMaterial;
  treadMat: THREE.MeshStandardMaterial;
  riserMat: THREE.MeshStandardMaterial;
  travNormalScale: THREE.Vector2;
  brassNormalScale: THREE.Vector2;
  linenNormalScale: THREE.Vector2;
  vellumNormalScale: THREE.Vector2;
  leatherNormalScale: THREE.Vector2;
  fabricNormalScale: THREE.Vector2;
  slotRef: (el: THREE.Group | null) => void;
}

const StaticFloorModule: React.FC<FloorSlotProps> = React.memo(
  ({
    assets,
    pbr,
    bookTex,
    coveMat,
    backWallMat,
    oakTrimMat,
    oakTopBeamMat,
    dividerMat,
    stairTravMat,
    treadMat,
    riserMat,
    travNormalScale,
    brassNormalScale,
    linenNormalScale,
    vellumNormalScale,
    leatherNormalScale,
    fabricNormalScale,
    slotRef,
  }) => {
    const treadsRef = useRef<THREE.InstancedMesh>(null);
    const risersRef = useRef<THREE.InstancedMesh>(null);
    const nosingsRef = useRef<THREE.InstancedMesh>(null);
    const balustersRef = useRef<THREE.InstancedMesh>(null);
    const dividersRef = useRef<THREE.InstancedMesh>(null);
    const bracketsRef = useRef<THREE.InstancedMesh>(null);
    const outerStrapsRef = useRef<THREE.InstancedMesh>(null);
    const bookendsRef = useRef<THREE.InstancedMesh>(null);
    const booksLinenRef = useRef<THREE.InstancedMesh>(null);
    const booksVellumRef = useRef<THREE.InstancedMesh>(null);
    const booksCalfskinRef = useRef<THREE.InstancedMesh>(null);
    const booksFabricRef = useRef<THREE.InstancedMesh>(null);
    const bookPagesLinenRef = useRef<THREE.InstancedMesh>(null);
    const bookPagesVellumRef = useRef<THREE.InstancedMesh>(null);
    const bookPagesCalfskinRef = useRef<THREE.InstancedMesh>(null);
    const bookPagesFabricRef = useRef<THREE.InstancedMesh>(null);
    const bookGiltBandsRef = useRef<THREE.InstancedMesh>(null);
    const bookSubtleBandsRef = useRef<THREE.InstancedMesh>(null);

    useEffect(() => {
      const populate = (mesh: THREE.InstancedMesh | null, mats: THREE.Matrix4[], colors?: THREE.Color[]) => {
        if (!mesh) return;
        for (let i = 0; i < mats.length; i++) {
          mesh.setMatrixAt(i, mats[i]);
          if (colors) mesh.setColorAt(i, colors[i]);
        }
        mesh.count = mats.length;
        mesh.instanceMatrix.needsUpdate = true;
        if (colors && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        mesh.computeBoundingSphere();
      };
      populate(treadsRef.current, assets.treadMats);
      populate(risersRef.current, assets.riserMats);
      populate(nosingsRef.current, assets.treadMats);
      populate(balustersRef.current, assets.balusterMats);
      populate(dividersRef.current, assets.dividerMats);
      populate(bracketsRef.current, assets.bracketMats);
      populate(outerStrapsRef.current, assets.outerStrapMats);
      populate(bookendsRef.current, assets.bookendMats);
      populate(booksLinenRef.current, assets.booksLinenMats, assets.booksLinenColors);
      populate(booksVellumRef.current, assets.booksVellumMats, assets.booksVellumColors);
      populate(booksCalfskinRef.current, assets.booksCalfskinMats, assets.booksCalfskinColors);
      populate(booksFabricRef.current, assets.booksFabricMats, assets.booksFabricColors);
      populate(bookPagesLinenRef.current, assets.booksLinenMats);
      populate(bookPagesVellumRef.current, assets.booksVellumMats);
      populate(bookPagesCalfskinRef.current, assets.booksCalfskinMats);
      populate(bookPagesFabricRef.current, assets.booksFabricMats);
      populate(bookGiltBandsRef.current, assets.bookGiltBandMats);
      populate(bookSubtleBandsRef.current, assets.bookSubtleBandMats);
    }, [assets]);

    return (
      <group ref={slotRef}>
        {/* Curved Oak 2-Tier Low Reading Credenza with deep interior cavity AO + baked GI probes */}
        <mesh geometry={assets.backWallGeo} material={backWallMat} castShadow receiveShadow />
        <mesh geometry={assets.oakTrimGeo} material={oakTrimMat} castShadow receiveShadow />
        {/* Top oak rail beam: oiled satin sheen for crisp grazing sunlight catch along handrail */}
        <mesh geometry={assets.oakTopBeamGeo} material={oakTopBeamMat} castShadow receiveShadow />
        <mesh geometry={assets.stoneKickGeo} receiveShadow>
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal}
            normalScale={travNormalScale}
            roughnessMap={pbr.travertineRoughness}
            aoMap={pbr.travertineAO}
            aoMapIntensity={0.62}
            vertexColors
            color="#D4CBB9"
            roughness={0.96}
            metalness={0.0}
          />
        </mesh>

        {/* Biome-reactive warm cove light strip (non-blooming, smoothly tinted by floor atmosphere) */}
        <mesh geometry={assets.coveGeo} material={coveMat} />

        {/* Helical Travertine Stair Spine & Stringers */}
        <mesh geometry={assets.stairTravGeo} material={stairTravMat} castShadow receiveShadow />

        {/* Brushed-Brass Inner & Outer Handrails */}
        <mesh geometry={assets.handrailGeo} castShadow receiveShadow>
          <meshStandardMaterial
            color="#C9A86A"
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={0.78}
            metalness={0.86}
            envMapIntensity={1.12}
          />
        </mesh>

        {/* Floor-start Stone/Oak Landing Pad bridging Stairs -> Bookcase */}
        <mesh geometry={assets.landingPadGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal}
            normalScale={travNormalScale}
            roughnessMap={pbr.travertineRoughness}
            aoMap={pbr.travertineAO}
            aoMapIntensity={0.48}
            color="#EAE3D5"
            roughness={0.94}
            metalness={0.0}
          />
        </mesh>
        <mesh geometry={assets.landingCorbelGeo} receiveShadow>
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal}
            normalScale={travNormalScale}
            roughnessMap={pbr.travertineRoughness}
            aoMap={pbr.travertineAO}
            aoMapIntensity={0.62}
            color="#DFD7C8"
            roughness={0.95}
            metalness={0.0}
          />
        </mesh>
        <mesh position={[5.875, 0.142, 0.77]} receiveShadow>
          <boxGeometry args={[0.86, 0.018, 0.036]} />
          <meshStandardMaterial color="#B89652" roughness={0.38} metalness={0.82} />
        </mesh>
        <mesh position={[5.875, 0.142, -0.77]} receiveShadow>
          <boxGeometry args={[0.86, 0.018, 0.036]} />
          <meshStandardMaterial color="#B89652" roughness={0.38} metalness={0.82} />
        </mesh>

        {/* Instanced Architectural Components (frustumCulled=false prevents origin-sphere pop-out) */}
        <instancedMesh ref={treadsRef} args={[assets.treadGeo, treadMat, assets.treadMats.length]} frustumCulled={false} castShadow receiveShadow />
        <instancedMesh ref={risersRef} args={[assets.riserGeo, riserMat, assets.riserMats.length]} frustumCulled={false} receiveShadow />
        <instancedMesh ref={nosingsRef} args={[assets.nosingGeo, undefined, assets.treadMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            color="#DFBA6E"
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={0.44}
            metalness={0.90}
            envMapIntensity={1.22}
          />
        </instancedMesh>
        <instancedMesh ref={balustersRef} args={[assets.balusterGeo, undefined, assets.balusterMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            color="#CFAF6F"
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={0.62}
            metalness={0.88}
            envMapIntensity={1.18}
          />
        </instancedMesh>
        <instancedMesh ref={dividersRef} args={[assets.dividerGeo, dividerMat, assets.dividerMats.length]} frustumCulled={false} castShadow receiveShadow />
        <instancedMesh ref={bracketsRef} args={[assets.bracketGeo, undefined, assets.bracketMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            color="#B69658"
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={0.82}
            metalness={0.84}
            envMapIntensity={1.08}
          />
        </instancedMesh>
        <instancedMesh ref={outerStrapsRef} args={[assets.outerStrapGeo, undefined, assets.outerStrapMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            color="#B69658"
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={0.82}
            metalness={0.84}
            envMapIntensity={1.08}
          />
        </instancedMesh>
        <instancedMesh ref={bookendsRef} args={[assets.bookendGeo, undefined, assets.bookendMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            color="#AE8E50"
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={0.82}
            metalness={0.84}
            envMapIntensity={1.05}
          />
        </instancedMesh>
        {/* 4 Archival Bookbinding Material Buckets (linen, vellum, calfskin leather, faded buckram) */}
        <instancedMesh ref={booksLinenRef} args={[assets.bookGeo, undefined, assets.booksLinenMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            map={bookTex.linen.map}
            normalMap={bookTex.linen.normalMap}
            normalScale={linenNormalScale}
            vertexColors
            roughness={0.90}
            metalness={0.0}
            envMapIntensity={0.42}
          />
        </instancedMesh>
        <instancedMesh ref={booksVellumRef} args={[assets.bookGeo, undefined, assets.booksVellumMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            map={bookTex.vellum.map}
            normalMap={bookTex.vellum.normalMap}
            normalScale={vellumNormalScale}
            vertexColors
            roughness={0.88}
            metalness={0.0}
            envMapIntensity={0.46}
          />
        </instancedMesh>
        <instancedMesh ref={booksCalfskinRef} args={[assets.bookGeo, undefined, assets.booksCalfskinMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            map={bookTex.calfskin.map}
            normalMap={bookTex.calfskin.normalMap}
            normalScale={leatherNormalScale}
            vertexColors
            roughness={0.72}
            metalness={0.04}
            envMapIntensity={0.56}
          />
        </instancedMesh>
        <instancedMesh ref={booksFabricRef} args={[assets.bookGeo, undefined, assets.booksFabricMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            map={bookTex.fabric.map}
            normalMap={bookTex.fabric.normalMap}
            normalScale={fabricNormalScale}
            vertexColors
            roughness={0.94}
            metalness={0.0}
            envMapIntensity={0.34}
          />
        </instancedMesh>
        {/* Recessed aged cream-ivory page blocks */}
        <instancedMesh ref={bookPagesLinenRef} args={[assets.bookPageGeo, undefined, assets.booksLinenMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial color="#E7DFCA" roughness={0.94} metalness={0.0} />
        </instancedMesh>
        <instancedMesh ref={bookPagesVellumRef} args={[assets.bookPageGeo, undefined, assets.booksVellumMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial color="#E5DCBF" roughness={0.94} metalness={0.0} />
        </instancedMesh>
        <instancedMesh ref={bookPagesCalfskinRef} args={[assets.bookPageGeo, undefined, assets.booksCalfskinMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial color="#E3D8BE" roughness={0.94} metalness={0.0} />
        </instancedMesh>
        <instancedMesh ref={bookPagesFabricRef} args={[assets.bookPageGeo, undefined, assets.booksFabricMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial color="#E6DEC8" roughness={0.94} metalness={0.0} />
        </instancedMesh>
        {/* Curved wrap-around gilt cord ribs & embossed waist-band cartouches (calfskin) */}
        <instancedMesh ref={bookGiltBandsRef} args={[assets.bookGiltBandGeo, undefined, assets.bookGiltBandMats.length]} frustumCulled={false}>
          <meshStandardMaterial
            color="#BA9958"
            roughnessMap={pbr.brassRoughness}
            roughness={0.46}
            metalness={0.76}
            envMapIntensity={0.85}
          />
        </instancedMesh>
        {/* Subtle blind-tooled antique-brass fillets (select linen/vellum/fabric) */}
        <instancedMesh ref={bookSubtleBandsRef} args={[assets.bookSubtleBandGeo, undefined, assets.bookSubtleBandMats.length]} frustumCulled={false}>
          <meshStandardMaterial
            color="#9C8456"
            roughness={0.62}
            metalness={0.48}
            envMapIntensity={0.62}
          />
        </instancedMesh>
      </group>
    );
  }
);
StaticFloorModule.displayName = 'StaticFloorModule';

interface InteractiveBookProps {
  book: LiteraryBook;
  bookGeo: THREE.BufferGeometry;
  pageGeo: THREE.BufferGeometry;
  giltBandGeo: THREE.BufferGeometry;
  leatherPair: BookTexturePair;
  onHoverMove: (book: LiteraryBook, x: number, y: number) => void;
  onHoverOut: () => void;
}

const BOOK_SLOT_FRACS = [0.16, 0.36, 0.58, 0.78];

const InteractiveLiteraryBook: React.FC<InteractiveBookProps> = ({
  book,
  bookGeo,
  pageGeo,
  giltBandGeo,
  leatherPair,
  onHoverMove,
  onHoverOut,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const plateMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const hoveredRef = useRef(false);
  const pullRef = useRef(0);
  const mutedColor = useMemo(
    () => new THREE.Color(book.spineColor).lerp(new THREE.Color('#6E6458'), 0.34),
    [book.spineColor]
  );
  const leatherNormalScale = useMemo(() => new THREE.Vector2(0.45, 0.45), []);

  const placement = useMemo(() => {
    const frac = BOOK_SLOT_FRACS[book.slotIndex % BOOK_SLOT_FRACS.length];
    const angle = getHelixAngleRad(frac);
    const y = book.floorIndex * FH + frac * FH + 0.752 + 0.23;
    const baseR = RIBBON_R - 0.26; // Pulled slightly proud on top shelf so visitors notice & click easily
    return {
      angle,
      cosA: Math.cos(angle),
      sinA: Math.sin(angle),
      baseR,
      y,
      rotY: -angle + Math.PI * 0.5,
    };
  }, [book.floorIndex, book.slotIndex]);

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const dt = Math.min(delta, 0.05);
    const target = hoveredRef.current ? 0.22 : 0.0;
    pullRef.current = THREE.MathUtils.lerp(pullRef.current, target, Math.min(dt * 10, 1));
    const r = placement.baseR - pullRef.current;
    g.position.set(placement.cosA * r, placement.y, placement.sinA * r);
    if (plateMatRef.current) {
      const targetEmissive = hoveredRef.current ? 0.58 : 0.08;
      plateMatRef.current.emissiveIntensity = THREE.MathUtils.lerp(
        plateMatRef.current.emissiveIntensity,
        targetEmissive,
        Math.min(dt * 10, 1)
      );
    }
  });

  const handleOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    hoveredRef.current = true;
    document.body.style.cursor = 'pointer';
    onHoverMove(book, e.clientX, e.clientY);
  };

  const handleMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHoverMove(book, e.clientX, e.clientY);
  };

  const handleOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    hoveredRef.current = false;
    document.body.style.cursor = '';
    onHoverOut();
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    acoustics.playBookSlide();
    useWorldStore.getState().openBook(book.id);
  };

  return (
    <group
      ref={groupRef}
      position={[placement.cosA * placement.baseR, placement.y, placement.sinA * placement.baseR]}
      rotation={[0, placement.rotY, 0]}
      onPointerOver={handleOver}
      onPointerMove={handleMove}
      onPointerOut={handleOut}
      onClick={handleClick}
    >
      <mesh geometry={bookGeo} castShadow receiveShadow>
        <meshStandardMaterial
          map={leatherPair.map}
          normalMap={leatherPair.normalMap}
          normalScale={leatherNormalScale}
          color={mutedColor}
          roughness={0.78}
          metalness={0.04}
          envMapIntensity={0.52}
        />
      </mesh>
      {/* Generous invisible hitbox (must remain visible for raycaster!) so Vision Pro eye+pinch hits cleanly */}
      <mesh>
        <boxGeometry args={[0.16, 0.56, 0.44]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      <mesh geometry={pageGeo} receiveShadow>
        <meshStandardMaterial color="#E6DEC8" roughness={0.94} metalness={0.0} />
      </mesh>
      {/* Curved wrap-around antique gilt waist-band & raised cord ribs */}
      <mesh geometry={giltBandGeo}>
        <meshStandardMaterial
          ref={plateMatRef}
          color="#C2A05B"
          emissive="#D9B46B"
          emissiveIntensity={0.06}
          roughness={0.44}
          metalness={0.78}
          envMapIntensity={0.85}
        />
      </mesh>
      {/* Subtle silk bookmark ribbon peeking over top edge */}
      <mesh position={[0.012, 0.228, -0.095]} rotation={[0.42, 0.08, -0.08]}>
        <boxGeometry args={[0.014, 0.056, 0.004]} />
        <meshStandardMaterial color="#7E352B" roughness={0.90} metalness={0.02} />
      </mesh>
    </group>
  );
};

/**
 * Drifting curved parchment manuscript pages rising softly through the atrium shaft.
 * Culled near camera and completely hidden inside the 20F Sanctuary rotunda.
 */
const DriftingParchmentPages: React.FC = () => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = 18;
  const pbr = useMemo(() => getProceduralPBRSuite(), []);

  const pageGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.19, 0.26, 6, 4);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const arch =
        Math.sin((x / 0.095) * Math.PI) * 0.046 + Math.cos((y / 0.13) * Math.PI * 0.5) * 0.016;
      pos.setZ(i, arch);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const seeds = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        r: 2.3 + ((i * 73) % 100) * 0.015, // Inside open atrium shaft (r = 2.3..3.8m)
        theta: (i * 2.39996) % (Math.PI * 2),
        localY: -2.0 + ((i * 1.47) % 13.0),
        speed: 0.16 + (i % 5) * 0.035,
        tumble: 0.45 + (i % 4) * 0.14,
        phase: i * 0.72,
      })),
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    // Completely exclude inside 20F Sanctuary rotunda
    const active = pilgrimTelemetry.progressFloors < 18.82;
    mesh.visible = active;
    if (!active) return;

    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const camPos = state.camera.position;
    const anchorY = pilgrimTelemetry.altitudeY;

    for (let i = 0; i < count; i++) {
      const s = seeds[i];
      s.localY += s.speed * dt;
      if (s.localY > 11.0) s.localY = -2.0;

      const orbitAngle = s.theta + Math.sin(t * 0.2 + s.phase) * 0.1;
      const px = Math.cos(orbitAngle) * s.r;
      const py = anchorY + s.localY;
      const pz = Math.sin(orbitAngle) * s.r;

      const dx = px - camPos.x;
      const dy = py - camPos.y;
      const dz = pz - camPos.z;
      if (dx * dx + dy * dy + dz * dz < 2.4 * 2.4 || py > SPIRAL_CONFIG.sanctuaryY - 0.8) {
        dummy.position.set(px, py, pz);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      // Smooth top/bottom vertical fade envelope so pages never pop when wrapping
      const bottomEnv = THREE.MathUtils.smoothstep(s.localY, -2.0, -0.4);
      const topEnv = 1.0 - THREE.MathUtils.smoothstep(s.localY, 9.4, 11.0);
      const envScale = bottomEnv * topEnv;

      dummy.position.set(px, py, pz);
      dummy.rotation.set(
        Math.sin(t * s.tumble + s.phase) * 0.7,
        orbitAngle + Math.PI * 0.5,
        Math.cos(t * s.tumble * 0.82 + s.phase) * 0.5
      );
      dummy.scale.setScalar((0.75 + (i % 4) * 0.08) * envScale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[pageGeo, undefined, count]}>
      <meshStandardMaterial
        map={pbr.printedPageAlbedo}
        color="#F7F2E6"
        roughness={0.92}
        metalness={0.0}
        side={THREE.DoubleSide}
      />
    </instancedMesh>
  );
};

export const ModularSpiralSpine: React.FC = () => {
  const worldPack = useWorldStore((s) => s.worldPack);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const bookTex = useMemo(() => createArchivalBookTextures(), []);
  const assets = useMemo(() => buildFloorModuleAssets(), []);

  const oakNormalScale = useMemo(() => new THREE.Vector2(0.50, 0.50), []);
  const oakTopNormalScale = useMemo(() => new THREE.Vector2(0.62, 0.62), []);
  const travNormalScale = useMemo(() => new THREE.Vector2(0.42, 0.42), []);

  useEffect(() => {
    void loadGIProbes();
  }, []);
  const brassNormalScale = useMemo(() => new THREE.Vector2(0.35, 0.35), []);
  const linenNormalScale = useMemo(() => new THREE.Vector2(0.48, 0.48), []);
  const vellumNormalScale = useMemo(() => new THREE.Vector2(0.32, 0.32), []);
  const leatherNormalScale = useMemo(() => new THREE.Vector2(0.56, 0.56), []);
  const fabricNormalScale = useMemo(() => new THREE.Vector2(0.52, 0.52), []);
  const coveMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#F4DFBA',
        emissive: '#D6984E',
        emissiveIntensity: 0.16,
        roughness: 0.82,
      }),
    []
  );
  // Shared GI-injected materials across all 4 O(1) helical floor slots (low shader/state overhead!)
  const spineMaterials = useMemo(() => {
    const backWallMat = new THREE.MeshStandardMaterial({
      map: pbr.oakAlbedo,
      normalMap: pbr.oakNormal,
      normalScale: oakNormalScale,
      roughnessMap: pbr.oakRoughness,
      aoMap: pbr.oakAO,
      aoMapIntensity: 0.72,
      vertexColors: true,
      color: '#917B65',
      roughness: 0.92,
      metalness: 0.01,
      envMapIntensity: 0.30,
    });
    injectCorridorGIShader(backWallMat, { aoStrength: 0.34, giStrength: 0.16, cacheKey: 'backwall-v1' });

    const oakTrimMat = new THREE.MeshStandardMaterial({
      map: pbr.oakAlbedo,
      normalMap: pbr.oakNormal,
      normalScale: oakNormalScale,
      roughnessMap: pbr.oakRoughness,
      aoMap: pbr.oakAO,
      aoMapIntensity: 0.58,
      vertexColors: true,
      color: '#C6B298',
      roughness: 0.72,
      metalness: 0.02,
      envMapIntensity: 0.58,
    });
    injectCorridorGIShader(oakTrimMat, { aoStrength: 0.28, giStrength: 0.18, cacheKey: 'oaktrim-v1' });

    const oakTopBeamMat = new THREE.MeshStandardMaterial({
      map: pbr.oakAlbedo,
      normalMap: pbr.oakNormal,
      normalScale: oakTopNormalScale,
      roughnessMap: pbr.oakRoughness,
      aoMap: pbr.oakAO,
      aoMapIntensity: 0.42,
      vertexColors: true,
      color: '#C9B295',
      roughness: 0.54,
      metalness: 0.02,
      envMapIntensity: 0.80,
    });
    injectCorridorGIShader(oakTopBeamMat, { aoStrength: 0.16, giStrength: 0.14, cacheKey: 'oaktop-v1' });

    const dividerMat = new THREE.MeshStandardMaterial({
      map: pbr.oakAlbedo,
      normalMap: pbr.oakNormal,
      normalScale: oakNormalScale,
      roughnessMap: pbr.oakRoughness,
      aoMap: pbr.oakAO,
      aoMapIntensity: 0.56,
      vertexColors: true,
      color: '#BAA488',
      roughness: 0.75,
      metalness: 0.02,
      envMapIntensity: 0.52,
    });
    injectCorridorGIShader(dividerMat, { aoStrength: 0.28, giStrength: 0.16, cacheKey: 'divider-v1' });

    const stairTravMat = new THREE.MeshStandardMaterial({
      map: pbr.travertineAlbedo,
      normalMap: pbr.travertineNormal,
      normalScale: travNormalScale,
      roughnessMap: pbr.travertineRoughness,
      aoMap: pbr.travertineAO,
      aoMapIntensity: 0.58,
      vertexColors: true,
      color: '#E6DEC9',
      roughness: 0.95,
      metalness: 0.0,
    });
    injectCorridorGIShader(stairTravMat, { aoStrength: 0.24, giStrength: 0.18, cacheKey: 'stairtrav-v1' });

    const treadMat = new THREE.MeshStandardMaterial({
      map: pbr.travertineAlbedo,
      normalMap: pbr.travertineNormal,
      normalScale: travNormalScale,
      roughnessMap: pbr.travertineRoughness,
      aoMap: pbr.travertineAO,
      aoMapIntensity: 0.48,
      vertexColors: true,
      color: '#F2ECE0',
      roughness: 0.90,
      metalness: 0.0,
    });
    injectCorridorGIShader(treadMat, { aoStrength: 0.16, giStrength: 0.22, cacheKey: 'tread-v1' });

    const riserMat = new THREE.MeshStandardMaterial({
      map: pbr.travertineAlbedo,
      normalMap: pbr.travertineNormal,
      normalScale: travNormalScale,
      roughnessMap: pbr.travertineRoughness,
      aoMap: pbr.travertineAO,
      aoMapIntensity: 0.68,
      vertexColors: true,
      color: '#C6BBA8',
      roughness: 0.97,
      metalness: 0.0,
    });
    injectCorridorGIShader(riserMat, { aoStrength: 0.30, giStrength: 0.14, cacheKey: 'riser-v1' });

    return {
      backWallMat,
      oakTrimMat,
      oakTopBeamMat,
      dividerMat,
      stairTravMat,
      treadMat,
      riserMat,
    };
  }, [pbr, oakNormalScale, oakTopNormalScale, travNormalScale]);

  const coveColorTmp = useMemo(() => new THREE.Color('#FFAD4D'), []);
  const coveNeutralWarm = useMemo(() => new THREE.Color('#F2DEC0'), []);

  useEffect(() => {
    return () => {
      Object.values(spineMaterials).forEach((m) => m.dispose());
      coveMat.dispose();
      bookTex.dispose();
      const geos: THREE.BufferGeometry[] = [
        assets.backWallGeo,
        assets.oakTrimGeo,
        assets.oakTopBeamGeo,
        assets.stoneKickGeo,
        assets.coveGeo,
        assets.stairTravGeo,
        assets.handrailGeo,
        assets.landingPadGeo,
        assets.landingCorbelGeo,
        assets.treadGeo,
        assets.riserGeo,
        assets.nosingGeo,
        assets.balusterGeo,
        assets.dividerGeo,
        assets.bracketGeo,
        assets.outerStrapGeo,
        assets.bookendGeo,
        assets.bookGeo,
        assets.bookPageGeo,
        assets.bookGiltBandGeo,
        assets.bookSubtleBandGeo,
        assets.interactiveBookGeo,
        assets.interactivePageGeo,
        assets.interactiveGiltBandGeo,
      ];
      for (const g of geos) g.dispose();
    };
  }, [assets, bookTex, coveMat, spineMaterials]);

  const slotRefs = useRef<Array<THREE.Group | null>>([null, null, null, null]);
  const lastRangeRef = useRef<string>('');
  const baseCapRef = useRef<THREE.Group>(null);
  const topCapRef = useRef<THREE.Group>(null);
  const lastHoverRef = useRef<{ id: string; x: number; y: number } | null>(null);

  // Discrete floor index strictly for mounting interactive pull-out books (never updated per frame!)
  const [discreteFloor, setDiscreteFloor] = useState(() =>
    Math.min(SPIRAL_CONFIG.totalFloors - 1, Math.max(0, pilgrimTelemetry.currentFloorIndex))
  );

  useEffect(() => {
    let lastIdx = discreteFloor;
    const unsub = pilgrimTelemetry.subscribe((_progressFloors, _altitudeY, floorIdx) => {
      const nextIdx = Math.min(SPIRAL_CONFIG.totalFloors - 1, Math.max(0, floorIdx));
      if (nextIdx !== lastIdx) {
        lastIdx = nextIdx;
        setDiscreteFloor(nextIdx);
      }
    });
    return unsub;
  }, []);

  // Strictly isolate spiral staircase to the active floor (plus adjacent transition floor only near boundaries)
  // Inside the closed 20F Sanctuary Pantheon dome (>= 18.95), hide the helix so zero rail/oak protrudes into the sacred marble rotunda.
  useFrame((_, delta) => {
    const insideSanctuary = pilgrimTelemetry.progressFloors >= 18.95;
    const curFloor = Math.min(
      SPIRAL_CONFIG.totalFloors - 1,
      Math.max(0, pilgrimTelemetry.currentFloorIndex)
    );
    const activeFloor = worldPack.floors[curFloor];
    if (activeFloor) {
      const dt = Math.min(delta, 0.05);
      coveColorTmp.set(activeFloor.atmosphere.lanternColor).lerp(coveNeutralWarm, 0.25);
      coveMat.emissive.lerp(coveColorTmp, Math.min(dt * 4.0, 1));
      const targetInt = activeFloor.atmosphere.isLightBg ? 0.05 : 0.06;
      coveMat.emissiveIntensity = THREE.MathUtils.lerp(
        coveMat.emissiveIntensity,
        targetInt,
        Math.min(dt * 4.0, 1)
      );
    }

    if (insideSanctuary) {
      for (let i = 0; i < WINDOW_SIZE; i++) {
        const grp = slotRefs.current[i];
        if (grp) grp.visible = false;
      }
      if (baseCapRef.current) baseCapRef.current.visible = false;
      if (topCapRef.current) topCapRef.current.visible = true;
      lastRangeRef.current = '';
      return;
    }

    const local = pilgrimTelemetry.progressFloors - curFloor;
    const minHelix = local < 0.35 ? Math.max(0, curFloor - 1) : curFloor;
    const maxHelix =
      local > 0.65 ? Math.min(MAX_HELIX_FLOOR, curFloor + 1) : Math.min(MAX_HELIX_FLOOR, curFloor);
    const rangeKey = `${minHelix}:${maxHelix}`;

    if (lastRangeRef.current !== rangeKey) {
      lastRangeRef.current = rangeKey;
      for (let slotIdx = 0; slotIdx < WINDOW_SIZE; slotIdx++) {
        const grp = slotRefs.current[slotIdx];
        if (!grp) continue;
        let assignedFloor = -1;
        for (let f = minHelix; f <= maxHelix; f++) {
          if (f % WINDOW_SIZE === slotIdx) {
            assignedFloor = f;
            break;
          }
        }
        if (assignedFloor >= 0 && assignedFloor <= MAX_HELIX_FLOOR) {
          grp.visible = true;
          grp.position.y = assignedFloor * FH;
        } else {
          grp.visible = false;
        }
      }
    }

    if (baseCapRef.current) {
      baseCapRef.current.visible = minHelix === 0;
    }
    if (topCapRef.current) {
      topCapRef.current.visible = maxHelix >= MAX_HELIX_FLOOR && local > 0.65;
    }
  });

  // Collect interactive literary books strictly on the active floor
  const visibleBooks = useMemo(() => {
    const floor = worldPack.floors[discreteFloor];
    return floor && discreteFloor <= MAX_HELIX_FLOOR ? floor.books : [];
  }, [worldPack, discreteFloor]);

  const handleHoverMove = useMemo(() => {
    return (book: LiteraryBook, x: number, y: number) => {
      const prev = lastHoverRef.current;
      if (prev && prev.id === book.id && Math.hypot(x - prev.x, y - prev.y) < 8) {
        return;
      }
      lastHoverRef.current = { id: book.id, x, y };
      useWorldStore.getState().setHoveredBook({
        id: book.id,
        title: book.title,
        author: book.author,
        floorIndex: book.floorIndex,
        x,
        y,
      });
    };
  }, []);

  const handleHoverOut = useMemo(() => {
    return () => {
      lastHoverRef.current = null;
      useWorldStore.getState().setHoveredBook(null);
    };
  }, []);

  return (
    <>
      <group>
        {/* 4 Reusable O(1) Sliding-Window Helical Floor Slots */}
        {[0, 1, 2, 3].map((slotIdx) => (
          <StaticFloorModule
            key={`helix-slot-${slotIdx}`}
            assets={assets}
            pbr={pbr}
            bookTex={bookTex}
            coveMat={coveMat}
            backWallMat={spineMaterials.backWallMat}
            oakTrimMat={spineMaterials.oakTrimMat}
            oakTopBeamMat={spineMaterials.oakTopBeamMat}
            dividerMat={spineMaterials.dividerMat}
            stairTravMat={spineMaterials.stairTravMat}
            treadMat={spineMaterials.treadMat}
            riserMat={spineMaterials.riserMat}
            travNormalScale={travNormalScale}
            brassNormalScale={brassNormalScale}
            linenNormalScale={linenNormalScale}
            vellumNormalScale={vellumNormalScale}
            leatherNormalScale={leatherNormalScale}
            fabricNormalScale={fabricNormalScale}
            slotRef={(el) => {
              slotRefs.current[slotIdx] = el;
            }}
          />
        ))}

        {/* Grounded 1F Start Travertine Podium & End-Pilaster */}
        <group ref={baseCapRef}>
          <group position={[STAIR_R, 0, 0]}>
            <mesh position={[0, -0.02, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[1.22, 1.32, 0.30, 32]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                roughness={1.0}
              />
            </mesh>
            <mesh position={[0, -0.36, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[1.38, 1.50, 0.42, 32]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                roughness={1.0}
              />
            </mesh>
          </group>
          <group position={[STAIR_R - 0.72, TREAD_TOP_OFF + 0.50, 0]}>
            <mesh castShadow receiveShadow>
              <cylinderGeometry args={[0.048, 0.062, 1.0, 20]} />
              <meshStandardMaterial color="#C9A86A" roughness={0.34} metalness={0.86} />
            </mesh>
            <mesh position={[0, 0.52, 0]} castShadow>
              <sphereGeometry args={[0.064, 16, 12]} />
              <meshStandardMaterial color="#D4B474" roughness={0.28} metalness={0.88} />
            </mesh>
          </group>
          <group position={[STAIR_R + 0.72, TREAD_TOP_OFF + 0.50, 0]}>
            <mesh castShadow receiveShadow>
              <cylinderGeometry args={[0.048, 0.062, 1.0, 20]} />
              <meshStandardMaterial color="#C9A86A" roughness={0.34} metalness={0.86} />
            </mesh>
            <mesh position={[0, 0.52, 0]} castShadow>
              <sphereGeometry args={[0.064, 16, 12]} />
              <meshStandardMaterial color="#D4B474" roughness={0.28} metalness={0.88} />
            </mesh>
          </group>
          {/* Grounded 1F Credenza Travertine End-Pilaster */}
          <group position={[RIBBON_R + 0.02, 0, 0]}>
            <mesh position={[0.02, 0.72, 0]} castShadow receiveShadow>
              <boxGeometry args={[0.92, 1.48, 0.30]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                roughness={1.0}
              />
            </mesh>
            <mesh position={[0.02, -0.18, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.08, 0.42, 0.44]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                roughness={1.0}
              />
            </mesh>
          </group>
        </group>

        {/* Clean 19F -> 20F Sanctuary Threshold Termination (low flush medallion only — zero posts poking into 20F dome) */}
        <group ref={topCapRef} visible={false} position={[0, SPIRAL_CONFIG.sanctuaryY, 0]}>
          <group position={[STAIR_R, -0.02, 0]}>
            <mesh receiveShadow>
              <cylinderGeometry args={[1.08, 1.18, 0.24, 32]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                roughness={1.0}
              />
            </mesh>
            <mesh position={[0, 0.125, 0]} rotation={[-Math.PI * 0.5, 0, 0]} receiveShadow>
              <ringGeometry args={[0.88, 1.04, 32]} />
              <meshStandardMaterial color="#C6A96C" roughness={0.36} metalness={0.84} />
            </mesh>
          </group>
        </group>

        {/* Interactive Pull-Out Literary Books on Active / Nearby Floors */}
        {visibleBooks.map((book) => (
          <InteractiveLiteraryBook
            key={book.id}
            book={book}
            bookGeo={assets.interactiveBookGeo}
            pageGeo={assets.interactivePageGeo}
            giltBandGeo={assets.interactiveGiltBandGeo}
            leatherPair={bookTex.calfskin}
            onHoverMove={handleHoverMove}
            onHoverOut={handleHoverOut}
          />
        ))}
      </group>

      {/* Subtle Rising Manuscript Pages (excluded inside 20F Sanctuary) */}
      <DriftingParchmentPages />
    </>
  );
};
