import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { BAYS } from '../data/bays';
import { floorIdToIndex, getHelixDatumY } from '../data/floors';
import { useDirectorStore } from '../store/useDirectorStore';
import { cameraTelemetry } from '../store/useLibraryStore';
import { getProceduralPBRSuite } from './pbrTextures';
import { VISUAL_TOKENS } from './visualTokens';

const FH = VISUAL_TOKENS.spiral.floorHeight;
const TOTAL_FLOORS = VISUAL_TOKENS.spiral.totalFloors;
const SANCTUARY_Y = (TOTAL_FLOORS - 1) * FH;
const TOTAL_TURNS = (TOTAL_FLOORS - 1) * VISUAL_TOKENS.spiral.turnsPerFloor;

// Extend spiral cleanly to y = 89.96m (bookcase top 93.87m < 94.42m 10F sanctuary floor underside)
// so 9F-B (85.90m) and 9F-C (89.40m) bridges connect flush with staircase & oak bookcase.
const T_END = 0.952;
const END_HEIGHT = SANCTUARY_Y * T_END;
const END_TURNS = TOTAL_TURNS * T_END;

export function buildHelixCurve(
  radius: number,
  totalHeight: number,
  totalTurns: number,
  yOffset = 0,
  samples = 240,
  tMin = 0,
  tMax = 1
): THREE.CatmullRomCurve3 {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = tMin + (i / samples) * (tMax - tMin);
    const angle = t * Math.PI * 2 * totalTurns;
    const y = t * totalHeight + yOffset;
    pts.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
  }
  return new THREE.CatmullRomCurve3(pts);
}

/**
 * Extrudes any closed clockwise 2D cross-section polygon `[radialOffset, verticalOffset]`
 * along the architectural helix with crisp per-facet normals (for specular bevel highlights)
 * and metric-calibrated UVs (`u = t * uRepeat`, `v` computed from perimeter in meters).
 */
function buildProfileHelixGeometry(
  radius: number,
  totalHeight: number,
  totalTurns: number,
  yOffset: number,
  profilePts: Array<[number, number]>,
  segments = 720,
  uRepeat = 170,
  vMetersPerTile = 3.2,
  swapUV = false,
  tMin = 0,
  tMax = 1
): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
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
    // Outward normal for clockwise 2D profile: (-dy, dr)
    const nR = -dy / len;
    const nY = dr / len;

    const v0 = accumPerim * invVMeters;
    accumPerim += len;
    const v1 = accumPerim * invVMeters;

    for (let i = 0; i <= segments; i++) {
      const t = tMin + (i / segments) * (tMax - tMin);
      const angle = t * Math.PI * 2 * totalTurns;
      const y = t * totalHeight + yOffset;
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
      if (swapUV) {
        uvs.push(v0, t * uRepeat, v1, t * uRepeat);
      } else {
        uvs.push(t * uRepeat, v0, t * uRepeat, v1);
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
  geo.setIndex(indices);
  return geo;
}

/**
 * 360 curved printed textbook sheets rising gracefully, with strict camera-proximity
 * and 10F rotunda cylinder exclusion so pages never photobomb closeups or sanctuary interiors.
 */
const CurvedDriftingPages: React.FC<{ maxHeight: number }> = ({ maxHeight }) => {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = 16;
  const pbr = useMemo(() => getProceduralPBRSuite(), []);

  const curvedPageGeo = useMemo(() => {
    const geo = new THREE.PlaneGeometry(0.19, 0.25, 6, 4);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const arch = Math.sin((x / 0.095) * Math.PI) * 0.048 + Math.cos((y / 0.125) * Math.PI * 0.5) * 0.018;
      pos.setZ(i, arch);
    }
    geo.computeVertexNormals();
    return geo;
  }, []);

  const seeds = useMemo(() => {
    const arr = [];
    for (let i = 0; i < count; i++) {
      // Float drifting pages calmly across wider atrium shaft (r = 2.5..5.2m, y = 3.0..9.2m)
      const r = 2.5 + ((i * 73) % 100) * 0.027;
      const theta = (i * 2.39996) % (Math.PI * 2);
      const localY = 3.0 + ((i * 1.37) % 6.2);
      const speed = 0.14 + (i % 6) * 0.03;
      const tumble = 0.42 + (i % 5) * 0.15;
      arr.push({ r, theta, localY, speed, tumble, phase: i * 0.7 });
    }
    return arr;
  }, [maxHeight]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const curFloor = cameraTelemetry.currentFloorIndex;
    const active = curFloor >= 1 && curFloor < 9;
    mesh.visible = active;
    if (!active) return;

    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    const camPos = state.camera.position;
    const floorBaseY = curFloor * FH;

    for (let i = 0; i < count; i++) {
      const s = seeds[i];
      s.localY += s.speed * dt;
      if (s.localY > 9.2) s.localY = 3.0;
      const orbitAngle = s.theta + Math.sin(t * 0.18 + s.phase) * 0.08;
      const px = Math.cos(orbitAngle) * s.r;
      const py = floorBaseY + s.localY;
      const pz = Math.sin(orbitAngle) * s.r;

      const dx = px - camPos.x;
      const dy = py - camPos.y;
      const dz = pz - camPos.z;
      const distSq = dx * dx + dy * dy + dz * dz;

      if (distSq < 2.2 * 2.2) {
        dummy.position.set(px, py, pz);
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }

      dummy.position.set(px, py, pz);
      dummy.rotation.set(
        Math.sin(t * s.tumble + s.phase) * 0.72,
        orbitAngle + Math.PI * 0.5,
        Math.cos(t * s.tumble * 0.8 + s.phase) * 0.52
      );
      dummy.scale.setScalar(0.75 + (i % 4) * 0.08);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[curvedPageGeo, undefined, count]}>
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

export const SpiralLibrarySpine: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const brassMetalness = useDirectorStore((s) => s.settings.brassMetalness);

  const oakNormalScale = useMemo(() => new THREE.Vector2(0.48, 0.48), []);
  const travNormalScale = useMemo(() => new THREE.Vector2(0.32, 0.32), []);
  const brassNormalScale = useMemo(() => new THREE.Vector2(0.35, 0.35), []);

  // Refined tapered honed-travertine column & beveled radial bracket for 9F-A / 9F-C piers
  const { ninthPierShaftGeo, ninthPierBracketGeo } = useMemo(() => {
    const shaftPts: THREE.Vector2[] = [];
    const segs = 16;
    const totalH = 11.45;
    for (let i = 0; i <= segs; i++) {
      const v = i / segs; // 0 = bottom, 1 = top neck
      const entasis = Math.sin(v * Math.PI) * 0.018;
      const r = 0.34 + (0.22 - 0.34) * v + entasis;
      shaftPts.push(new THREE.Vector2(r, -totalH * (1 - v)));
    }
    const shaftGeo = new THREE.LatheGeometry(shaftPts, 24);
    const sUv = shaftGeo.attributes.uv;
    for (let i = 0; i < sUv.count; i++) {
      sUv.setXY(i, sUv.getX(i) * 1.8, sUv.getY(i) * 4.2);
    }
    sUv.needsUpdate = true;

    // Tapered beveled radial bracket anchored inside 9F-A plinth collar (-2.72) flush to outer ring (+2.98)
    const brkShape = new THREE.Shape();
    brkShape.moveTo(-2.72, -0.34);
    brkShape.lineTo(-1.15, -0.22);
    brkShape.lineTo(2.96, -0.185);
    brkShape.lineTo(2.98, -0.075);
    brkShape.lineTo(-1.2, -0.04);
    brkShape.lineTo(-2.72, -0.04);
    brkShape.closePath();
    const bracketGeo = new THREE.ExtrudeGeometry(brkShape, {
      depth: 0.24,
      bevelEnabled: true,
      bevelThickness: 0.022,
      bevelSize: 0.018,
      bevelSegments: 2,
    });
    bracketGeo.translate(0, 0, -0.12);
    const bUv = bracketGeo.attributes.uv;
    for (let i = 0; i < bUv.count; i++) {
      bUv.setXY(i, bUv.getX(i) * 0.45, bUv.getY(i) * 0.85);
    }
    bUv.needsUpdate = true;

    return { ninthPierShaftGeo: shaftGeo, ninthPierBracketGeo: bracketGeo };
  }, []);

  const {
    floorChunks,
    dividerGeo,
    bracketGeo,
    outerStrapGeo,
    bookendGeo,
    bookGeo,
    bookPageGeo,
    bookBandGeo,
    treadGeo,
    riserGeo,
    balusterGeo,
    bridgeDeckGeo,
    bridgeCorbelGeo,
    plinthBodyGeo,
    plinthCapGeo,
    treads,
    risers,
    balusters,
    dividers,
    brackets,
    outerStraps,
    bookends,
    books,
    bridges,
    landingEndpoints,
  } = useMemo(() => {
    const ribbonR = VISUAL_TOKENS.spiral.ribbonRadius; // 9.20m
    const stairR = VISUAL_TOKENS.spiral.stairRadius; // 4.80m
    const specimenR = VISUAL_TOKENS.spiral.specimenRadius; // 7.20m

    // Metric-calibrated UV repeats proportional to helical arc length (~58.7m/turn at r=9.2m, ~31.9m/turn at r=4.8m)
    const oakURepeat = 28 * END_TURNS;
    const stairURepeat = 24 * END_TURNS;
    const stoneKickURepeat = 36 * END_TURNS;

    const backWallProfile: Array<[number, number]> = [
      [-0.08, 1.87],
      [-0.05, 1.9],
      [0.05, 1.9],
      [0.08, 1.87],
      [0.08, -1.87],
      [0.05, -1.9],
      [-0.05, -1.9],
      [-0.08, -1.87],
    ];
    const toeProfile: Array<[number, number]> = [
      [-0.44, 0.14],
      [-0.42, 0.17],
      [0.49, 0.17],
      [0.52, 0.14],
      [0.52, 0.0],
      [-0.32, 0.0],
      [-0.34, 0.11],
      [-0.44, 0.12],
    ];
    const stoneKickProfile: Array<[number, number]> = [
      [-0.46, 0.16],
      [0.48, 0.16],
      [0.52, 0.12],
      [0.52, -0.18],
      [-0.46, -0.18],
      [-0.46, 0.12],
    ];
    const shelfOffsets = [0.16, 1.22, 2.28, 3.34];
    const shelfProfile: Array<[number, number]> = [
      [-0.485, 0.02],
      [-0.468, 0.042],
      [-0.44, 0.042],
      [-0.425, 0.036],
      [0.43, 0.036],
      [0.45, 0.018],
      [0.45, -0.018],
      [0.43, -0.038],
      [-0.34, -0.038],
      [-0.355, -0.02],
      [-0.445, -0.02],
      [-0.465, -0.036],
      [-0.485, -0.018],
    ];
    const corProfile: Array<[number, number]> = [
      [-0.60, 0.11],
      [-0.56, 0.16],
      [0.52, 0.16],
      [0.55, 0.11],
      [0.55, 0.04],
      [0.50, 0.0],
      [-0.36, 0.0],
      [-0.38, -0.03],
      [-0.50, -0.03],
      [-0.52, 0.05],
      [-0.60, 0.07],
    ];
    const coveProfile: Array<[number, number]> = [
      [-0.44, -0.02],
      [-0.18, -0.02],
      [-0.18, -0.028],
      [-0.44, -0.028],
    ];
    const stSpineProfile: Array<[number, number]> = [
      [-0.28, 0.16],
      [0.28, 0.16],
      [0.30, 0.11],
      [0.16, -0.22],
      [-0.16, -0.22],
      [-0.30, 0.11],
    ];
    const strProfile: Array<[number, number]> = [
      [-0.08, 0.08],
      [0.08, 0.08],
      [0.10, 0.04],
      [0.06, -0.10],
      [-0.06, -0.10],
      [-0.10, 0.04],
    ];

    // Per-floor chunked helical assemblies (96 smooth segs/floor, cleanly bounded to floor start t0 = f/END_TURNS)
    const chunks = Array.from({ length: 9 }, (_, f) => {
      const t0 = Math.max(0, f / END_TURNS);
      const t1 = Math.min(1, (f + 1.0) / END_TURNS);
      const t1Struct = f === 0 ? 0.94 / END_TURNS : Math.min(1, (f + 1.02) / END_TURNS);
      const segs = 96;

      const bWall = buildProfileHelixGeometry(
        ribbonR + 0.32,
        END_HEIGHT,
        END_TURNS,
        1.9,
        backWallProfile,
        segs,
        oakURepeat * 0.85,
        3.2,
        false,
        t0,
        t1
      );
      const toePlinth = buildProfileHelixGeometry(
        ribbonR,
        END_HEIGHT,
        END_TURNS,
        0.0,
        toeProfile,
        segs,
        oakURepeat,
        2.4,
        false,
        t0,
        t1
      );
      const sGeos = shelfOffsets.map((yOff) =>
        buildProfileHelixGeometry(
          ribbonR,
          END_HEIGHT,
          END_TURNS,
          yOff,
          shelfProfile,
          segs,
          oakURepeat,
          2.4,
          false,
          t0,
          t1
        )
      );
      const cor = buildProfileHelixGeometry(
        ribbonR,
        END_HEIGHT,
        END_TURNS,
        3.68,
        corProfile,
        segs,
        oakURepeat,
        2.4,
        false,
        t0,
        t1
      );
      const oakTrimGeo = mergeGeometries([toePlinth, ...sGeos, cor])!;

      const stoneKick = buildProfileHelixGeometry(
        ribbonR + 0.08,
        END_HEIGHT,
        END_TURNS,
        -0.14,
        stoneKickProfile,
        segs,
        stoneKickURepeat,
        1.6,
        false,
        t0,
        t1
      );

      const coveGeo = mergeGeometries(
        [1.22, 2.28, 3.34].map((yOff) =>
          buildProfileHelixGeometry(ribbonR, END_HEIGHT, END_TURNS, yOff, coveProfile, 64, 12, 1.0, false, t0, t1)
        )
      )!;

      const stSpine = buildProfileHelixGeometry(
        stairR,
        END_HEIGHT,
        END_TURNS,
        -0.14,
        stSpineProfile,
        segs,
        stairURepeat,
        1.6,
        false,
        t0,
        t1Struct
      );
      const inStr = buildProfileHelixGeometry(
        stairR - 0.64,
        END_HEIGHT,
        END_TURNS,
        0.0,
        strProfile,
        segs,
        stairURepeat,
        1.6,
        false,
        t0,
        t1Struct
      );
      const outStr = buildProfileHelixGeometry(
        stairR + 0.64,
        END_HEIGHT,
        END_TURNS,
        0.0,
        strProfile,
        segs,
        stairURepeat,
        1.6,
        false,
        t0,
        t1Struct
      );
      const stairTravGeo = mergeGeometries([stSpine, inStr, outStr])!;

      const handrailGeo = new THREE.TubeGeometry(
        buildHelixCurve(stairR - 0.64, END_HEIGHT, END_TURNS, 0.98, segs, t0, t1Struct),
        segs,
        0.038,
        10,
        false
      );

      return {
        floorIdx: f,
        backWallGeo: bWall,
        oakTrimGeo,
        stoneKickGeo: stoneKick,
        coveGeo,
        stairTravGeo,
        handrailGeo,
      };
    });

    // 3. Chamfered Reusable Instanced Geometries
    // Chamfered vertical oak divider extending flush down into the bottom oak toe-kick rail (y=-1.92..+1.74)
    const divShape = new THREE.Shape();
    divShape.moveTo(-0.46, -1.92);
    divShape.lineTo(0.42, -1.92);
    divShape.lineTo(0.46, -1.78);
    divShape.lineTo(0.46, 1.66);
    divShape.lineTo(0.40, 1.74);
    divShape.lineTo(-0.46, 1.74);
    divShape.closePath();
    const divG = new THREE.ExtrudeGeometry(divShape, {
      depth: 0.064,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    divG.center();
    // Rotate UVs 90 deg so quarter-sawn oak grain runs VERTICALLY along vertical dividers
    const divUv = divG.attributes.uv;
    for (let i = 0; i < divUv.count; i++) {
      const u = divUv.getX(i);
      const v = divUv.getY(i);
      divUv.setXY(i, v * 0.42, u * 0.42);
    }
    divUv.needsUpdate = true;

    // Smooth 12-segment curved & beveled brushed brass architectural corbel bracket
    const brkShape = new THREE.Shape();
    brkShape.moveTo(0.0, 0.0);
    brkShape.lineTo(0.19, 0.0);
    brkShape.lineTo(0.19, -0.026);
    brkShape.lineTo(0.155, -0.026);
    brkShape.absarc(0.155, -0.155, 0.129, Math.PI * 0.5, Math.PI, false);
    brkShape.lineTo(0.026, -0.19);
    brkShape.lineTo(0.0, -0.19);
    brkShape.closePath();
    const brkG = new THREE.ExtrudeGeometry(brkShape, {
      depth: 0.068,
      curveSegments: 12,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
    });
    brkG.translate(0, 0, -0.034);
    brkG.rotateY(-Math.PI / 2);

    // Brushed brass vertical strap bracket for outer pilaster back wall articulation
    const strapShape = new THREE.Shape();
    strapShape.moveTo(-0.024, -0.44);
    strapShape.lineTo(0.024, -0.44);
    strapShape.lineTo(0.024, 0.44);
    strapShape.lineTo(-0.024, 0.44);
    strapShape.closePath();
    const strapG = new THREE.ExtrudeGeometry(strapShape, {
      depth: 0.052,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 1,
    });
    strapG.center();

    // Multi-part museum book geometries:
    // (a) Rounded-spine beveled hardcover with subtle overhanging cover boards around recessed pages
    const bkShape = new THREE.Shape();
    const hw = 0.043;
    const hd = 0.172;
    bkShape.moveTo(-hw, -hd);
    bkShape.lineTo(hw, -hd);
    bkShape.lineTo(hw, hd * 0.72);
    bkShape.quadraticCurveTo(hw * 0.88, hd, 0, hd * 1.16);
    bkShape.quadraticCurveTo(-hw * 0.88, hd, -hw, hd * 0.72);
    bkShape.closePath();
    const bkG = new THREE.ExtrudeGeometry(bkShape, {
      depth: 0.48,
      curveSegments: 3,
      bevelEnabled: true,
      bevelThickness: 0.006,
      bevelSize: 0.005,
      bevelSegments: 1,
    });
    bkG.rotateX(-Math.PI / 2);
    bkG.center();

    // (b) Recessed cream paper page block neatly inset inside projecting cover boards
    const pgG = new THREE.BoxGeometry(0.066, 0.436, 0.308);
    pgG.translate(0, 0, 0.014);

    // (c) Delicate flush gilt-stamped spine fillets centered strictly inside the curved spine crown (zero staple ears)
    const bTop = new THREE.BoxGeometry(0.036, 0.006, 0.010);
    bTop.translate(0, 0.148, -0.194);
    const bMid = new THREE.BoxGeometry(0.038, 0.012, 0.010);
    bMid.translate(0, 0.024, -0.195);
    const bBot = new THREE.BoxGeometry(0.036, 0.006, 0.010);
    bBot.translate(0, -0.138, -0.194);
    const bandG = mergeGeometries([bTop, bMid, bBot]) ?? bTop;

    // Chamfered 1.40m travertine stair tread with bullnose bevel
    const trShape = new THREE.Shape();
    trShape.moveTo(-0.70, -0.048);
    trShape.lineTo(0.70, -0.048);
    trShape.lineTo(0.70, 0.032);
    trShape.lineTo(0.682, 0.048);
    trShape.lineTo(-0.682, 0.048);
    trShape.lineTo(-0.70, 0.032);
    trShape.closePath();
    const trG = new THREE.ExtrudeGeometry(trShape, {
      depth: 0.54,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
    });
    trG.center();

    // Chamfered stone riser
    const rsG = new THREE.BoxGeometry(1.32, 0.21, 0.075);

    // Turned brushed brass baluster with base shoe & collar knop (0.94m tall)
    const balPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.044, 0.0),
      new THREE.Vector2(0.044, 0.035),
      new THREE.Vector2(0.032, 0.055),
      new THREE.Vector2(0.022, 0.08),
      new THREE.Vector2(0.018, 0.44),
      new THREE.Vector2(0.030, 0.47),
      new THREE.Vector2(0.018, 0.50),
      new THREE.Vector2(0.015, 0.86),
      new THREE.Vector2(0.028, 0.90),
      new THREE.Vector2(0.028, 0.94),
      new THREE.Vector2(0.0, 0.94),
    ];
    const balG = new THREE.LatheGeometry(balPts, 14);
    balG.translate(0, -0.47, 0);

    // Cantilevered bridge slab (chamfered ends, outer nose trimmed to +0.98m so it clears oak bookcase r=8.76m)
    const brShape = new THREE.Shape();
    brShape.moveTo(-1.95, -0.24);
    brShape.lineTo(0.98, -0.24);
    brShape.lineTo(0.98, -0.028);
    brShape.lineTo(0.94, 0.0);
    brShape.lineTo(-1.91, 0.0);
    brShape.lineTo(-1.95, -0.028);
    brShape.closePath();
    const brDeckExtrudeG = new THREE.ExtrudeGeometry(brShape, {
      depth: 1.06,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.024,
      bevelSegments: 2,
    });
    brDeckExtrudeG.translate(0, 0, -0.53);

    // Sculpted circular travertine landing pad + tapered capital skirt centered exactly under plinthPos (specimenR - 7.0 = +0.20m)
    const padPts = [
      new THREE.Vector2(0.0, -0.58),
      new THREE.Vector2(0.56, -0.58),
      new THREE.Vector2(0.74, -0.44),
      new THREE.Vector2(1.02, -0.26),
      new THREE.Vector2(1.12, -0.22),
      new THREE.Vector2(1.12, 0.005),
      new THREE.Vector2(1.09, 0.024),
      new THREE.Vector2(0.0, 0.024),
    ];
    const brPadG = new THREE.LatheGeometry(padPts, 24).toNonIndexed();
    const padUv = brPadG.attributes.uv;
    for (let i = 0; i < padUv.count; i++) {
      padUv.setXY(i, padUv.getX(i) * 3.2, padUv.getY(i) * 1.4);
    }
    padUv.needsUpdate = true;
    brPadG.translate(specimenR - 7.0, 0, 0);
    const brDeckG = mergeGeometries([brDeckExtrudeG, brPadG]) ?? brDeckExtrudeG;

    // Sleek L-shaped brushed-brass bookend anchoring curated shelf clusters
    const beShape = new THREE.Shape();
    beShape.moveTo(-0.004, 0.0);
    beShape.lineTo(0.075, 0.0);
    beShape.lineTo(0.075, 0.008);
    beShape.lineTo(0.004, 0.008);
    beShape.lineTo(0.004, 0.16);
    beShape.lineTo(-0.004, 0.16);
    beShape.closePath();
    const beG = new THREE.ExtrudeGeometry(beShape, {
      depth: 0.15,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 1,
    });
    beG.translate(0, 0, -0.075);

    // Graceful deep curved travertine haunch corbel uniting cantilevered bridge and cylindrical plinth
    const corbelShape = new THREE.Shape();
    corbelShape.moveTo(-2.15, -0.24);
    corbelShape.lineTo(0.96, -0.24);
    corbelShape.lineTo(0.96, -0.54);
    corbelShape.lineTo(0.0, -0.34);
    corbelShape.lineTo(-1.05, -0.48);
    corbelShape.lineTo(-2.15, -0.68);
    corbelShape.closePath();
    const brCorbelG = new THREE.ExtrudeGeometry(corbelShape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.016,
      bevelSize: 0.014,
      bevelSegments: 2,
    });
    brCorbelG.translate(0, 0, -0.36);

    // Grounded stepped circular travertine specimen plinth (y = 0..0.72, lathe)
    const plinthPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.98, 0.0),
      new THREE.Vector2(0.98, 0.24),
      new THREE.Vector2(0.94, 0.28),
      new THREE.Vector2(0.84, 0.28),
      new THREE.Vector2(0.84, 0.68),
      new THREE.Vector2(0.80, 0.72),
      new THREE.Vector2(0.0, 0.72),
    ];
    const pBodyG = new THREE.LatheGeometry(plinthPts, 32);
    const pUv = pBodyG.attributes.uv;
    for (let i = 0; i < pUv.count; i++) {
      pUv.setXY(i, pUv.getX(i) * 2.0, pUv.getY(i) * 1.1);
    }
    pUv.needsUpdate = true;

    // Stepped brushed brass plinth cap landing exact top at y = 0.85m
    const capPts = [
      new THREE.Vector2(0.0, 0.72),
      new THREE.Vector2(0.79, 0.72),
      new THREE.Vector2(0.79, 0.81),
      new THREE.Vector2(0.75, 0.85),
      new THREE.Vector2(0.0, 0.85),
    ];
    const pCapG = new THREE.LatheGeometry(capPts, 32);

    // 4. Instance Transform Lists (all bounded to 0 .. T_END, tagged with floorIdx for per-floor culling)
    const floorOfY = (y: number) => Math.min(8, Math.max(0, Math.floor(y / FH)));

    const treadList: Array<{ pos: [number, number, number]; rotY: number; floorIdx: number; baseY: number }> = [];
    const riserList: Array<{ pos: [number, number, number]; rotY: number; floorIdx: number; baseY: number }> = [];
    const treadCount = Math.round(520 * T_END);
    for (let i = 0; i < treadCount; i++) {
      const t = i / treadCount;
      const angle = t * Math.PI * 2 * END_TURNS;
      const baseY = t * END_HEIGHT;
      const y = baseY + 0.14;
      const fIdx = floorOfY(y);
      treadList.push({
        pos: [Math.cos(angle) * stairR, y, Math.sin(angle) * stairR],
        rotY: -angle,
        floorIdx: fIdx,
        baseY,
      });
      riserList.push({
        pos: [Math.cos(angle) * stairR, y - 0.11, Math.sin(angle) * stairR],
        rotY: -angle,
        floorIdx: fIdx,
        baseY,
      });
    }

    const balList: Array<{ pos: [number, number, number]; rotY: number; floorIdx: number; baseY: number }> = [];
    const balCount = Math.round(260 * T_END);
    const balR = stairR - 0.64;
    for (let i = 0; i < balCount; i++) {
      const t = i / balCount;
      const angle = t * Math.PI * 2 * END_TURNS;
      const baseY = t * END_HEIGHT;
      const y = baseY + 0.52;
      balList.push({
        pos: [Math.cos(angle) * balR, y, Math.sin(angle) * balR],
        rotY: -angle,
        floorIdx: floorOfY(y),
        baseY,
      });
    }

    const divList: Array<{ pos: [number, number, number]; rotY: number; floorIdx: number }> = [];
    const brkList: Array<{ pos: [number, number, number]; rotY: number; scaleX: number; floorIdx: number }> = [];
    const strapList: Array<{ pos: [number, number, number]; rotY: number; floorIdx: number }> = [];
    const divCount = 320;
    const divR = ribbonR + 0.02; // 9.22m -> outer face 9.68m (+0.08m proud past 9.60m back wall)
    const brkR = ribbonR - 0.30; // 8.90m: cleanly behind front shelf lip, fully visible against divider
    const dividerHalfThick = 0.041;
    const bracketShelfUndersides = [1.182, 2.242, 3.302];
    for (let i = 0; i < divCount; i++) {
      const t = (i + 0.5) / divCount;
      const angle = t * Math.PI * 2 * END_TURNS;
      const baseY = t * END_HEIGHT;
      const fIdx = floorOfY(baseY);
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const tanX = -sinA;
      const tanZ = cosA;
      divList.push({
        pos: [cosA * divR, baseY + 1.83, sinA * divR],
        rotY: -angle,
        floorIdx: fIdx,
      });
      // Paired chamfered brushed-brass curved brackets beneath shelves 1, 2, 3 against divider faces
      for (const yUnder of bracketShelfUndersides) {
        brkList.push({
          pos: [
            cosA * brkR + tanX * dividerHalfThick,
            baseY + yUnder,
            sinA * brkR + tanZ * dividerHalfThick,
          ],
          rotY: -angle,
          scaleX: 1,
          floorIdx: fIdx,
        });
        brkList.push({
          pos: [
            cosA * brkR - tanX * dividerHalfThick,
            baseY + yUnder,
            sinA * brkR - tanZ * dividerHalfThick,
          ],
          rotY: -angle + Math.PI,
          scaleX: 1,
          floorIdx: fIdx,
        });
      }
      // Outer brushed brass vertical strap brackets mounted proud on outer pilasters
      const strapR = ribbonR + 0.455;
      strapList.push({
        pos: [cosA * strapR, baseY + 3.16, sinA * strapR],
        rotY: -angle,
        floorIdx: fIdx,
      });
      strapList.push({
        pos: [cosA * strapR, baseY + 0.68, sinA * strapR],
        rotY: -angle,
        floorIdx: fIdx,
      });
    }

    // ~7,200 Densely Packed Books (~72% density) across all 3 shelf tiers in clustered runs + horizontal 3-book stacks
    const bookList: Array<{
      pos: [number, number, number];
      rotY: number;
      tiltZ: number;
      scale: [number, number, number];
      colorIdx: number;
      floorIdx: number;
    }> = [];
    const bookendList: Array<{
      pos: [number, number, number];
      rotY: number;
      floorIdx: number;
    }> = [];
    const shelfTops = [0.198, 1.258, 2.318];
    const baseBookHeight = 0.48;
    const baseBookThick = 0.084;
    const totalArcLen = Math.PI * 2 * END_TURNS * (ribbonR - 0.14);
    const avgBayArc = totalArcLen / divCount; // ~1.44m per bay

    for (let row = 0; row < 3; row++) {
      const shelfTop = shelfTops[row];
      for (let bay = 0; bay < divCount; bay++) {
        const bayT0 = bay / divCount;
        const bayT1 = (bay + 1) / divCount;

        const isReadingBreakBay = (bay + row * 2) % 3 === 1;
        const runCount = isReadingBreakBay
          ? 8 + ((bay + row) % 4)
          : 11 + ((bay * 5 + row * 7) % 8); // 8..18 books — dense uninterrupted library spans

        const startFromRight = (bay + row) % 3 === 0;
        let cursorOffset = 0.175; // generous clearance so end books never clip oak dividers

        for (let k = 0; k < runCount; k++) {
          const tScale = 0.55 + (((bay * 17 + k * 13 + row * 11) % 10) * 0.068);
          const actualThick = baseBookThick * tScale;
          const hScale = 0.75 + (((bay * 19 + k * 23 + row * 5) % 10) * 0.051);
          const dScale = 0.84 + (((bay * 11 + k * 7 + row * 3) % 5) * 0.06);

          const prelimCenter = cursorOffset + actualThick * 0.5;
          const isLastAndLean =
            k === runCount - 1 &&
            (bay + row) % 3 === 1 &&
            prelimCenter < avgBayArc - 0.28;
          const leanAngle = isLastAndLean ? (startFromRight ? 0.1 : -0.1) : 0;
          const centerArc = prelimCenter + (isLastAndLean ? 0.032 : 0);
          if (centerArc > avgBayArc - 0.175) break;

          const fracInBay = startFromRight
            ? 1 - centerArc / avgBayArc
            : centerArc / avgBayArc;
          const t = bayT0 + (bayT1 - bayT0) * fracInBay;
          const angle = t * Math.PI * 2 * END_TURNS;
          const baseY = t * END_HEIGHT;
          const bookFloorIdx = floorOfY(baseY);
          // Clear 2F travertine end-pilaster and plaza threshold at y = FH
          if (bookFloorIdx === 1 && baseY < FH + 0.075) {
            cursorOffset += actualThick + 0.004;
            continue;
          }
          const y = baseY + shelfTop + baseBookHeight * hScale * 0.5 - 0.004;
          const r = ribbonR - 0.14 + (((bay + k) % 4) - 1.5) * 0.02;

          bookList.push({
            pos: [Math.cos(angle) * r, y, Math.sin(angle) * r],
            rotY: -angle + Math.PI * 0.5,
            tiltZ:
              leanAngle !== 0
                ? leanAngle
                : (bay + k * 3 + row) % 7 === 0
                ? (k % 2 === 0 ? 1 : -1) * 0.032
                : 0,
            scale: [tScale, hScale, dScale],
            colorIdx: (bay * 3 + k * 5 + row * 2) % 8,
            floorIdx: bookFloorIdx,
          });

          cursorOffset += actualThick + 0.004;
        }

        // Brushed-brass bookend anchoring the open end of every upright book cluster
        const endCursor = cursorOffset + 0.015;
        if (endCursor < avgBayArc - 0.14) {
          const beFrac = startFromRight
            ? 1 - endCursor / avgBayArc
            : endCursor / avgBayArc;
          const beT = bayT0 + (bayT1 - bayT0) * beFrac;
          const beAngle = beT * Math.PI * 2 * END_TURNS;
          const beBaseY = beT * END_HEIGHT;
          const beFloorIdx = floorOfY(beBaseY);
          if (!(beFloorIdx === 1 && beBaseY < FH + 0.075)) {
            const beR = ribbonR - 0.14;
            bookendList.push({
              pos: [Math.cos(beAngle) * beR, beBaseY + shelfTop - 0.002, Math.sin(beAngle) * beR],
              rotY: -beAngle + Math.PI * 0.5 + (startFromRight ? Math.PI : 0),
              floorIdx: beFloorIdx,
            });
          }
        }

        // Occasional horizontal 3-book stack in reading-break bays or bays with open space >= 0.46m
        const remainingArc = avgBayArc - 0.085 - cursorOffset;
        if (remainingArc >= 0.46 && (isReadingBreakBay || (bay + row) % 5 === 2)) {
          const stackCenterArc = cursorOffset + 0.25;
          const fracInBay = startFromRight
            ? 1 - stackCenterArc / avgBayArc
            : stackCenterArc / avgBayArc;
          const t = bayT0 + (bayT1 - bayT0) * fracInBay;
          const angle = t * Math.PI * 2 * END_TURNS;
          const baseY = t * END_HEIGHT;
          const stackFloorIdx = floorOfY(baseY);
          if (!(stackFloorIdx === 1 && baseY < FH + 0.075)) {
            const baseStackY = baseY + shelfTop;
            const r = ribbonR - 0.15;
            let accumH = 0;

            for (let s = 0; s < 3; s++) {
              const tScale = 0.74 + ((bay + s) % 3) * 0.12;
              const hScale = 0.84 - s * 0.04;
              const dScale = 0.92;
              const bookSlabH = baseBookThick * tScale;
              bookList.push({
                pos: [Math.cos(angle) * r, baseStackY + accumH + bookSlabH * 0.5, Math.sin(angle) * r],
                rotY: -angle + Math.PI * 0.5 + (s - 1) * 0.05,
                tiltZ: Math.PI * 0.5,
                scale: [tScale, hScale, dScale],
                colorIdx: (bay + s * 2 + row) % 8,
                floorIdx: stackFloorIdx,
              });
              accumH += bookSlabH + 0.002;
            }
          }
        }
      }
    }

    // 27 Cantilevered Travertine Connecting Bridges + Grounded Specimen Plinths
    const bridgeList = BAYS.map((bay) => {
      const floorIdx = floorIdToIndex(bay.floor);
      const rad = (bay.angleDeg * Math.PI) / 180;
      const bridgeY = getHelixDatumY(floorIdx, bay.angleDeg);
      const midR = 7.0;
      return {
        bridgePos: [Math.cos(rad) * midR, bridgeY, Math.sin(rad) * midR] as [number, number, number],
        plinthPos: [Math.cos(rad) * specimenR, bridgeY, Math.sin(rad) * specimenR] as [
          number,
          number,
          number,
        ],
        rotY: -rad,
        floorIdx,
      };
    });

    // Grounded 1F start (t=0), 2F plaza start (t=1/END_TURNS), & 10F termination (t=T_END) architectural landing endpoints
    const endAngle = Math.PI * 2 * END_TURNS;
    const endpoints = [
      {
        bookcasePos: [ribbonR + 0.04, 0, 0] as [number, number, number],
        stairPos: [stairR, 0, 0] as [number, number, number],
        newelPos: [stairR - 0.64, 0.52, 0] as [number, number, number],
        rotY: 0,
        hasSubPlinth: true,
        hasStairPodium: true,
      },
      {
        bookcasePos: [ribbonR + 0.04, FH, 0] as [number, number, number],
        stairPos: [stairR, FH, 0] as [number, number, number],
        newelPos: [stairR - 0.64, FH + 0.52, 0] as [number, number, number],
        rotY: 0,
        hasSubPlinth: false,
        hasStairPodium: false,
      },
      {
        bookcasePos: [
          Math.cos(endAngle) * (ribbonR + 0.04),
          END_HEIGHT,
          Math.sin(endAngle) * (ribbonR + 0.04),
        ] as [number, number, number],
        stairPos: [
          Math.cos(endAngle) * stairR,
          END_HEIGHT,
          Math.sin(endAngle) * stairR,
        ] as [number, number, number],
        newelPos: [
          Math.cos(endAngle) * (stairR - 0.64),
          END_HEIGHT + 0.52,
          Math.sin(endAngle) * (stairR - 0.64),
        ] as [number, number, number],
        rotY: -endAngle,
        hasSubPlinth: false,
        hasStairPodium: true,
      },
    ];

    return {
      floorChunks: chunks,
      dividerGeo: divG,
      bracketGeo: brkG,
      outerStrapGeo: strapG,
      bookendGeo: beG,
      bookGeo: bkG,
      bookPageGeo: pgG,
      bookBandGeo: bandG,
      treadGeo: trG,
      riserGeo: rsG,
      balusterGeo: balG,
      bridgeDeckGeo: brDeckG,
      bridgeCorbelGeo: brCorbelG,
      plinthBodyGeo: pBodyG,
      plinthCapGeo: pCapG,
      treads: treadList,
      risers: riserList,
      balusters: balList,
      dividers: divList,
      brackets: brkList,
      outerStraps: strapList,
      bookends: bookendList,
      books: bookList,
      bridges: bridgeList,
      landingEndpoints: endpoints,
    };
  }, []);

  const spineGroupRef = useRef<THREE.Group>(null);
  const ninthFloorPiersRef = useRef<THREE.Group>(null);
  const floorChunkRefs = useRef<Array<THREE.Group | null>>([]);
  const lastCulledFloorRef = useRef<number>(-999);
  const treadsRef = useRef<THREE.InstancedMesh>(null);
  const risersRef = useRef<THREE.InstancedMesh>(null);
  const balustersRef = useRef<THREE.InstancedMesh>(null);
  const dividersRef = useRef<THREE.InstancedMesh>(null);
  const bracketsRef = useRef<THREE.InstancedMesh>(null);
  const outerStrapsRef = useRef<THREE.InstancedMesh>(null);
  const bookendsRef = useRef<THREE.InstancedMesh>(null);
  const booksRef = useRef<THREE.InstancedMesh>(null);
  const bookPagesRef = useRef<THREE.InstancedMesh>(null);
  const bookBandsRef = useRef<THREE.InstancedMesh>(null);
  const bridgeDecksRef = useRef<THREE.InstancedMesh>(null);
  const bridgeCorbelsRef = useRef<THREE.InstancedMesh>(null);
  const plinthBodiesRef = useRef<THREE.InstancedMesh>(null);
  const plinthCapsRef = useRef<THREE.InstancedMesh>(null);

  const precomputed = useMemo(() => {
    const dummy = new THREE.Object3D();
    const palette = [
      new THREE.Color('#F0EDE5'),
      new THREE.Color('#E3DAC8'),
      new THREE.Color('#CBBFA8'),
      new THREE.Color('#78828A'),
      new THREE.Color('#5E7364'),
      new THREE.Color('#6B3438'),
      new THREE.Color('#8B6A4A'),
      new THREE.Color('#3C4B5C'),
    ];

    const toMatrix = (pos: [number, number, number], rotY: number, tiltZ = 0, scale?: [number, number, number]) => {
      dummy.position.set(...pos);
      dummy.rotation.set(0, rotY, tiltZ);
      if (scale) dummy.scale.set(...scale);
      else dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      return dummy.matrix.clone();
    };

    return {
      treads: treads.map((tr) => ({ floorIdx: tr.floorIdx, baseY: tr.baseY, mat: toMatrix(tr.pos, tr.rotY) })),
      risers: risers.map((rs) => ({ floorIdx: rs.floorIdx, baseY: rs.baseY, mat: toMatrix(rs.pos, rs.rotY) })),
      balusters: balusters.map((b) => ({ floorIdx: b.floorIdx, baseY: b.baseY, mat: toMatrix(b.pos, b.rotY) })),
      dividers: dividers.map((d) => ({ floorIdx: d.floorIdx, mat: toMatrix(d.pos, d.rotY) })),
      brackets: brackets.map((b) => ({
        floorIdx: b.floorIdx,
        mat: toMatrix(b.pos, b.rotY, 0, [1, 1, b.scaleX]),
      })),
      outerStraps: outerStraps.map((s) => ({ floorIdx: s.floorIdx, mat: toMatrix(s.pos, s.rotY) })),
      bookends: bookends.map((be) => ({ floorIdx: be.floorIdx, mat: toMatrix(be.pos, be.rotY) })),
      books: books.map((bk) => ({
        floorIdx: bk.floorIdx,
        posY: bk.pos[1],
        mat: toMatrix(bk.pos, bk.rotY, bk.tiltZ, bk.scale),
        color: palette[bk.colorIdx],
      })),
      bridges: bridges.map((br) => ({
        floorIdx: br.floorIdx,
        bridgeMat: toMatrix(br.bridgePos, br.rotY),
        plinthMat: toMatrix(br.plinthPos, br.rotY),
      })),
    };
  }, [treads, risers, balusters, dividers, brackets, outerStraps, bookends, books, bridges]);

  const applyFloorCulling = useMemo(() => {
    return (curFloor: number) => {
      if (spineGroupRef.current) {
        spineGroupRef.current.visible = curFloor < 9;
      }
      if (curFloor >= 9) return;

      floorChunkRefs.current.forEach((grp, f) => {
        if (!grp) return;
        grp.visible =
          curFloor === 0
            ? f === 0
            : curFloor === 1
            ? f === 1 || f === 2
            : f >= curFloor - 1 && f <= curFloor + 1;
      });

      const keepDetail = (item: { floorIdx: number }) =>
        curFloor === 0
          ? item.floorIdx === 0
          : item.floorIdx >= curFloor && item.floorIdx <= curFloor + 1;
      const keepStair = (item: { floorIdx: number; baseY: number }) =>
        curFloor === 0
          ? item.floorIdx === 0 && item.baseY <= FH * 0.93 - 0.14
          : curFloor === 1
          ? item.floorIdx === 1
          : item.floorIdx >= curFloor - 1 && item.floorIdx <= curFloor + 1;

      const filterSimple = <T extends { floorIdx: number; mat: THREE.Matrix4 }>(
        mesh: THREE.InstancedMesh | null,
        items: T[],
        pred: (item: T) => boolean
      ) => {
        if (!mesh) return;
        let idx = 0;
        for (let i = 0; i < items.length; i++) {
          if (pred(items[i])) {
            mesh.setMatrixAt(idx++, items[i].mat);
          }
        }
        mesh.count = idx;
        mesh.instanceMatrix.needsUpdate = true;
      };

      filterSimple(treadsRef.current, precomputed.treads, keepStair);
      filterSimple(risersRef.current, precomputed.risers, keepStair);
      filterSimple(balustersRef.current, precomputed.balusters, keepStair);
      filterSimple(dividersRef.current, precomputed.dividers, keepDetail);
      filterSimple(bracketsRef.current, precomputed.brackets, keepDetail);
      filterSimple(outerStrapsRef.current, precomputed.outerStraps, keepDetail);
      filterSimple(bookendsRef.current, precomputed.bookends, keepDetail);

      if (booksRef.current && bookPagesRef.current && bookBandsRef.current) {
        let idx = 0;
        let bandIdx = 0;
        for (let i = 0; i < precomputed.books.length; i++) {
          const bk = precomputed.books[i];
          if (keepDetail(bk)) {
            booksRef.current.setMatrixAt(idx, bk.mat);
            booksRef.current.setColorAt(idx, bk.color);
            bookPagesRef.current.setMatrixAt(idx, bk.mat);
            // Apply antique bronze-gold spine hubs on ~55% of books
            if ((i + bk.floorIdx) % 9 < 5) {
              bookBandsRef.current.setMatrixAt(bandIdx++, bk.mat);
            }
            idx++;
          }
        }
        booksRef.current.count = idx;
        bookPagesRef.current.count = idx;
        bookBandsRef.current.count = bandIdx;
        booksRef.current.instanceMatrix.needsUpdate = true;
        bookPagesRef.current.instanceMatrix.needsUpdate = true;
        bookBandsRef.current.instanceMatrix.needsUpdate = true;
        if (booksRef.current.instanceColor) {
          booksRef.current.instanceColor.needsUpdate = true;
        }
      }

      if (
        bridgeDecksRef.current &&
        bridgeCorbelsRef.current &&
        plinthBodiesRef.current &&
        plinthCapsRef.current
      ) {
        let idx = 0;
        for (let i = 0; i < precomputed.bridges.length; i++) {
          const br = precomputed.bridges[i];
          if (keepDetail(br)) {
            bridgeDecksRef.current.setMatrixAt(idx, br.bridgeMat);
            bridgeCorbelsRef.current.setMatrixAt(idx, br.bridgeMat);
            plinthBodiesRef.current.setMatrixAt(idx, br.plinthMat);
            plinthCapsRef.current.setMatrixAt(idx, br.plinthMat);
            idx++;
          }
        }
        bridgeDecksRef.current.count = idx;
        bridgeCorbelsRef.current.count = idx;
        plinthBodiesRef.current.count = idx;
        plinthCapsRef.current.count = idx;
        bridgeDecksRef.current.instanceMatrix.needsUpdate = true;
        bridgeCorbelsRef.current.instanceMatrix.needsUpdate = true;
        plinthBodiesRef.current.instanceMatrix.needsUpdate = true;
        plinthCapsRef.current.instanceMatrix.needsUpdate = true;
      }
    };
  }, [precomputed]);

  useEffect(() => {
    const curFloor = cameraTelemetry.currentFloorIndex;
    lastCulledFloorRef.current = curFloor;
    applyFloorCulling(curFloor);
  }, [applyFloorCulling]);

  useFrame(() => {
    const curFloor = cameraTelemetry.currentFloorIndex;
    if (ninthFloorPiersRef.current) {
      ninthFloorPiersRef.current.visible = curFloor === 8;
    }
    if (lastCulledFloorRef.current !== curFloor) {
      lastCulledFloorRef.current = curFloor;
      applyFloorCulling(curFloor);
    }
  });

  return (
    <>
    <group ref={spineGroupRef}>
      {/* Per-Floor Chunked Helical Oak Bookcase + Travertine Kickplate + Cove Wash + Staircase + Handrail */}
      {floorChunks.map((chunk, fIdx) => (
        <group
          key={`floor-chunk-${chunk.floorIdx}`}
          ref={(el) => {
            floorChunkRefs.current[fIdx] = el;
          }}
        >
          <mesh geometry={chunk.backWallGeo} castShadow receiveShadow>
            <meshStandardMaterial
              map={pbr.oakAlbedo}
              normalMap={pbr.oakNormal}
              normalScale={oakNormalScale}
              roughnessMap={pbr.oakRoughness}
              color="#B89E80"
              roughness={0.86}
              metalness={0.02}
              envMapIntensity={0.40}
            />
          </mesh>
          <mesh geometry={chunk.oakTrimGeo} castShadow receiveShadow>
            <meshStandardMaterial
              map={pbr.oakAlbedo}
              normalMap={pbr.oakNormal}
              normalScale={oakNormalScale}
              roughnessMap={pbr.oakRoughness}
              color="#E0CAAA"
              roughness={0.78}
              metalness={0.03}
              envMapIntensity={0.60}
            />
          </mesh>
          <mesh geometry={chunk.stoneKickGeo} receiveShadow>
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal}
              normalScale={travNormalScale}
              roughnessMap={pbr.travertineRoughness}
              color="#DED7C8"
              roughness={1.0}
              metalness={0.0}
            />
          </mesh>
          <mesh geometry={chunk.coveGeo}>
            <meshStandardMaterial
              color="#F2C98A"
              emissive="#FFAD4D"
              emissiveIntensity={0.88}
              roughness={0.84}
            />
          </mesh>
          <mesh geometry={chunk.stairTravGeo} castShadow receiveShadow>
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal}
              normalScale={travNormalScale}
              roughnessMap={pbr.travertineRoughness}
              roughness={1.0}
              metalness={0.0}
            />
          </mesh>
          <mesh geometry={chunk.handrailGeo} castShadow receiveShadow>
            <meshStandardMaterial
              color={VISUAL_TOKENS.colors.brushedBrass}
              normalMap={pbr.brassNormal}
              normalScale={brassNormalScale}
              roughnessMap={pbr.brassRoughness}
              roughness={1.0}
              metalness={brassMetalness}
            />
          </mesh>
        </group>
      ))}

      {/* Grounded 1F Start, 2F Plaza Start & 10F Termination Stepped Travertine Bookcase End-Pilasters + Stair Landing Podiums */}
      {landingEndpoints.map((ep, idx) => (
        <group key={`landing-${idx}`}>
          {/* Stepped Honed Travertine Bookcase End-Pilaster & Plinth Cap */}
          <group position={ep.bookcasePos} rotation={[0, ep.rotY, 0]}>
            {ep.hasSubPlinth && (
              <>
                <mesh position={[0.04, -0.35, 0]} castShadow receiveShadow>
                  <boxGeometry args={[1.48, 0.70, 0.56]} />
                  <meshStandardMaterial
                    map={pbr.travertineAlbedo}
                    normalMap={pbr.travertineNormal}
                    normalScale={travNormalScale}
                    roughnessMap={pbr.travertineRoughness}
                    roughness={1.0}
                  />
                </mesh>
                <mesh position={[0.04, -1.025, 0]} castShadow receiveShadow>
                  <boxGeometry args={[1.64, 0.65, 0.72]} />
                  <meshStandardMaterial
                    map={pbr.travertineAlbedo}
                    normalMap={pbr.travertineNormal}
                    normalScale={travNormalScale}
                    roughnessMap={pbr.travertineRoughness}
                    roughness={1.0}
                  />
                </mesh>
              </>
            )}
            <mesh position={[0.04, 0.11, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.38, 0.22, 0.44]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                roughness={1.0}
              />
            </mesh>
            <mesh position={[0.04, 1.96, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.18, 3.52, 0.30]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                roughness={1.0}
              />
            </mesh>
            <mesh position={[0.04, 3.80, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.34, 0.18, 0.42]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                roughness={1.0}
              />
            </mesh>
            <mesh position={[0.04, 3.91, 0]} receiveShadow>
              <boxGeometry args={[1.28, 0.04, 0.38]} />
              <meshStandardMaterial
                color={VISUAL_TOKENS.colors.brushedBrass}
                normalMap={pbr.brassNormal}
                normalScale={brassNormalScale}
                roughnessMap={pbr.brassRoughness}
                roughness={1.0}
                metalness={brassMetalness}
              />
            </mesh>
          </group>

          {/* Stepped Curved Travertine Stair Landing Podium & Terminal Brass Newel */}
          {ep.hasStairPodium && (
            <>
              <group position={ep.stairPos} rotation={[0, ep.rotY, 0]}>
                {ep.hasSubPlinth && (
                  <>
                    <mesh position={[0, -0.30, 0]} castShadow receiveShadow>
                      <cylinderGeometry args={[1.28, 1.38, 0.42, 32]} />
                      <meshStandardMaterial
                        map={pbr.travertineAlbedo}
                        normalMap={pbr.travertineNormal}
                        normalScale={travNormalScale}
                        roughnessMap={pbr.travertineRoughness}
                        roughness={1.0}
                      />
                    </mesh>
                    <mesh position={[0, -0.72, 0]} castShadow receiveShadow>
                      <cylinderGeometry args={[1.42, 1.54, 0.46, 32]} />
                      <meshStandardMaterial
                        map={pbr.travertineAlbedo}
                        normalMap={pbr.travertineNormal}
                        normalScale={travNormalScale}
                        roughnessMap={pbr.travertineRoughness}
                        roughness={1.0}
                      />
                    </mesh>
                  </>
                )}
                <mesh position={[0, -0.02, 0]} castShadow receiveShadow>
                  <cylinderGeometry args={[1.18, 1.28, 0.18, 32]} />
                  <meshStandardMaterial
                    map={pbr.travertineAlbedo}
                    normalMap={pbr.travertineNormal}
                    normalScale={travNormalScale}
                    roughnessMap={pbr.travertineRoughness}
                    roughness={1.0}
                  />
                </mesh>
                <mesh position={[0, 0.10, 0]} castShadow receiveShadow>
                  <cylinderGeometry args={[0.96, 1.04, 0.12, 32]} />
                  <meshStandardMaterial
                    map={pbr.travertineAlbedo}
                    normalMap={pbr.travertineNormal}
                    normalScale={travNormalScale}
                    roughnessMap={pbr.travertineRoughness}
                    roughness={1.0}
                  />
                </mesh>
              </group>
              <mesh position={ep.newelPos} receiveShadow>
                <cylinderGeometry args={[0.045, 0.058, 1.04, 24]} />
                <meshStandardMaterial
                  color={VISUAL_TOKENS.colors.brushedBrass}
                  normalMap={pbr.brassNormal}
                  normalScale={brassNormalScale}
                  roughnessMap={pbr.brassRoughness}
                  roughness={1.0}
                  metalness={brassMetalness}
                />
              </mesh>
            </>
          )}
        </group>
      ))}

      {/* 2F Stairwell Entry Honed Travertine Curb & Brushed-Brass Terminal Newel Post (closes stair handrail termination) */}
      <group
        position={[
          Math.cos(-0.12) * (VISUAL_TOKENS.spiral.stairRadius - 0.64),
          FH,
          Math.sin(-0.12) * (VISUAL_TOKENS.spiral.stairRadius - 0.64),
        ]}
      >
        <mesh position={[0, -0.02, 0]} castShadow receiveShadow>
          <cylinderGeometry args={[0.11, 0.14, 0.24, 24]} />
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal}
            normalScale={travNormalScale}
            roughnessMap={pbr.travertineRoughness}
            color="#E8E1D3"
            roughness={1.0}
          />
        </mesh>
        <mesh position={[0, 0.56, 0]} receiveShadow>
          <cylinderGeometry args={[0.044, 0.056, 0.96, 20]} />
          <meshStandardMaterial
            color={VISUAL_TOKENS.colors.brushedBrass}
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={1.0}
            metalness={brassMetalness}
          />
        </mesh>
        <mesh position={[0, 1.07, 0]}>
          <sphereGeometry args={[0.062, 16, 12]} />
          <meshStandardMaterial
            color={VISUAL_TOKENS.colors.brushedBrass}
            roughnessMap={pbr.brassRoughness}
            roughness={0.28}
            metalness={brassMetalness}
          />
        </mesh>
      </group>

      {/* Mortised Vertical Chamfered Oak Bay Dividers (extending +0.08m proud on outer face) */}
      <instancedMesh
        ref={dividersRef}
        args={[dividerGeo, undefined, dividers.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          map={pbr.oakAlbedo}
          normalMap={pbr.oakNormal}
          normalScale={oakNormalScale}
          roughnessMap={pbr.oakRoughness}
          color="#D5BC9B"
          roughness={0.96}
          metalness={0.03}
        />
      </instancedMesh>

      {/* Brushed Brass Inner Structural Angle Brackets on Dividers (satin roughness prevents glare sparkles) */}
      <instancedMesh
        ref={bracketsRef}
        args={[bracketGeo, undefined, brackets.length]}
        receiveShadow
      >
        <meshStandardMaterial
          color="#A88B52"
          roughness={0.48}
          metalness={0.80}
        />
      </instancedMesh>

      {/* Brushed Brass Outer Vertical Pilaster Strap Brackets */}
      <instancedMesh
        ref={outerStrapsRef}
        args={[outerStrapGeo, undefined, outerStraps.length]}
        receiveShadow
      >
        <meshStandardMaterial
          color="#A88B52"
          roughness={0.48}
          metalness={0.80}
        />
      </instancedMesh>

      {/* Sleek L-Shaped Brushed-Brass Bookends Anchoring Open Book Runs */}
      <instancedMesh
        ref={bookendsRef}
        args={[bookendGeo, undefined, bookends.length]}
        receiveShadow
      >
        <meshStandardMaterial
          color="#9D7E42"
          roughness={0.50}
          metalness={0.78}
        />
      </instancedMesh>

      {/* ~7,200 Tightly Clustered Museum Books Across 3 Tiers (Linen Cloth Micro-Detail + Cream Pages + Varied Brass Hubs) */}
      <instancedMesh
        ref={booksRef}
        args={[bookGeo, undefined, books.length]}
        receiveShadow
      >
        <meshStandardMaterial
          normalMap={pbr.plasterNormal}
          normalScale={new THREE.Vector2(0.32, 0.32)}
          roughnessMap={pbr.plasterRoughness}
          roughness={0.72}
          metalness={0.02}
        />
      </instancedMesh>
      <instancedMesh
        ref={bookPagesRef}
        args={[bookPageGeo, undefined, books.length]}
        receiveShadow
      >
        <meshStandardMaterial color="#F4EFE4" roughness={0.9} metalness={0.0} />
      </instancedMesh>
      <instancedMesh
        ref={bookBandsRef}
        args={[bookBandGeo, undefined, books.length]}
      >
        <meshStandardMaterial
          color="#B89652"
          roughness={0.34}
          metalness={brassMetalness}
        />
      </instancedMesh>

      <instancedMesh
        ref={treadsRef}
        args={[treadGeo, undefined, treads.length]}
        receiveShadow
      >
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={travNormalScale}
          roughnessMap={pbr.travertineRoughness}
          roughness={1.0}
          metalness={0.0}
        />
      </instancedMesh>
      <instancedMesh
        ref={risersRef}
        args={[riserGeo, undefined, risers.length]}
        receiveShadow
      >
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={travNormalScale}
          roughnessMap={pbr.travertineRoughness}
          roughness={1.0}
          metalness={0.0}
        />
      </instancedMesh>

      <instancedMesh
        ref={balustersRef}
        args={[balusterGeo, undefined, balusters.length]}
        receiveShadow
      >
        <meshStandardMaterial
          color={VISUAL_TOKENS.colors.brushedBrass}
          normalMap={pbr.brassNormal}
          normalScale={brassNormalScale}
          roughnessMap={pbr.brassRoughness}
          roughness={1.0}
          metalness={brassMetalness}
        />
      </instancedMesh>

      {/* 27 Cantilevered Honed Travertine Bridges + Stepped Travertine Corbels + Chamfered Brass Struts + Plinths */}
      <instancedMesh
        ref={bridgeDecksRef}
        args={[bridgeDeckGeo, undefined, bridges.length]}
        castShadow
        receiveShadow
      >
        <meshStandardMaterial
          normalMap={pbr.travertineNormal}
          normalScale={travNormalScale}
          roughnessMap={pbr.travertineRoughness}
          color="#EAE8E2"
          roughness={0.94}
          metalness={0.0}
          envMapIntensity={0.48}
        />
      </instancedMesh>
      <instancedMesh
        ref={bridgeCorbelsRef}
        args={[bridgeCorbelGeo, undefined, bridges.length]}
        receiveShadow
      >
        <meshStandardMaterial
          normalMap={pbr.travertineNormal}
          normalScale={travNormalScale}
          roughnessMap={pbr.travertineRoughness}
          color="#E2DFD9"
          roughness={0.94}
          metalness={0.0}
          envMapIntensity={0.48}
        />
      </instancedMesh>
      <instancedMesh
        ref={plinthBodiesRef}
        args={[plinthBodyGeo, undefined, bridges.length]}
        receiveShadow
      >
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={new THREE.Vector2(0.78, 0.78)}
          roughnessMap={pbr.travertineRoughness}
          color="#ECE5D8"
          roughness={0.94}
          metalness={0.0}
        />
      </instancedMesh>
      <instancedMesh
        ref={plinthCapsRef}
        args={[plinthCapGeo, undefined, bridges.length]}
        receiveShadow
      >
        <meshStandardMaterial
          color={VISUAL_TOKENS.colors.brushedBrass}
          normalMap={pbr.brassNormal}
          normalScale={brassNormalScale}
          roughnessMap={pbr.brassRoughness}
          roughness={1.0}
          metalness={brassMetalness}
        />
      </instancedMesh>

      {/* 9F-Only Tapered Honed-Travertine Piers Grounding 9F-A (-55 deg) & 9F-C (185 deg) — Strictly Hidden Below 9F (Zero 8F Intrusion!) */}
      <group ref={ninthFloorPiersRef} visible={false}>
        {(() => {
          const bay9A = BAYS.find((b) => b.id === '9F-A');
          if (!bay9A) return null;
          const rad = (bay9A.angleDeg * Math.PI) / 180;
          const bridgeY = getHelixDatumY(8, bay9A.angleDeg);
          const startR = 7.2;
          const endR = 13.2;
          const midR = (startR + endR) * 0.5;
          return (
            <group
              position={[Math.cos(rad) * midR, bridgeY - 0.14, Math.sin(rad) * midR]}
              rotation={[0, -rad, 0]}
            >
              {/* Clean beveled tapered honed-travertine radial bracket anchored flush into 9F outer ring (zero dangling stub) */}
              <mesh geometry={ninthPierBracketGeo} castShadow receiveShadow>
                <meshStandardMaterial
                  map={pbr.travertineAlbedo}
                  normalMap={pbr.travertineNormal}
                  normalScale={travNormalScale}
                  roughnessMap={pbr.travertineRoughness}
                  color="#E6DFD1"
                  roughness={0.92}
                  envMapIntensity={0.30}
                />
              </mesh>
              {/* Slim brushed-brass underside tension chord bar linking column collar to ring anchor */}
              <mesh position={[0.12, -0.285, 0]} rotation={[0, 0, 0.0286]}>
                <boxGeometry args={[5.58, 0.032, 0.12]} />
                <meshStandardMaterial
                  color={VISUAL_TOKENS.colors.brushedBrass}
                  normalMap={pbr.brassNormal}
                  normalScale={brassNormalScale}
                  roughnessMap={pbr.brassRoughness}
                  roughness={0.36}
                  metalness={0.86}
                />
              </mesh>
              {/* Brushed-brass anchor clamp collar wrapping 9F outer interferometer ring flush at x=+3.0, y=-0.13 */}
              <mesh position={[3.0, -0.13, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <cylinderGeometry args={[0.155, 0.155, 0.34, 18]} />
                <meshStandardMaterial
                  color={VISUAL_TOKENS.colors.brushedBrass}
                  normalMap={pbr.brassNormal}
                  normalScale={brassNormalScale}
                  roughnessMap={pbr.brassRoughness}
                  roughness={0.34}
                  metalness={0.88}
                />
              </mesh>
              {/* Refined tapered honed-travertine column with brushed-brass capital & collar bands */}
              <group position={[-3.0, 0, 0]}>
                <mesh geometry={ninthPierShaftGeo} position={[0, -0.44, 0]} castShadow receiveShadow>
                  <meshStandardMaterial
                    map={pbr.travertineAlbedo}
                    normalMap={pbr.travertineNormal}
                    normalScale={travNormalScale}
                    roughnessMap={pbr.travertineRoughness}
                    color="#E3DDD1"
                    roughness={0.92}
                    envMapIntensity={0.30}
                  />
                </mesh>
                {/* Brushed-brass echinus capital seated flush beneath plinth pad */}
                <mesh position={[0, -0.39, 0]}>
                  <cylinderGeometry args={[0.48, 0.31, 0.16, 24]} />
                  <meshStandardMaterial
                    color={VISUAL_TOKENS.colors.brushedBrass}
                    normalMap={pbr.brassNormal}
                    normalScale={brassNormalScale}
                    roughnessMap={pbr.brassRoughness}
                    roughness={0.36}
                    metalness={0.86}
                  />
                </mesh>
                <mesh position={[0, -0.49, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.285, 0.028, 10, 24]} />
                  <meshStandardMaterial
                    color={VISUAL_TOKENS.colors.brushedBrass}
                    roughnessMap={pbr.brassRoughness}
                    roughness={0.34}
                    metalness={0.86}
                  />
                </mesh>
                {/* Brushed-brass necking & mid-shaft collar bands */}
                <mesh position={[0, -0.78, 0]}>
                  <cylinderGeometry args={[0.252, 0.256, 0.075, 24]} />
                  <meshStandardMaterial
                    color={VISUAL_TOKENS.colors.brushedBrass}
                    roughnessMap={pbr.brassRoughness}
                    roughness={0.36}
                    metalness={0.86}
                  />
                </mesh>
                <mesh position={[0, -4.35, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[0.276, 0.022, 8, 24]} />
                  <meshStandardMaterial
                    color={VISUAL_TOKENS.colors.brushedBrass}
                    roughnessMap={pbr.brassRoughness}
                    roughness={0.36}
                    metalness={0.86}
                  />
                </mesh>
              </group>
            </group>
          );
        })()}
        {(() => {
          const bay9C = BAYS.find((b) => b.id === '9F-C');
          if (!bay9C) return null;
          const rad = (bay9C.angleDeg * Math.PI) / 180;
          const bridgeY = getHelixDatumY(8, bay9C.angleDeg);
          return (
            <group position={[Math.cos(rad) * 7.2, bridgeY - 0.14, Math.sin(rad) * 7.2]}>
              <mesh geometry={ninthPierShaftGeo} position={[0, -0.44, 0]} castShadow receiveShadow>
                <meshStandardMaterial
                  map={pbr.travertineAlbedo}
                  normalMap={pbr.travertineNormal}
                  normalScale={travNormalScale}
                  roughnessMap={pbr.travertineRoughness}
                  color="#E3DDD1"
                  roughness={0.92}
                  envMapIntensity={0.30}
                />
              </mesh>
              <mesh position={[0, -0.39, 0]}>
                <cylinderGeometry args={[0.48, 0.31, 0.16, 24]} />
                <meshStandardMaterial
                  color={VISUAL_TOKENS.colors.brushedBrass}
                  normalMap={pbr.brassNormal}
                  normalScale={brassNormalScale}
                  roughnessMap={pbr.brassRoughness}
                  roughness={0.36}
                  metalness={0.86}
                />
              </mesh>
              <mesh position={[0, -0.49, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.285, 0.028, 10, 24]} />
                <meshStandardMaterial
                  color={VISUAL_TOKENS.colors.brushedBrass}
                  roughnessMap={pbr.brassRoughness}
                  roughness={0.34}
                  metalness={0.86}
                />
              </mesh>
              <mesh position={[0, -0.78, 0]}>
                <cylinderGeometry args={[0.252, 0.256, 0.075, 24]} />
                <meshStandardMaterial
                  color={VISUAL_TOKENS.colors.brushedBrass}
                  roughnessMap={pbr.brassRoughness}
                  roughness={0.36}
                  metalness={0.86}
                />
              </mesh>
              <mesh position={[0, -4.35, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.276, 0.022, 8, 24]} />
                <meshStandardMaterial
                  color={VISUAL_TOKENS.colors.brushedBrass}
                  roughnessMap={pbr.brassRoughness}
                  roughness={0.36}
                  metalness={0.86}
                />
              </mesh>
            </group>
          );
        })()}
      </group>

    </group>
    {/* 360 Curved Drifting Printed Pages (camera & 10F rotunda excluded) */}
    <CurvedDriftingPages maxHeight={SANCTUARY_Y + 4} />
    </>
  );
};
