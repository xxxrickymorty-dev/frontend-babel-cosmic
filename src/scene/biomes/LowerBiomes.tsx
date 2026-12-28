import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { cameraTelemetry } from '../../store/useLibraryStore';
import {
  createAuroraCurtainMaterial,
  createCumulusCloudMaterial,
  createEarthAtmosphereHaloMaterial,
  createOceanSurfaceMaterial,
  createUnderwaterCausticsMaterial,
  createVolumetricBeamMaterial,
} from '../CosmicShaders';
import { getProceduralPBRSuite } from '../pbrTextures';
import { VISUAL_TOKENS } from '../visualTokens';
import {
  ExtendedPBRSuite,
  FH,
  FormaOrbitalSatellite,
  InstancedFormaPavilions,
  PavilionTransform,
  SOFT_CURB_NORMAL_SCALE,
  STONE_NORMAL_SCALE,
  buildBoulderSkirtGeometry,
  buildChamferedObeliskShaftGeometry,
  buildCleanRingSlabGeometry,
  buildSlopedRetainingWallGeo,
  buildStairBulkheadGeo,
  getCurtainWallTextures,
  getSeabedHeight,
  isWithinActiveRange,
} from './shared';

/**
 * Builds a closed, sculpted helical travertine bookcase footing with an overhanging
 * plinth cornice molding that hugs the 1F curve cleanly and eases smoothly into seabed sand.
 */
function buildSculptedBookcaseFootingGeo(
  innerR: number,
  outerR: number,
  startDeg: number,
  endDeg: number,
  segs = 48
): THREE.BufferGeometry {
  const endTurns =
    (VISUAL_TOKENS.spiral.totalFloors - 1) * VISUAL_TOKENS.spiral.turnsPerFloor * 0.895;
  const endHeight = (VISUAL_TOKENS.spiral.totalFloors - 1) * FH * 0.895;
  const startRad = (startDeg * Math.PI) / 180;
  const endRad = (endDeg * Math.PI) / 180;
  const rampStartRad = (20 * Math.PI) / 180;
  const botY = -1.28;

  const smooth = (e0: number, e1: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };

  const rings: Array<{ cos: number; sin: number; topY: number; u: number }> = [];
  for (let s = 0; s <= segs; s++) {
    const a = startRad + (s / segs) * (endRad - startRad);
    const rise = a > 0 ? (a / (Math.PI * 2 * endTurns)) * endHeight : 0;
    const baseTop = Math.max(0.06, rise - 0.10);
    const buryFrac = smooth(rampStartRad, endRad, a);
    const topY = baseTop * (1 - buryFrac) + -0.36 * buryFrac;
    rings.push({ cos: Math.cos(a), sin: Math.sin(a), topY, u: (s / segs) * 4.5 });
  }

  // Clockwise 2D profile [r, y] with overhanging plinth molding cap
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
      positions.push(
        r.cos * r0, y0, r.sin * r0,
        r.cos * r1, y1, r.sin * r1
      );
      uvs.push(r.u, e / pCount, r.u, (e + 1) / pCount);
    }
    for (let s = 0; s < segs; s++) {
      const a = baseV + s * 2;
      indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }

  // Watertight end caps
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

/**
 * Builds a tapered classical fluted travertine column shaft (unit height 0..1)
 * with 16 concave architectural flutes and subtle classical entasis.
 */
function buildFlutedColumnShaftGeo(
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

/**
 * Builds an organic tapered & twisted 3D kelp cluster using PlaneGeometry(0.18, 1.0, 2, 10)
 * blades that taper to a sharp tip at v=1 and twist gracefully along Y.
 */
function buildTaperedKelpClusterGeo(): THREE.BufferGeometry {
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
    { yaw: 3.38, attachY: 0.40, len: 0.82, splay: 0.20, phase: 2.7 },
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
      const lx = pos.getX(i); // -0.12 .. +0.12
      const v = pos.getY(i) + 0.5; // 0 at base .. 1 at tip
      const widthEnv =
        Math.sin(Math.pow(v, 0.52) * Math.PI * 0.92 + 0.08) * Math.pow(Math.max(0, 1 - v), 0.72);
      const bx = lx * widthEnv;
      const edgeNorm = Math.abs(lx) / 0.12;
      const midribCup = -edgeNorm * 0.015 + Math.sin(v * 14.0 + cfg.phase) * 0.012 * edgeNorm;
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

/**
 * 1F · Abyssal Seabed (y = 0):
 * Sculpted terraced & dune-displaced radial travertine seabed dissolving into deep teal fog,
 * 5 grounded sunken Forma ruins, continuous wet-travertine bookcase footing & sand skirt,
 * smooth rounded reef boulders, swaying teal-emerald kelp, and 4 open-water Tyndall sunbeams.
 */
export const AbyssalSeabedProps: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite() as ExtendedPBRSuite, []);
  const calmSandNormalScale = useMemo(() => new THREE.Vector2(0.58, 0.58), []);
  const causticsMat = useMemo(() => createUnderwaterCausticsMaterial(), []);
  const oceanSurfaceMat = useMemo(() => createOceanSurfaceMaterial(), []);
  const beamMat = useMemo(() => createVolumetricBeamMaterial('#B8F6FA', 0.088, 2.9), []);

  const seabedGroupRef = useRef<THREE.Group>(null);
  const oceanCanopyRef = useRef<THREE.Mesh>(null);
  const bubblesRef = useRef<THREE.InstancedMesh>(null);
  const rocksRef = useRef<THREE.InstancedMesh>(null);
  const rockSkirtsRef = useRef<THREE.InstancedMesh>(null);
  const kelpRef = useRef<THREE.InstancedMesh>(null);
  const drumDebrisRef = useRef<THREE.InstancedMesh>(null);

  const bubbleCount = 160;
  const rockCount = 48;
  const kelpCount = 80;
  const drumDebrisCount = 15;

  const {
    seabedGeo,
    causticsGeo,
    boulderGeo,
    boulderSkirtGeo,
    kelpGeo,
    bookcaseFootingGeo,
    footingSandApronGeo,
    flutedColumnGeo,
    drumDebrisGeo,
  } = useMemo(() => {
    const sGeo = new THREE.RingGeometry(0.001, 85, 96, 48);
    sGeo.rotateX(-Math.PI / 2);
    const sPos = sGeo.attributes.position;
    const sUv = sGeo.attributes.uv;
    for (let i = 0; i < sPos.count; i++) {
      const x = sPos.getX(i);
      const z = sPos.getZ(i);
      sPos.setY(i, getSeabedHeight(x, z));
      sUv.setXY(i, x * 0.36 + 0.5, z * 0.36 + 0.5);
    }
    sUv.needsUpdate = true;
    sGeo.computeVertexNormals();

    const ribbonR = VISUAL_TOKENS.spiral.ribbonRadius;
    const bFootGeo = buildSculptedBookcaseFootingGeo(ribbonR - 0.50, ribbonR + 0.56, -5, 36, 48);
    const sandApronGeo = buildCleanRingSlabGeometry(
      ribbonR - 0.85,
      ribbonR + 1.25,
      0.42,
      0.08,
      (-8 * Math.PI) / 180,
      (38 * Math.PI) / 180,
      28,
      0.14
    );

    const cGeo = new THREE.RingGeometry(0.001, 34, 72, 32);
    cGeo.rotateX(-Math.PI / 2);
    const cPos = cGeo.attributes.position;
    const cUv = cGeo.attributes.uv;
    for (let i = 0; i < cPos.count; i++) {
      const x = cPos.getX(i);
      const z = cPos.getZ(i);
      cPos.setY(i, getSeabedHeight(x, z) + 0.045);
      cUv.setXY(i, x / 68 + 0.5, z / 68 + 0.5);
    }
    cUv.needsUpdate = true;
    cGeo.computeVertexNormals();

    // Stratified chiseled reef boulders with crisp layered sedimentary ledges
    const bGeo = new THREE.SphereGeometry(1, 24, 18);
    const bPos = bGeo.attributes.position;
    const bUv = bGeo.attributes.uv;
    for (let i = 0; i < bPos.count; i++) {
      const x = bPos.getX(i);
      const y = bPos.getY(i);
      const z = bPos.getZ(i);
      const strata =
        (Math.round(Math.sin(y * 7.5 + x * 1.4) * 2.5) / 2.5) * 0.09;
      const ridge =
        0.13 * Math.abs(Math.sin(x * 2.6 + z * 2.1)) * Math.cos(y * 2.2) +
        0.06 * Math.cos(z * 4.4 - x * 3.1);
      const s = 1.0 + strata + ridge;
      const flatY = y < 0 ? y * 0.65 : y * 1.05;
      const dx = x * s;
      const dy = flatY * s;
      const dz = z * s;
      bPos.setXYZ(i, dx, dy, dz);
      bUv.setXY(i, dx * 0.42 + 0.5, dz * 0.42 + 0.5);
    }
    bUv.needsUpdate = true;
    bGeo.computeVertexNormals();

    const skirtGeo = buildBoulderSkirtGeometry(24);
    const kGeo = buildTaperedKelpClusterGeo();
    const colGeo = buildFlutedColumnShaftGeo(0.42, 0.34, 16, 14);
    const dGeo = buildFlutedColumnShaftGeo(0.41, 0.39, 14, 4);
    dGeo.scale(1, 0.72, 1);
    dGeo.translate(0, -0.36, 0);

    return {
      seabedGeo: sGeo,
      causticsGeo: cGeo,
      boulderGeo: bGeo,
      boulderSkirtGeo: skirtGeo,
      kelpGeo: kGeo,
      bookcaseFootingGeo: bFootGeo,
      footingSandApronGeo: sandApronGeo,
      flutedColumnGeo: colGeo,
      drumDebrisGeo: dGeo,
    };
  }, []);

  const bubbleSeeds = useMemo(() => {
    const arr = [];
    for (let i = 0; i < bubbleCount; i++) {
      const r = 2.2 + ((i * 37) % 100) * 0.085;
      const theta = (i * 2.39996) % (Math.PI * 2);
      const y = (i * 0.43) % (FH - 0.8);
      const speed = 0.24 + (i % 6) * 0.06;
      const scale = 0.014 + (i % 5) * 0.0045;
      arr.push({ r, theta, y, speed, scale });
    }
    return arr;
  }, []);

  const sunkenRuins = useMemo(() => {
    const ruinAnglesDeg = [20, 54, 208, 286, 338];
    return ruinAnglesDeg.map((deg, i) => {
      const a = (deg * Math.PI) / 180;
      const r = 16.8 + (i % 3) * 0.85;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const groundY = getSeabedHeight(x, z);
      return {
        position: [x, groundY - 1.55, z] as [number, number, number],
        groundY,
        rotation: [
          (i % 2 === 0 ? 1 : -1) * (0.085 + (i % 3) * 0.022),
          -a + 0.4 + i * 0.24,
          (i % 3 === 0 ? -1 : 1) * (0.065 + (i % 2) * 0.022),
        ] as [number, number, number],
        scale: 1.48,
      };
    });
  }, []);

  // 2 Fluted Underwater Travertine Columns grounding the overhead 1F->2F ribbon span in 1f_hero
  const overheadRibbonColumns = useMemo(() => {
    const specs = [
      { angleDeg: 286, r: VISUAL_TOKENS.spiral.ribbonRadius },
      { angleDeg: 336, r: VISUAL_TOKENS.spiral.ribbonRadius },
    ];
    return specs.map(({ angleDeg, r }) => {
      const rad = (angleDeg * Math.PI) / 180;
      const x = Math.cos(rad) * r;
      const z = Math.sin(rad) * r;
      const groundY = getSeabedHeight(x, z);
      const ribbonBottomY = (angleDeg / 360) * FH - 0.16;
      const baseTopY = groundY + 0.42;
      const capHeight = 0.34;
      const shaftHeight = Math.max(2.0, ribbonBottomY - baseTopY - capHeight);
      return { x, z, groundY, baseTopY, shaftHeight, capY: baseTopY + shaftHeight };
    });
  }, []);

  const ruinTransforms: PavilionTransform[] = useMemo(
    () => sunkenRuins.map(({ position, rotation, scale }) => ({ position, rotation, scale })),
    [sunkenRuins]
  );

  const kelpSeeds = useMemo(() => {
    const heroTheta = ((2.05 - 0.8) / FH) * VISUAL_TOKENS.spiral.turnsPerFloor * Math.PI * 2;
    const heroCamAngle = heroTheta + Math.PI * 0.68;
    const heroCamX = Math.cos(heroCamAngle) * 12.8;
    const heroCamZ = Math.sin(heroCamAngle) * 12.8;

    const arr = [];
    for (let i = 0; i < kelpCount; i++) {
      const rockIdx = (i * 3) % rockCount;
      const ra = (rockIdx / rockCount) * Math.PI * 2 + (rockIdx % 3) * 0.09;
      const rr = 11.4 + (rockIdx % 6) * 1.65;
      let a = ra + ((i % 5) - 2) * 0.042;
      const r = rr + 0.55 + (i % 3) * 0.35;
      let x = Math.cos(a) * r;
      let z = Math.sin(a) * r;
      const nearRuin = sunkenRuins.some((ruin) => Math.hypot(x - ruin.position[0], z - ruin.position[2]) < 4.4);
      const nearHeroCam = Math.hypot(x - heroCamX, z - heroCamZ) < 4.8;
      if (nearRuin || nearHeroCam || Math.hypot(x - 10.8, z - 7.6) < 4.5 || (x < -4.0 && z < 8.5 && z > -2.5)) {
        a += 0.52;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
      }
      if (Math.hypot(x - heroCamX, z - heroCamZ) < 4.8) {
        a += 1.05;
        x = Math.cos(a) * r;
        z = Math.sin(a) * r;
      }
      const baseY = getSeabedHeight(x, z) - 0.08;
      const h = 2.0 + (i % 5) * 0.36;
      const wScale = 0.85 + (i % 3) * 0.16;
      arr.push({ a, x, z, baseY, h, wScale, phase: i * 0.65 });
    }
    return arr;
  }, [sunkenRuins]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    const mesh = rocksRef.current;
    const skirtMesh = rockSkirtsRef.current;
    const kMesh = kelpRef.current;
    const dMesh = drumDebrisRef.current;
    if (!mesh) return;
    for (let i = 0; i < rockCount; i++) {
      const a = (i / rockCount) * Math.PI * 2 + (i % 3) * 0.09;
      const r = 10.6 + (i % 6) * 1.65;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const s = 0.72 + (i % 4) * 0.38;
      const groundY = getSeabedHeight(x, z);
      dummy.position.set(x, groundY - 0.48 * s, z);
      dummy.rotation.set((i % 5) * 0.08, a + i * 0.5, ((i + 2) % 5) * 0.06);
      dummy.scale.set(s * 1.24, s * 1.02, s * 1.08);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);

      if (skirtMesh) {
        dummy.position.set(x, groundY - 0.14 * s, z);
        dummy.rotation.set(0, a + i * 0.5, 0);
        dummy.scale.set(s * 1.52, s * 0.55, s * 1.28);
        dummy.updateMatrix();
        skirtMesh.setMatrixAt(i, dummy.matrix);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (skirtMesh) skirtMesh.instanceMatrix.needsUpdate = true;

    if (kMesh) {
      const kelpColors = [
        new THREE.Color('#1D5E57'),
        new THREE.Color('#246B62'),
        new THREE.Color('#19504D'),
        new THREE.Color('#2A7265'),
      ];
      for (let i = 0; i < kelpCount; i++) {
        kMesh.setColorAt(i, kelpColors[i % kelpColors.length]);
      }
      if (kMesh.instanceColor) kMesh.instanceColor.needsUpdate = true;
    }

    if (dMesh) {
      const offsets = [
        { da: 0.35, dr: 3.6, rx: 1.15, rz: 0.35, s: 1.05 },
        { da: -0.52, dr: 4.1, rx: 0.48, rz: -0.82, s: 0.92 },
        { da: 1.15, dr: 3.3, rx: -0.92, rz: 0.44, s: 0.86 },
      ];
      let dIdx = 0;
      sunkenRuins.forEach((ruin, rIdx) => {
        offsets.forEach((off, oIdx) => {
          if (dIdx >= drumDebrisCount) return;
          const ang = rIdx * 1.3 + off.da;
          const dx = ruin.position[0] + Math.cos(ang) * off.dr;
          const dz = ruin.position[2] + Math.sin(ang) * off.dr;
          const dy = getSeabedHeight(dx, dz) - 0.12;
          dummy.position.set(dx, dy, dz);
          dummy.rotation.set(off.rx, ang + oIdx * 0.7, off.rz);
          dummy.scale.setScalar(off.s);
          dummy.updateMatrix();
          dMesh.setMatrixAt(dIdx++, dummy.matrix);
        });
      });
      dMesh.instanceMatrix.needsUpdate = true;
    }
  }, [dummy, sunkenRuins]);

  useFrame((state, delta) => {
    const showSeabed = cameraTelemetry.altitudeY < FH * 0.86;
    if (seabedGroupRef.current) {
      seabedGroupRef.current.visible = showSeabed;
    }
    if (oceanCanopyRef.current) {
      oceanCanopyRef.current.visible = cameraTelemetry.altitudeY <= FH * 0.85;
    }
    if (!showSeabed || !isWithinActiveRange(0)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);

    causticsMat.uniforms.uTime.value = t;
    oceanSurfaceMat.uniforms.uTime.value = t;

    if (bubblesRef.current) {
      for (let i = 0; i < bubbleCount; i++) {
        const b = bubbleSeeds[i];
        b.y += b.speed * dt;
        if (b.y > FH - 0.8) b.y = 0.25;
        dummy.position.set(
          Math.cos(b.theta + t * 0.04) * b.r,
          b.y,
          Math.sin(b.theta + t * 0.04) * b.r
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.scale);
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
        dummy.scale.set(k.wScale, k.h, k.wScale);
        dummy.updateMatrix();
        kelpRef.current.setMatrixAt(i, dummy.matrix);
      }
      kelpRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const beams = useMemo(() => {
    const specs = [
      { a: 1.65, r: 5.6, topR: 1.18, botR: 3.05 },
      { a: 2.75, r: 6.2, topR: 1.28, botR: 3.25 },
      { a: 3.85, r: 6.8, topR: 1.32, botR: 3.35 },
      { a: 5.05, r: 5.2, topR: 1.08, botR: 2.82 },
    ];
    return specs.map((s) => ({
      pos: [Math.cos(s.a) * s.r, FH * 0.44, Math.sin(s.a) * s.r] as [number, number, number],
      rot: [0.22, 0.2, -0.20] as [number, number, number],
      topR: s.topR,
      botR: s.botR,
    }));
  }, []);

  return (
    <group ref={seabedGroupRef} position={[0, 0, 0]}>
      <mesh geometry={seabedGeo} receiveShadow>
        <meshStandardMaterial
          normalMap={pbr.plasterNormal ?? undefined}
          normalScale={calmSandNormalScale}
          color="#328191"
          roughness={0.92}
        />
      </mesh>

      {/* Continuous Wet-Honed Travertine Bookcase Retaining Wall + Sand Drift Skirt */}
      <mesh geometry={bookcaseFootingGeo} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#B8C4BE"
          roughness={0.94}
        />
      </mesh>
      <mesh geometry={footingSandApronGeo} position={[0, -0.02, 0]} receiveShadow>
        <meshStandardMaterial
          normalMap={pbr.plasterNormal ?? undefined}
          normalScale={calmSandNormalScale}
          color="#2D7787"
          roughness={0.93}
        />
      </mesh>

      {/* Wet-Sand Silt Burial Collar Grounding 1F Spiral Staircase Starter Pad (r = 4.8m, theta = 0) */}
      <mesh position={[4.8, -0.14, 0]} receiveShadow>
        <cylinderGeometry args={[1.65, 2.55, 0.52, 24]} />
        <meshStandardMaterial
          normalMap={pbr.plasterNormal ?? undefined}
          normalScale={calmSandNormalScale}
          color="#2D7787"
          roughness={0.93}
        />
      </mesh>

      {/* 2 Fluted Underwater Classical Travertine Support Columns Grounding Overhead 1F->2F Ribbon */}
      {overheadRibbonColumns.map((col, idx) => (
        <group key={`ribbon-support-col-${idx}`} position={[col.x, 0, col.z]}>
          {/* Circular stepped pier footings + sand drift mound + subtle teal contact AO */}
          <mesh position={[0, col.groundY - 0.16, 0]} receiveShadow>
            <cylinderGeometry args={[1.05, 1.85, 0.72, 28]} />
            <meshStandardMaterial
              normalMap={pbr.plasterNormal ?? undefined}
              normalScale={calmSandNormalScale}
              color="#2D7787"
              roughness={0.93}
            />
          </mesh>
          <mesh position={[0, col.groundY + 0.19, 0]}>
            <cylinderGeometry args={[0.88, 1.14, 0.022, 28]} />
            <meshStandardMaterial color="#1A515E" roughness={0.96} transparent opacity={0.45} depthWrite={false} />
          </mesh>
          <mesh position={[0, col.groundY + 0.04, 0]} receiveShadow>
            <cylinderGeometry args={[0.84, 0.96, 0.42, 28]} />
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal ?? undefined}
              normalScale={STONE_NORMAL_SCALE}
              roughnessMap={pbr.travertineRoughness ?? undefined}
              color="#9EB0AC"
              roughness={0.94}
            />
          </mesh>
          <mesh position={[0, col.groundY + 0.30, 0]} receiveShadow>
            <cylinderGeometry args={[0.62, 0.76, 0.24, 28]} />
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal ?? undefined}
              normalScale={STONE_NORMAL_SCALE}
              roughnessMap={pbr.travertineRoughness ?? undefined}
              color="#B4C2BE"
              roughness={0.93}
            />
          </mesh>
          {/* Fluted tapered classical travertine shaft */}
          <mesh
            geometry={flutedColumnGeo}
            position={[0, col.baseTopY, 0]}
            scale={[1, col.shaftHeight, 1]}
            castShadow={false}
            receiveShadow
          >
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal ?? undefined}
              normalScale={STONE_NORMAL_SCALE}
              roughnessMap={pbr.travertineRoughness ?? undefined}
              color="#BAC7C1"
              roughness={0.92}
            />
          </mesh>
          {/* Classical Echinus + Abacus Capital */}
          <mesh position={[0, col.capY + 0.10, 0]} receiveShadow>
            <cylinderGeometry args={[0.50, 0.35, 0.20, 28]} />
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal ?? undefined}
              normalScale={STONE_NORMAL_SCALE}
              roughnessMap={pbr.travertineRoughness ?? undefined}
              color="#C4CECA"
              roughness={0.92}
            />
          </mesh>
          <mesh position={[0, col.capY + 0.27, 0]} receiveShadow>
            <boxGeometry args={[1.08, 0.14, 1.08]} />
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal ?? undefined}
              normalScale={STONE_NORMAL_SCALE}
              roughnessMap={pbr.travertineRoughness ?? undefined}
              color="#C9D2CE"
              roughness={0.92}
            />
          </mesh>
        </group>
      ))}

      {/* Sculpted Seabed Foundation Pier Anchoring 1F Bay 1 Cantilevered Specimen Plinth (65 deg, r = 7.2m) */}
      <group position={[Math.cos((65 * Math.PI) / 180) * 7.2, 0, Math.sin((65 * Math.PI) / 180) * 7.2]}>
        <mesh position={[0, 1.02, 0]} receiveShadow>
          <cylinderGeometry args={[0.56, 0.78, 2.85, 24]} />
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal ?? undefined}
            normalScale={STONE_NORMAL_SCALE}
            roughnessMap={pbr.travertineRoughness ?? undefined}
            color="#B8C4BE"
            roughness={0.94}
          />
        </mesh>
        <mesh position={[0, -0.05, 0]} receiveShadow>
          <cylinderGeometry args={[0.92, 1.15, 0.55, 24]} />
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal ?? undefined}
            normalScale={STONE_NORMAL_SCALE}
            roughnessMap={pbr.travertineRoughness ?? undefined}
            color="#9FB0AC"
            roughness={0.94}
          />
        </mesh>
        <mesh position={[0, 2.42, 0]} receiveShadow>
          <cylinderGeometry args={[0.74, 0.58, 0.24, 24]} />
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal ?? undefined}
            normalScale={STONE_NORMAL_SCALE}
            roughnessMap={pbr.travertineRoughness ?? undefined}
            color="#C4CECA"
            roughness={0.92}
          />
        </mesh>
        <mesh position={[0, -0.22, 0]} receiveShadow>
          <cylinderGeometry args={[1.15, 2.05, 0.75, 24]} />
          <meshStandardMaterial
            normalMap={pbr.plasterNormal ?? undefined}
            normalScale={calmSandNormalScale}
            color="#2D7787"
            roughness={0.93}
          />
        </mesh>
        <mesh position={[0, 0.145, 0]}>
          <cylinderGeometry args={[0.92, 1.24, 0.022, 24]} />
          <meshStandardMaterial color="#1A515E" roughness={0.96} transparent opacity={0.40} depthWrite={false} />
        </mesh>
      </group>

      {/* 5 Instanced Sunken Tilted Forma Classical Ruins + Widened Sand-Drift Burial Mounds */}
      <InstancedFormaPavilions transforms={ruinTransforms} tintHex="#4A8A9A" hideStele />
      {sunkenRuins.map((r, idx) => (
        <group key={`ruin-mound-${idx}`} position={[r.position[0], r.groundY, r.position[2]]}>
          <mesh position={[0, -0.26, 0]} receiveShadow>
            <cylinderGeometry args={[3.4, 6.2, 1.45, 32]} />
            <meshStandardMaterial
              normalMap={pbr.plasterNormal ?? undefined}
              normalScale={calmSandNormalScale}
              color="#2D7787"
              roughness={0.93}
            />
          </mesh>
          <mesh position={[0, 0.468, 0]}>
            <cylinderGeometry args={[3.0, 3.55, 0.024, 32]} />
            <meshStandardMaterial color="#1A515E" roughness={0.96} transparent opacity={0.45} depthWrite={false} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={drumDebrisRef} args={[drumDebrisGeo, undefined, drumDebrisCount]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#6B98A2"
          roughness={0.93}
        />
      </instancedMesh>

      <mesh geometry={causticsGeo}>
        <primitive object={causticsMat} attach="material" />
      </mesh>

      <mesh ref={oceanCanopyRef} position={[0, FH - 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[76, 96]} />
        <primitive object={oceanSurfaceMat} attach="material" />
      </mesh>

      {beams.map((b, idx) => (
        <mesh key={idx} position={b.pos} rotation={b.rot}>
          <cylinderGeometry args={[b.topR, b.botR, FH * 1.04, 32, 1, true]} />
          <primitive object={beamMat} attach="material" />
        </mesh>
      ))}

      <instancedMesh ref={rockSkirtsRef} args={[boulderSkirtGeo, undefined, rockCount]} receiveShadow>
        <meshStandardMaterial
          normalMap={pbr.plasterNormal ?? undefined}
          normalScale={calmSandNormalScale}
          color="#2D7787"
          roughness={0.93}
        />
      </instancedMesh>

      <instancedMesh ref={rocksRef} args={[boulderGeo, undefined, rockCount]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          bumpMap={!pbr.travertineNormal ? pbr.travertineBump : undefined}
          bumpScale={0.028}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#2B5D6B"
          roughness={0.92}
        />
      </instancedMesh>
      <instancedMesh ref={kelpRef} args={[kelpGeo, undefined, kelpCount]} receiveShadow>
        <meshStandardMaterial
          color="#A8DFD6"
          emissive="#0B3538"
          emissiveIntensity={0.35}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={calmSandNormalScale}
          roughness={0.52}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
      <instancedMesh ref={bubblesRef} args={[undefined, undefined, bubbleCount]}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshStandardMaterial
          color="#D8F8FC"
          transparent
          opacity={0.14}
          roughness={0.18}
          metalness={0.0}
          depthWrite={false}
        />
      </instancedMesh>
    </group>
  );
};

/**
 * 2F · Travertine Ground (y = FH):
 * Stepped monolithic Carlo Scarpa travertine basin, sub-plaza bulkhead enclosing 1F descending stair,
 * 8 instanced classical pavilions + 6 chamfered travertine obelisks, and raised perimeter parapet.
 */
export const TravertineGroundProps: React.FC = () => {
  const groundGroupRef = useRef<THREE.Group>(null);
  const pbr = useMemo(() => getProceduralPBRSuite() as ExtendedPBRSuite, []);
  const parapetPiersRef = useRef<THREE.InstancedMesh>(null);
  const gardenButtressesRef = useRef<THREE.InstancedMesh>(null);
  const pavSkirtsRef = useRef<THREE.InstancedMesh>(null);
  const pavPadsRef = useRef<THREE.InstancedMesh>(null);

  const {
    medallionGeo,
    innerBasinGeo,
    innerCurbGeo,
    stairRingGeo,
    stairLandingGeo,
    stairCheekGeo,
    stairPortalGeo,
    stairBulkheadGeo,
    stairAbutmentGeo,
    subPlazaCapGeo,
    outerBasinCurbGeo,
    waterCourtGeo,
    perimeterStepGeo,
    curbGeo,
    mainSlabGeo,
    outerApronGeo,
    parapetBaseGeo,
    parapetCapGeo,
    gardenPlinthGeo,
    gardenWallGeo,
    gardenCopingGeo,
    gardenButtresses,
    spiralThresholdGeo,
    parapetPiers,
    obeliskShaftGeo,
    jointGeo,
    gridGeo,
    cardinalTicks,
    causewayAngles,
    pavilions,
    pavilionTransforms,
    obelisks,
  } = useMemo(() => {
    const medGeo = buildCleanRingSlabGeometry(0, 1.38, 0.34, 0.025, 0, Math.PI * 2, 56, 0.16);
    const iBasinGeo = buildCleanRingSlabGeometry(0, 3.86, 0.28, 0.0, 0, Math.PI * 2, 56, 0.12);
    const iCurbGeo = buildCleanRingSlabGeometry(3.72, 4.08, 0.34, 0.025, 0, Math.PI * 2, 56, 0.14);
    const stRingGeo = buildCleanRingSlabGeometry(4.05, 5.65, 0.28, 0.0, 0, Math.PI * 2, 56, 0.12);
    const stLandGeo = buildCleanRingSlabGeometry(
      4.05,
      5.65,
      0.38,
      0.035,
      (-12 * Math.PI) / 180,
      (16 * Math.PI) / 180,
      20,
      0.14
    );
    const stCheekGeo = buildCleanRingSlabGeometry(
      5.52,
      5.74,
      0.34,
      0.04,
      (-10 * Math.PI) / 180,
      (14 * Math.PI) / 180,
      16,
      0.14
    );
    const stPortalGeo = buildCleanRingSlabGeometry(
      4.06,
      5.64,
      0.52,
      0.025,
      (-46 * Math.PI) / 180,
      (2 * Math.PI) / 180,
      24,
      0.14
    );
    const stBulkheadGeo = buildStairBulkheadGeo(5.56, 5.74, -48, 10, 28);
    const stAbutGeo = buildSlopedRetainingWallGeo(4.12, 5.48, -6, 20, 20);
    const subCapGeo = buildCleanRingSlabGeometry(0, 10.7, 0.24, 0, 0, Math.PI * 2, 40, 0.12);

    const oBasinCurbGeo = buildCleanRingSlabGeometry(5.62, 6.02, 0.34, 0.025, 0, Math.PI * 2, 40, 0.14);
    const wCourtGeo = buildCleanRingSlabGeometry(5.95, 10.72, 0.32, 0.0, 0, Math.PI * 2, 40, 0.11);
    const pStepGeo = buildCleanRingSlabGeometry(10.22, 10.72, 0.34, 0.025, 0, Math.PI * 2, 40, 0.14);

    const cGeo = buildCleanRingSlabGeometry(10.65, 11.4, 0.42, 0.03, 0, Math.PI * 2, 40, 0.14);
    const mGeo = buildCleanRingSlabGeometry(11.35, 22.2, 0.48, 0.035, 0, Math.PI * 2, 40, 0.11);
    const oGeo = buildCleanRingSlabGeometry(22.1, 44.0, 0.55, 0.035, 0, Math.PI * 2, 40, 0.1);
    const pBaseGeo = buildCleanRingSlabGeometry(25.5, 26.25, 1.15, 0.03, 0, Math.PI * 2, 40, 0.14);
    const pCapGeo = buildCleanRingSlabGeometry(25.42, 26.33, 0.14, 0.025, 0, Math.PI * 2, 40, 0.14);
    // Subtle 2-tier stepped distant stone garden perimeter wall (r = 26.2..28.5m) framing 2f_hero horizon
    const gPlinthGeo = buildCleanRingSlabGeometry(26.2, 28.5, 0.52, 0.04, 0, Math.PI * 2, 40, 0.11);
    const gWallGeo = buildCleanRingSlabGeometry(27.58, 28.38, 0.68, 0.035, 0, Math.PI * 2, 40, 0.12);
    const gCopingGeo = buildCleanRingSlabGeometry(27.5, 28.46, 0.12, 0.028, 0, Math.PI * 2, 40, 0.13);
    const gButtresses = Array.from({ length: 16 }, (_, idx) => {
      const a = ((idx + 0.5) / 16) * Math.PI * 2;
      return {
        pos: [Math.cos(a) * 27.98, 0.42, Math.sin(a) * 27.98] as [number, number, number],
        rotY: -a,
      };
    });
    // Low beveled transition step tucked cleanly against outer water court step (no sharp box in 2f_low)
    const spThreshGeo = buildCleanRingSlabGeometry(
      9.15,
      10.28,
      0.24,
      0.06,
      (-10 * Math.PI) / 180,
      (14 * Math.PI) / 180,
      20,
      0.14
    );
    const pPiers = Array.from({ length: 24 }, (_, idx) => {
      const a = (idx / 24) * Math.PI * 2;
      return {
        pos: [Math.cos(a) * 25.88, 0.45, Math.sin(a) * 25.88] as [number, number, number],
        rotY: -a,
      };
    });
    const shaftGeo = buildChamferedObeliskShaftGeometry(0.32, 0.18, 4.1, 0.28);

    const jPts: number[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      jPts.push(
        Math.cos(a) * 11.42, 0.012, Math.sin(a) * 11.42,
        Math.cos(a) * 22.05, 0.012, Math.sin(a) * 22.05
      );
    }
    const ringRadii = [13.8, 16.5, 19.2, 21.6];
    const ringSegs = 72;
    for (const rr of ringRadii) {
      for (let i = 0; i < ringSegs; i++) {
        const a0 = (i / ringSegs) * Math.PI * 2;
        const a1 = ((i + 1) / ringSegs) * Math.PI * 2;
        jPts.push(
          Math.cos(a0) * rr, 0.012, Math.sin(a0) * rr,
          Math.cos(a1) * rr, 0.012, Math.sin(a1) * rr
        );
      }
    }
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      jPts.push(
        Math.cos(a) * 6.04, -0.342, Math.sin(a) * 6.04,
        Math.cos(a) * 10.2, -0.342, Math.sin(a) * 10.2
      );
    }
    for (const wr of [7.4, 8.9]) {
      for (let i = 0; i < ringSegs; i++) {
        const a0 = (i / ringSegs) * Math.PI * 2;
        const a1 = ((i + 1) / ringSegs) * Math.PI * 2;
        jPts.push(
          Math.cos(a0) * wr, -0.342, Math.sin(a0) * wr,
          Math.cos(a1) * wr, -0.342, Math.sin(a1) * wr
        );
      }
    }
    const jGeo = new THREE.BufferGeometry();
    jGeo.setAttribute('position', new THREE.Float32BufferAttribute(jPts, 3));

    const pts: number[] = [];
    const cTicks: Array<{ pos: [number, number, number]; rotY: number }> = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const rIn = i % 6 === 0 ? 11.6 : 12.5;
      const rOut = 13.6;
      if (i % 18 === 0) {
        cTicks.push({
          pos: [Math.cos(a) * ((rIn + rOut) * 0.5), 0.015, Math.sin(a) * ((rIn + rOut) * 0.5)],
          rotY: -a,
        });
      } else {
        pts.push(
          Math.cos(a) * rIn, 0.025, Math.sin(a) * rIn,
          Math.cos(a) * rOut, 0.025, Math.sin(a) * rOut
        );
      }
    }
    const g1 = new THREE.BufferGeometry();
    g1.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));

    const cAngles: number[] = [];
    for (let i = 0; i < 6; i++) {
      cAngles.push((i / 6) * Math.PI * 2 + 0.28);
    }

    const pavilionAnglesDeg = [12, 52, 92, 168, 208, 276, 312, 344];
    const pavs = pavilionAnglesDeg.map((deg) => {
      const a = (deg * Math.PI) / 180;
      const r = 19.2;
      const padR = r - 1.85;
      return {
        pos: [Math.cos(a) * r, 0, Math.sin(a) * r] as [number, number, number],
        padPos: [Math.cos(a) * padR, 0.018, Math.sin(a) * padR] as [number, number, number],
        rot: [0, -a + Math.PI * 0.5, 0] as [number, number, number],
        padRotY: -a,
      };
    });
    const pavTransforms: PavilionTransform[] = pavs.map((p) => ({
      position: p.pos,
      rotation: p.rot,
      scale: 1.18,
    }));

    const obeliskAnglesDeg = [32, 74, 132, 190, 248, 326];
    const obs = obeliskAnglesDeg.map((deg) => {
      const a = (deg * Math.PI) / 180;
      const r = 16.5;
      return {
        pos: [Math.cos(a) * r, 0, Math.sin(a) * r] as [number, number, number],
        rotY: -a,
      };
    });

    return {
      medallionGeo: medGeo,
      innerBasinGeo: iBasinGeo,
      innerCurbGeo: iCurbGeo,
      stairRingGeo: stRingGeo,
      stairLandingGeo: stLandGeo,
      stairCheekGeo: stCheekGeo,
      stairPortalGeo: stPortalGeo,
      stairBulkheadGeo: stBulkheadGeo,
      stairAbutmentGeo: stAbutGeo,
      subPlazaCapGeo: subCapGeo,
      outerBasinCurbGeo: oBasinCurbGeo,
      waterCourtGeo: wCourtGeo,
      perimeterStepGeo: pStepGeo,
      curbGeo: cGeo,
      mainSlabGeo: mGeo,
      outerApronGeo: oGeo,
      parapetBaseGeo: pBaseGeo,
      parapetCapGeo: pCapGeo,
      gardenPlinthGeo: gPlinthGeo,
      gardenWallGeo: gWallGeo,
      gardenCopingGeo: gCopingGeo,
      gardenButtresses: gButtresses,
      spiralThresholdGeo: spThreshGeo,
      parapetPiers: pPiers,
      obeliskShaftGeo: shaftGeo,
      jointGeo: jGeo,
      gridGeo: g1,
      cardinalTicks: cTicks,
      causewayAngles: cAngles,
      pavilions: pavs,
      pavilionTransforms: pavTransforms,
      obelisks: obs,
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (parapetPiersRef.current) {
      parapetPiers.forEach((p, idx) => {
        dummy.position.set(...p.pos);
        dummy.rotation.set(0, p.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        parapetPiersRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      parapetPiersRef.current.instanceMatrix.needsUpdate = true;
    }
    if (gardenButtressesRef.current) {
      gardenButtresses.forEach((b, idx) => {
        dummy.position.set(...b.pos);
        dummy.rotation.set(0, b.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        gardenButtressesRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      gardenButtressesRef.current.instanceMatrix.needsUpdate = true;
    }
    if (pavSkirtsRef.current && pavPadsRef.current) {
      pavilions.forEach((p, idx) => {
        dummy.position.set(p.pos[0], 0.005, p.pos[2]);
        dummy.rotation.set(p.rot[0], p.rot[1], p.rot[2]);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pavSkirtsRef.current!.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(...p.padPos);
        dummy.rotation.set(0, p.padRotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pavPadsRef.current!.setMatrixAt(idx, dummy.matrix);
      });
      pavSkirtsRef.current.instanceMatrix.needsUpdate = true;
      pavPadsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [parapetPiers, gardenButtresses, pavilions]);

  useFrame(() => {
    if (groundGroupRef.current) {
      groundGroupRef.current.visible =
        cameraTelemetry.altitudeY >= FH * 0.72 && cameraTelemetry.altitudeY < FH * 1.92;
    }
  });

  return (
    <group ref={groundGroupRef} position={[0, FH, 0]} visible={false}>
      <mesh geometry={medallionGeo} position={[0, -0.02, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          bumpMap={!pbr.travertineNormal ? pbr.travertineBump : undefined}
          bumpScale={0.02}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E3DCCD"
          roughness={1.0}
        />
      </mesh>
      {[0, 1, 2, 3].map((idx) => (
        <mesh key={`medallion-spoke-${idx}`} position={[0, 0.016, 0]} rotation={[-Math.PI / 2, 0, (idx * Math.PI) / 4]}>
          <planeGeometry args={[7.1, idx % 2 === 0 ? 0.055 : 0.03]} />
          <meshStandardMaterial
            color="#AD9056"
            roughness={0.68}
            metalness={0.58}
          />
        </mesh>
      ))}
      <mesh position={[0, 0.018, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[3.52, 3.66, 72]} />
        <meshStandardMaterial
          color="#AD9056"
          roughness={0.68}
          metalness={0.58}
        />
      </mesh>

      <mesh geometry={innerBasinGeo} position={[0, -0.36, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          bumpMap={!pbr.travertineNormal ? pbr.travertineBump : undefined}
          bumpScale={0.025}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#DED6C6"
          roughness={1.0}
        />
      </mesh>

      <mesh geometry={innerCurbGeo} position={[0, -0.14, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E6DFD1"
          roughness={1.0}
        />
      </mesh>

      <mesh geometry={stairRingGeo} position={[0, -0.44, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#D8D0C0"
          roughness={1.0}
        />
      </mesh>

      <mesh geometry={stairLandingGeo} position={[0, -0.12, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E8E1D3"
          roughness={1.0}
        />
      </mesh>
      <mesh geometry={stairPortalGeo} position={[0, -0.14, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E2DACB"
          roughness={1.0}
        />
      </mesh>
      <mesh geometry={stairCheekGeo} position={[0, -0.09, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E5DDD0"
          roughness={1.0}
        />
      </mesh>

      {/* Curved Travertine Bulkhead Wall & Sub-Plaza Slab Enclosing Descending 1F Stair Underside */}
      <mesh geometry={stairBulkheadGeo} position={[0, -0.12, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#DFD7C8"
          roughness={1.0}
        />
      </mesh>
      <mesh geometry={stairAbutmentGeo} position={[0, -0.44, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E2DACB"
          roughness={1.0}
        />
      </mesh>
      <mesh geometry={subPlazaCapGeo} position={[0, -0.45, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#D5CDBB"
          roughness={1.0}
        />
      </mesh>

      <mesh geometry={outerBasinCurbGeo} position={[0, -0.16, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E4DDD0"
          roughness={1.0}
        />
      </mesh>

      <mesh geometry={waterCourtGeo} position={[0, -0.35, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          bumpMap={!pbr.travertineNormal ? pbr.travertineBump : undefined}
          bumpScale={0.025}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#DED6C6"
          roughness={1.0}
        />
      </mesh>

      <mesh geometry={perimeterStepGeo} position={[0, -0.1, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E3DCCD"
          roughness={1.0}
        />
      </mesh>

      {causewayAngles.map((a, idx) => (
        <mesh
          key={`causeway-${idx}`}
          position={[Math.cos(a) * 8.1, -0.27, Math.sin(a) * 8.1]}
          rotation={[0, -a, 0]}
          receiveShadow
        >
          <boxGeometry args={[4.2, 0.16, 0.36]} />
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal ?? undefined}
            normalScale={SOFT_CURB_NORMAL_SCALE}
            roughnessMap={pbr.travertineRoughness ?? undefined}
            color="#E5DEC9"
            roughness={1.0}
          />
        </mesh>
      ))}

      {[2.45, 6.85, 8.25].map((ringR, idx) => (
        <mesh key={`water-ring-${idx}`} position={[0, -0.336, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[ringR, 0.016, 8, 96]} />
          <meshStandardMaterial
            color="#AD9056"
            roughness={0.66}
            metalness={0.58}
          />
        </mesh>
      ))}

      <mesh geometry={curbGeo} position={[0, 0.14, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          bumpMap={!pbr.travertineNormal ? pbr.travertineBump : undefined}
          bumpScale={0.02}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E6DFD1"
          roughness={1.0}
        />
      </mesh>
      {[
        { r0: 4.08, r1: 4.18, y: -0.04 },
        { r0: 6.02, r1: 6.12, y: -0.02 },
        { r0: 11.4, r1: 11.52, y: 0.008 },
      ].map((ao, idx) => (
        <mesh key={`curb-ao-${idx}`} position={[0, ao.y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[ao.r0, ao.r1, 72]} />
          <meshStandardMaterial color="#8E8473" roughness={0.96} transparent opacity={0.42} />
        </mesh>
      ))}

      <mesh geometry={mainSlabGeo} position={[0, 0, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          bumpMap={!pbr.travertineNormal ? pbr.travertineBump : undefined}
          bumpScale={0.02}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#EAE3D5"
          roughness={1.0}
        />
      </mesh>

      <mesh geometry={outerApronGeo} position={[0, -0.22, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          bumpMap={!pbr.travertineNormal ? pbr.travertineBump : undefined}
          bumpScale={0.02}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#DED6C6"
          roughness={1.0}
        />
      </mesh>

      <mesh geometry={parapetBaseGeo} position={[0, 0.72, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#DFD7C8"
          roughness={1.0}
        />
      </mesh>
      <mesh geometry={parapetCapGeo} position={[0, 0.84, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#EAE3D5"
          roughness={1.0}
        />
      </mesh>
      <instancedMesh ref={parapetPiersRef} args={[undefined, undefined, parapetPiers.length]} receiveShadow>
        <boxGeometry args={[0.92, 1.38, 0.56]} />
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E4DDD0"
          roughness={1.0}
        />
      </instancedMesh>

      {/* Stepped Distant Stone Garden Perimeter Wall (r = 26.2..28.5m) Framing 2f_hero Horizon */}
      <mesh geometry={gardenPlinthGeo} position={[0, 0.14, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#DAD2C1"
          roughness={1.0}
        />
      </mesh>
      <mesh geometry={gardenWallGeo} position={[0, 0.72, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E0D8C8"
          roughness={1.0}
        />
      </mesh>
      <mesh geometry={gardenCopingGeo} position={[0, 0.84, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#EAE3D5"
          roughness={1.0}
        />
      </mesh>
      <instancedMesh ref={gardenButtressesRef} args={[undefined, undefined, gardenButtresses.length]} receiveShadow>
        <boxGeometry args={[1.05, 1.24, 0.68]} />
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E2DACB"
          roughness={1.0}
        />
      </instancedMesh>

      <mesh geometry={spiralThresholdGeo} position={[0, -0.22, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E5DDD0"
          roughness={1.0}
        />
      </mesh>

      {/* 8 Instanced Classical Colonnade Pavilions + Contact AO Skirts & Pads */}
      <InstancedFormaPavilions transforms={pavilionTransforms} hideStele />
      <instancedMesh ref={pavSkirtsRef} args={[undefined, undefined, pavilions.length]} receiveShadow>
        <boxGeometry args={[3.35, 0.01, 2.25]} />
        <meshStandardMaterial color="#C8BFB0" roughness={0.96} />
      </instancedMesh>
      <instancedMesh ref={pavPadsRef} args={[undefined, undefined, pavilions.length]} receiveShadow>
        <boxGeometry args={[2.55, 0.036, 1.65]} />
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E5DEC9"
          roughness={1.0}
        />
      </instancedMesh>

      {obelisks.map((ob, idx) => (
        <group key={`obelisk-${idx}`} position={ob.pos} rotation={[0, ob.rotY, 0]}>
          <mesh position={[0, 0.004, 0]} receiveShadow>
            <boxGeometry args={[1.04, 0.008, 1.04]} />
            <meshStandardMaterial color="#BEB5A4" roughness={0.96} />
          </mesh>
          <mesh position={[0, 0.09, 0]} receiveShadow>
            <boxGeometry args={[0.88, 0.18, 0.88]} />
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal ?? undefined}
              normalScale={STONE_NORMAL_SCALE}
              roughnessMap={pbr.travertineRoughness ?? undefined}
              color="#DDD6C7"
              roughness={1.0}
            />
          </mesh>
          <mesh position={[0, 0.25, 0]} receiveShadow>
            <boxGeometry args={[0.66, 0.14, 0.66]} />
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal ?? undefined}
              normalScale={STONE_NORMAL_SCALE}
              roughnessMap={pbr.travertineRoughness ?? undefined}
              color="#E7E1D4"
              roughness={1.0}
            />
          </mesh>
          <mesh position={[0, 0.34, 0]} receiveShadow>
            <boxGeometry args={[0.6, 0.04, 0.6]} />
            <meshStandardMaterial
              color={VISUAL_TOKENS.colors.brushedBrass}
              roughnessMap={pbr.brassRoughness}
              roughness={0.3}
              metalness={0.85}
            />
          </mesh>
          <mesh geometry={obeliskShaftGeo} position={[0, 0.36, 0]} castShadow receiveShadow>
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal ?? undefined}
              normalScale={STONE_NORMAL_SCALE}
              roughnessMap={pbr.travertineRoughness ?? undefined}
              color="#ECE6DA"
              roughness={1.0}
            />
          </mesh>
          <mesh position={[0, 4.49, 0]} receiveShadow>
            <boxGeometry args={[0.38, 0.04, 0.38]} />
            <meshStandardMaterial
              color={VISUAL_TOKENS.colors.brushedBrass}
              roughnessMap={pbr.brassRoughness}
              roughness={0.28}
              metalness={0.86}
            />
          </mesh>
          <mesh position={[0, 4.76, 0]} rotation={[0, Math.PI / 4, 0]} receiveShadow>
            <cylinderGeometry args={[0.0, 0.24, 0.54, 4]} />
            <meshStandardMaterial
              color={VISUAL_TOKENS.colors.brushedBrass}
              roughnessMap={pbr.brassRoughness}
              roughness={0.28}
              metalness={0.86}
            />
          </mesh>
        </group>
      ))}

      <lineSegments geometry={jointGeo}>
        <lineBasicMaterial color="#A89E8B" transparent opacity={0.42} />
      </lineSegments>
      <lineSegments geometry={gridGeo}>
        <lineBasicMaterial color="#71717A" transparent opacity={0.5} />
      </lineSegments>
      {cardinalTicks.map((tick, idx) => (
        <mesh key={`survey-tick-${idx}`} position={tick.pos} rotation={[0, tick.rotY, 0]}>
          <boxGeometry args={[2.0, 0.004, 0.032]} />
          <meshStandardMaterial
            color={VISUAL_TOKENS.colors.brushedBrass}
            roughnessMap={pbr.brassRoughness}
            roughness={0.32}
            metalness={0.84}
          />
        </mesh>
      ))}
    </group>
  );
};

/**
 * 3F · High-Rise Skyline (y = 2 * FH):
 * 42 architectural modernist curtain-wall skyscrapers (glazed bays, limestone spandrels,
 * setback crowns, mechanical louvers & brushed-brass spires) anchored deep into a morning mist deck.
 */
export const HighRiseSkylineProps: React.FC = () => {
  const skylineGroupRef = useRef<THREE.Group>(null);
  const podiumsRef = useRef<THREE.InstancedMesh>(null);
  const towersRef = useRef<THREE.InstancedMesh>(null);
  const crownsRef = useRef<THREE.InstancedMesh>(null);
  const spiresRef = useRef<THREE.InstancedMesh>(null);
  const count = 42;
  const pbr = useMemo(() => getProceduralPBRSuite() as ExtendedPBRSuite, []);
  const curtain = useMemo(() => getCurtainWallTextures(), []);

  const specs = useMemo(() => {
    const arr = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 2) * 0.045;
      const ring = i % 3;
      const r = ring === 0 ? 23.8 + (i % 4) * 1.5 : ring === 1 ? 28.5 + (i % 3) * 2.2 : 35.2 + (i % 4) * 2.6;
      const w = 1.95 + (i % 3) * 0.72;
      const d = 1.85 + ((i + 1) % 3) * 0.62;
      const h = (ring === 0 ? 36.0 : ring === 1 ? 40.5 : 45.0) + (i % 6) * 2.6;
      const crownH = 2.2 + (i % 3) * 1.1;
      // Only mount rooftop spires on outer tall skyline silhouettes clearly rising above the mist
      const hasSpire = ring >= 1 && (i % 3 === 0 || i % 5 === 0) && h + crownH - 36.0 > 8.5;
      arr.push({ a, r, w, d, h, hasSpire, crownH });
    }
    return arr;
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    const palette = [
      new THREE.Color('#E8EDF2'),
      new THREE.Color('#DCE5EE'),
      new THREE.Color('#F2ECE0'),
      new THREE.Color('#C6D2DF'),
      new THREE.Color('#ECE6DB'),
      new THREE.Color('#D4DCE4'),
      new THREE.Color('#F5F1E8'),
      new THREE.Color('#C0CCD8'),
    ];
    const crownPalette = [
      new THREE.Color('#D9E1E9'),
      new THREE.Color('#EDE8DD'),
      new THREE.Color('#CFD8E2'),
      new THREE.Color('#E6E2D8'),
    ];
    if (podiumsRef.current && towersRef.current && crownsRef.current && spiresRef.current) {
      let spireIdx = 0;
      specs.forEach((s, i) => {
        const baseY = -36.0; // anchored deep below full continuous mist blanket
        const px = Math.cos(s.a) * s.r;
        const pz = Math.sin(s.a) * s.r;
        const col = palette[(i * 3) % palette.length];

        // Wider architectural podium base
        const podH = 14.5;
        dummy.position.set(px, baseY + podH * 0.5, pz);
        dummy.rotation.set(0, -s.a, 0);
        dummy.scale.set(s.w * 1.24, podH, s.d * 1.24);
        dummy.updateMatrix();
        podiumsRef.current!.setMatrixAt(i, dummy.matrix);
        podiumsRef.current!.setColorAt(i, palette[(i + 2) % palette.length]);

        // Glazed curtain-wall tower shaft
        dummy.position.set(px, baseY + s.h * 0.5, pz);
        dummy.rotation.set(0, -s.a, 0);
        dummy.scale.set(s.w, s.h, s.d);
        dummy.updateMatrix();
        towersRef.current!.setMatrixAt(i, dummy.matrix);
        towersRef.current!.setColorAt(i, col);

        // Stepped limestone/glass setback crown + mechanical penthouse
        dummy.position.set(px, baseY + s.h + s.crownH * 0.5, pz);
        dummy.rotation.set(0, -s.a, 0);
        dummy.scale.set(s.w * 0.66, s.crownH, s.d * 0.66);
        dummy.updateMatrix();
        crownsRef.current!.setMatrixAt(i, dummy.matrix);
        crownsRef.current!.setColorAt(i, crownPalette[(i + 1) % crownPalette.length]);

        // Slender brushed-brass/steel rooftop spire antenna
        if (s.hasSpire) {
          const spH = 2.8 + (i % 4) * 1.25;
          dummy.position.set(px, baseY + s.h + s.crownH + spH * 0.5, pz);
          dummy.rotation.set(0, -s.a, 0);
          dummy.scale.set(1, spH, 1);
          dummy.updateMatrix();
          spiresRef.current!.setMatrixAt(spireIdx++, dummy.matrix);
        }
      });
      spiresRef.current.count = spireIdx;
      podiumsRef.current.instanceMatrix.needsUpdate = true;
      towersRef.current.instanceMatrix.needsUpdate = true;
      crownsRef.current.instanceMatrix.needsUpdate = true;
      spiresRef.current.instanceMatrix.needsUpdate = true;
      if (podiumsRef.current.instanceColor) podiumsRef.current.instanceColor.needsUpdate = true;
      if (towersRef.current.instanceColor) towersRef.current.instanceColor.needsUpdate = true;
      if (crownsRef.current.instanceColor) crownsRef.current.instanceColor.needsUpdate = true;
    }
  }, [specs]);

  useFrame(() => {
    if (skylineGroupRef.current) {
      skylineGroupRef.current.visible =
        cameraTelemetry.altitudeY >= FH * 1.65 && cameraTelemetry.altitudeY < FH * 2.95;
    }
  });

  return (
    <group ref={skylineGroupRef} position={[0, FH * 2, 0]} visible={false}>
      <instancedMesh ref={podiumsRef} args={[undefined, undefined, count]} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          roughness={0.88}
          metalness={0.04}
        />
      </instancedMesh>
      <instancedMesh ref={towersRef} args={[undefined, undefined, count]} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={curtain.map}
          roughnessMap={curtain.roughnessMap}
          emissiveMap={curtain.emissiveMap}
          emissive="#FFE1AD"
          emissiveIntensity={0.48}
          roughness={1.0}
          metalness={0.42}
          envMapIntensity={0.95}
        />
      </instancedMesh>
      <instancedMesh ref={crownsRef} args={[undefined, undefined, count]} receiveShadow>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={curtain.map}
          roughnessMap={curtain.roughnessMap}
          roughness={0.9}
          metalness={0.35}
          envMapIntensity={0.9}
        />
      </instancedMesh>
      <instancedMesh ref={spiresRef} args={[undefined, undefined, count]}>
        <cylinderGeometry args={[0.025, 0.11, 1, 8]} />
        <meshStandardMaterial
          color={VISUAL_TOKENS.colors.brushedBrass}
          roughnessMap={pbr.brassRoughness}
          roughness={0.28}
          metalness={0.88}
        />
      </instancedMesh>
      {/* Multi-layer dense morning mist deck concealing lower tower shafts seamlessly while keeping bottom-left spiral steps crisp */}
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[102, 64]} />
        <meshStandardMaterial color="#E0E7EF" roughness={0.98} transparent opacity={0.38} depthWrite={false} />
      </mesh>
      <mesh position={[0, -0.92, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[104, 64]} />
        <meshStandardMaterial color="#DCE4EC" roughness={0.98} transparent opacity={0.78} depthWrite={false} />
      </mesh>
      <mesh position={[0, -2.0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[108, 64]} />
        <meshStandardMaterial color="#D5DEE8" roughness={0.98} />
      </mesh>
    </group>
  );
};

/**
 * 4F · Troposphere Clouds (y = 3 * FH):
 * Sculpted terraced cumulus cloud sea (broad flat-bottomed billowing shelves, sunlit warm crests)
 * plus a hero high-altitude brass-and-linen atmospheric weather observatory balloon rig.
 */
export const TroposphereCloudsProps: React.FC = () => {
  const cloudsGroupRef = useRef<THREE.Group>(null);
  const cloudsRef = useRef<THREE.InstancedMesh>(null);
  const cloudUndersideRef = useRef<THREE.InstancedMesh>(null);
  const balloonRef = useRef<THREE.Group>(null);
  const cloudMat = useMemo(() => createCumulusCloudMaterial(), []);
  const pbr = useMemo(() => getProceduralPBRSuite() as ExtendedPBRSuite, []);
  const count = 308;

  const clusters = useMemo(() => {
    const arr = [];
    for (let i = 0; i < count; i++) {
      if (i >= 260) {
        // Low fluffy transition cumulus ring pushed outside foreground r>=16m with organic height variation
        const k = i - 260;
        const a = (k / 48) * Math.PI * 2 + (k % 2) * 0.08;
        const r = 16.5 + (k % 4) * 2.4;
        const y = -5.6 + (k % 3) * 0.85;
        arr.push({
          angle: a,
          r,
          y,
          sx: 2.5 + (k % 3) * 0.65,
          sy: 2.05 + (k % 2) * 0.55,
          sz: 2.2 + ((k + 1) % 3) * 0.55,
          speed: 0.005,
          layer: 1,
        });
        continue;
      }
      const bankIdx = Math.floor(i / 8);
      const baseAngle = (bankIdx / 32) * Math.PI * 2 + (bankIdx % 2) * 0.08;
      const layer = bankIdx % 3;
      const angle = baseAngle + ((i % 8) - 3.5) * 0.068;
      const r = 20.5 + layer * 6.8 + ((i % 4) - 1.5) * 1.4;
      const y = (layer === 0 ? -3.0 : layer === 1 ? -0.4 : 2.1) + ((i % 5) - 2) * 0.36;
      // Varied billowy cumulus mounds instead of flat disc pancakes
      const sx = 2.6 + (i % 5) * 0.78;
      const sy = 1.65 + (i % 3) * 0.58;
      const sz = 2.3 + ((i + 2) % 4) * 0.68;
      const speed = 0.008 + (layer % 3) * 0.003;
      arr.push({ angle, r, y, sx, sy, sz, speed, layer });
    }
    return arr;
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (cloudUndersideRef.current) {
      const tintTop = new THREE.Color('#FAF7F2');
      const tintMid = new THREE.Color('#DFECF6');
      const tintLow = new THREE.Color('#C5D8E8');
      for (let i = 0; i < count; i++) {
        const l = clusters[i].layer;
        cloudUndersideRef.current.setColorAt(i, l === 2 ? tintTop : l === 1 ? tintMid : tintLow);
      }
      if (cloudUndersideRef.current.instanceColor) {
        cloudUndersideRef.current.instanceColor.needsUpdate = true;
      }
    }
  }, [clusters]);

  useFrame((state) => {
    const active =
      cameraTelemetry.altitudeY >= FH * 2.75 && cameraTelemetry.altitudeY < FH * 3.92;
    if (cloudsGroupRef.current) {
      cloudsGroupRef.current.visible = active;
    }
    if (!active) return;
    const mesh = cloudsRef.current;
    const uMesh = cloudUndersideRef.current;
    const t = state.clock.elapsedTime;
    for (let i = 0; i < count; i++) {
      const c = clusters[i];
      const a = c.angle + t * c.speed;
      const px = Math.cos(a) * c.r;
      const py = c.y + Math.sin(t * 0.28 + i * 0.3) * 0.14;
      const pz = Math.sin(a) * c.r;
      if (mesh) {
        dummy.position.set(px, py + 0.35, pz);
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(c.sx * 0.92, c.sy * 1.15, c.sz * 0.88);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      if (uMesh) {
        dummy.position.set(px, py - 0.18, pz);
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(c.sx * 1.18, c.sy * 0.52, c.sz * 1.12);
        dummy.updateMatrix();
        uMesh.setMatrixAt(i, dummy.matrix);
      }
    }
    if (mesh) mesh.instanceMatrix.needsUpdate = true;
    if (uMesh) uMesh.instanceMatrix.needsUpdate = true;
    if (balloonRef.current) {
      balloonRef.current.position.y = 4.9 + Math.sin(t * 0.55) * 0.28;
      balloonRef.current.rotation.y = 0.24 + Math.sin(t * 0.18) * 0.06;
    }
  });

  // Hero brass-and-linen atmospheric weather balloon rig framed along 4f_hero vista (+X, +Z)
  return (
    <group ref={cloudsGroupRef} position={[0, FH * 3 + 3.8, 0]} visible={false}>
      <instancedMesh ref={cloudsRef} args={[undefined, undefined, count]}>
        <sphereGeometry args={[1, 14, 10]} />
        <primitive object={cloudMat} attach="material" />
      </instancedMesh>
      <instancedMesh ref={cloudUndersideRef} args={[undefined, undefined, count]}>
        <sphereGeometry args={[1, 12, 8]} />
        <meshStandardMaterial roughness={0.96} metalness={0.0} transparent opacity={0.82} />
      </instancedMesh>

      {/* Soft continuous horizon cloud sea floor concealing lower tiers */}
      <mesh position={[0, -4.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[10.5, 78, 64]} />
        <meshStandardMaterial color="#D8E5F0" roughness={0.96} transparent opacity={0.85} depthWrite={false} />
      </mesh>

      {/* Hero Atmospheric Weather Observatory Dirigible Rig (broadside profile framed left-center) */}
      <group
        ref={balloonRef}
        position={[Math.cos(0.95) * 18.8, 4.9, Math.sin(0.95) * 18.8]}
        rotation={[0, 0.24, 0]}
        scale={1.18}
      >
        {/* Tapered linen aerodynamic envelope */}
        <mesh rotation={[0, 0, Math.PI / 2]} scale={[1.0, 2.35, 1.0]}>
          <sphereGeometry args={[1.18, 28, 20]} />
          <meshStandardMaterial color="#F2EDE1" roughness={0.82} metalness={0.02} />
        </mesh>
        {/* Brushed-brass equatorial mooring ribs & nose cone */}
        {[-1.3, 0, 1.3].map((rx, idx) => (
          <mesh key={`rib-${idx}`} position={[rx, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[idx === 1 ? 1.19 : 0.99, 0.032, 10, 40]} />
            <meshStandardMaterial
              color={VISUAL_TOKENS.colors.brushedBrass}
              roughnessMap={pbr.brassRoughness}
              roughness={0.32}
              metalness={0.86}
            />
          </mesh>
        ))}
        <mesh position={[2.76, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.18, 0.56, 16]} />
          <meshStandardMaterial
            color={VISUAL_TOKENS.colors.brushedBrass}
            roughnessMap={pbr.brassRoughness}
            roughness={0.28}
            metalness={0.88}
          />
        </mesh>
        {/* Longitudinal brushed-brass structural ribs/longerons along envelope */}
        {[0, Math.PI * 0.5, Math.PI, Math.PI * 1.5, Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75].map((ang, idx) => (
          <mesh key={`long-${idx}`} rotation={[ang, 0, Math.PI / 2]} scale={[1.0, 2.36, 1.0]}>
            <torusGeometry args={[1.185, 0.011, 6, 40, Math.PI]} />
            <meshStandardMaterial
              color="#B89B62"
              roughness={0.42}
              metalness={0.82}
            />
          </mesh>
        ))}
        {/* Tapered brass tail collar + twin rear propeller nacelles & 3-blade propellers */}
        <mesh position={[-2.62, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <coneGeometry args={[0.26, 0.42, 16]} />
          <meshStandardMaterial color="#B89B62" roughness={0.38} metalness={0.84} />
        </mesh>
        {[-0.48, 0.48].map((pz, pIdx) => (
          <group key={`prop-${pIdx}`} position={[-0.75, -1.68, pz]}>
            <mesh rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.075, 0.09, 0.36, 12]} />
              <meshStandardMaterial color="#8F7542" roughness={0.4} metalness={0.84} />
            </mesh>
            {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ba, bIdx) => (
              <mesh key={`blade-${bIdx}`} position={[-0.2, Math.cos(ba) * 0.14, Math.sin(ba) * 0.14]} rotation={[ba, 0, 0]}>
                <boxGeometry args={[0.025, 0.24, 0.048]} />
                <meshStandardMaterial color="#C8A96A" roughness={0.36} metalness={0.88} />
              </mesh>
            ))}
          </group>
        ))}
        {/* Brass gondola porthole windows */}
        {[-0.42, -0.14, 0.14, 0.42].map((wx, wIdx) => (
          <mesh key={`win-${wIdx}`} position={[wx, -1.84, 0.265]}>
            <boxGeometry args={[0.14, 0.13, 0.02]} />
            <meshStandardMaterial color="#F2D79B" emissive="#FFCE73" emissiveIntensity={0.42} roughness={0.18} metalness={0.4} />
          </mesh>
        ))}
        {/* Cruciform tail stabilizer fins */}
        {[0, Math.PI / 2, Math.PI, Math.PI * 1.5].map((ang, idx) => (
          <mesh
            key={`fin-${idx}`}
            position={[-2.15, Math.cos(ang) * 0.62, Math.sin(ang) * 0.62]}
            rotation={[ang, 0, 0.22]}
          >
            <boxGeometry args={[0.92, 0.72, 0.045]} />
            <meshStandardMaterial color="#D9CEB8" roughness={0.78} metalness={0.08} />
          </mesh>
        ))}
        {/* Oak-and-brass suspended instrument gondola + tension cables */}
        <mesh position={[0, -1.85, 0]}>
          <boxGeometry args={[1.45, 0.42, 0.52]} />
          <meshStandardMaterial
            map={pbr.oakAlbedo}
            roughnessMap={pbr.oakRoughness}
            roughness={0.76}
            metalness={0.04}
          />
        </mesh>
        <mesh position={[0, -1.62, 0]}>
          <boxGeometry args={[1.52, 0.08, 0.58]} />
          <meshStandardMaterial
            color={VISUAL_TOKENS.colors.brushedBrass}
            roughnessMap={pbr.brassRoughness}
            roughness={0.3}
            metalness={0.86}
          />
        </mesh>
        {[-0.58, 0.58].map((cx) =>
          [-0.22, 0.22].map((cz) => (
            <mesh key={`cable-${cx}-${cz}`} position={[cx, -1.32, cz]}>
              <cylinderGeometry args={[0.01, 0.01, 0.76, 6]} />
              <meshStandardMaterial color="#6D5C3E" roughness={0.45} metalness={0.8} />
            </mesh>
          ))
        )}
      </group>
    </group>
  );
};

/**
 * 5F · Stratosphere Horizon (y = 4 * FH):
 * Curved Earth limb positioned cleanly along the 5f_hero forward vista with soft Rayleigh halo,
 * 3 undulating multi-wave aurora curtains, and 2 prominently framed Forma orbital satellites.
 */
export const StratosphereHorizonProps: React.FC = () => {
  const stratGroupRef = useRef<THREE.Group>(null);
  const pbr = useMemo(() => getProceduralPBRSuite() as ExtendedPBRSuite, []);
  const auroraMat1 = useMemo(() => createAuroraCurtainMaterial(), []);
  const auroraMat2 = useMemo(() => createAuroraCurtainMaterial(), []);
  const auroraMat3 = useMemo(() => createAuroraCurtainMaterial(), []);
  const earthHaloMat = useMemo(() => createEarthAtmosphereHaloMaterial(), []);
  const sat1Ref = useRef<THREE.Group>(null);
  const sat2Ref = useRef<THREE.Group>(null);

  const ribbonGeos = useMemo(() => {
    const buildWavyCurtain = (radius: number, height: number, waves: number, amp: number, phase: number) => {
      const geo = new THREE.CylinderGeometry(radius, radius * 1.03, height, 112, 8, true);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const ang = Math.atan2(z, x);
        const rBase = Math.hypot(x, z);
        const yFrac = (y + height * 0.5) / height;
        const ripple =
          Math.sin(ang * waves + phase) * amp +
          Math.cos(ang * (waves * 2 - 1) - phase * 1.4) * (amp * 0.42);
        const rNext = rBase + ripple * (0.4 + yFrac * 0.6);
        const yShift = Math.sin(ang * (waves - 1) + phase) * 0.65 * yFrac;
        pos.setXYZ(i, Math.cos(ang) * rNext, y + yShift, Math.sin(ang) * rNext);
      }
      geo.computeVertexNormals();
      return geo;
    };
    return [
      buildWavyCurtain(18.5, 9.8, 5, 1.35, 0.0),
      buildWavyCurtain(22.2, 11.4, 7, 1.75, 1.8),
      buildWavyCurtain(26.0, 12.6, 6, 2.05, 3.6),
    ];
  }, []);

  useFrame((state) => {
    const active =
      cameraTelemetry.altitudeY >= FH * 3.72 && cameraTelemetry.altitudeY < FH * 4.92;
    if (stratGroupRef.current) {
      stratGroupRef.current.visible = active;
    }
    if (!active) return;
    const t = state.clock.elapsedTime;
    auroraMat1.uniforms.uTime.value = t;
    auroraMat2.uniforms.uTime.value = t * 0.78 + 2.2;
    auroraMat3.uniforms.uTime.value = t * 0.62 + 4.5;

    // Frame satellites cleanly across the 5f_hero forward vista (azimuth 25..115 deg)
    if (sat1Ref.current) {
      const a = 0.72 + Math.sin(t * 0.14) * 0.12;
      sat1Ref.current.position.set(Math.cos(a) * 14.8, 5.2 + Math.sin(t * 0.3) * 0.35, Math.sin(a) * 14.8);
      sat1Ref.current.rotation.set(0.18, -a + 0.9, 0.12);
    }
    if (sat2Ref.current) {
      const a = 1.62 + Math.cos(t * 0.11) * 0.10;
      sat2Ref.current.position.set(Math.cos(a) * 16.5, 6.8 + Math.cos(t * 0.25) * 0.3, Math.sin(a) * 16.5);
      sat2Ref.current.rotation.set(-0.14, -a - 0.6, 0.15);
    }
  });

  return (
    <group ref={stratGroupRef} position={[0, FH * 4, 0]} visible={false}>
      {/* Curved Earth Limb Framed Forward in 5f_hero Vista (+X, +Z), Clear of Spiral */}
      <group position={[8.5, -28.8, 25.0]}>
        <mesh rotation={[0.25, 1.4, -0.18]}>
          <sphereGeometry args={[28.5, 64, 48]} />
          <meshStandardMaterial
            map={pbr.earthAlbedo}
            roughnessMap={pbr.plasterRoughness ?? undefined}
            roughness={0.82}
            metalness={0.05}
          />
        </mesh>
        {/* Subtle atmospheric haze halo hugging planet limb */}
        <mesh scale={1.032}>
          <sphereGeometry args={[28.5, 64, 48]} />
          <primitive object={earthHaloMat} attach="material" />
        </mesh>
      </group>

      {/* 3 Undulating Multi-Wave Glacial Mint Aurora Ribbon Curtains */}
      <mesh geometry={ribbonGeos[0]} position={[0, 5.8, 0]}>
        <primitive object={auroraMat1} attach="material" />
      </mesh>
      <mesh geometry={ribbonGeos[1]} position={[0, 7.2, 0]} rotation={[0, 0.9, 0.05]}>
        <primitive object={auroraMat2} attach="material" />
      </mesh>
      <mesh geometry={ribbonGeos[2]} position={[0, 8.6, 0]} rotation={[0, 2.2, -0.04]}>
        <primitive object={auroraMat3} attach="material" />
      </mesh>

      <FormaOrbitalSatellite ref={sat1Ref} />
      <FormaOrbitalSatellite ref={sat2Ref} />
    </group>
  );
};
