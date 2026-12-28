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

const FH = SPIRAL_CONFIG.floorHeight; // 10.5m
const STEPS_PER_FLOOR = SPIRAL_CONFIG.stepsPerFloor; // 36
const STAIR_R = SPIRAL_CONFIG.stairRadius; // 4.8m
const STAIR_W = SPIRAL_CONFIG.stairWidth; // 1.56m
const RIBBON_R = SPIRAL_CONFIG.ribbonRadius; // 9.2m
const TREAD_TOP_OFF = SPIRAL_CONFIG.treadTopOffset; // 0.14m
const MAX_HELIX_FLOOR = SPIRAL_CONFIG.totalFloors - 2; // 18 (19F climbs 189.0m -> 199.5m)
const WINDOW_SIZE = 4; // [cur-1 .. cur+2] O(1) sliding window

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
 * Extrudes a closed clockwise 2D cross-section `[radialOffset, verticalOffset]`
 * along exactly ONE helical floor turn (0 -> 2*PI, rise = 10.5m).
 */
function buildSingleFloorProfileHelix(
  radius: number,
  yOffset: number,
  profilePts: Array<[number, number]>,
  segments = 72,
  uRepeat = 24,
  vMetersPerTile = 2.4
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
    const nR = -dy / len;
    const nY = dr / len;

    const v0 = accumPerim * invVMeters;
    accumPerim += len;
    const v1 = accumPerim * invVMeters;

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

interface FloorModuleAssets {
  backWallGeo: THREE.BufferGeometry;
  oakTrimGeo: THREE.BufferGeometry;
  stoneKickGeo: THREE.BufferGeometry;
  coveGeo: THREE.BufferGeometry;
  stairTravGeo: THREE.BufferGeometry;
  handrailGeo: THREE.BufferGeometry;
  landingPadGeo: THREE.BufferGeometry;
  landingCorbelGeo: THREE.BufferGeometry;
  treadGeo: THREE.BufferGeometry;
  riserGeo: THREE.BufferGeometry;
  balusterGeo: THREE.BufferGeometry;
  dividerGeo: THREE.BufferGeometry;
  bracketGeo: THREE.BufferGeometry;
  outerStrapGeo: THREE.BufferGeometry;
  bookendGeo: THREE.BufferGeometry;
  bookGeo: THREE.BufferGeometry;
  bookPageGeo: THREE.BufferGeometry;
  bookBandGeo: THREE.BufferGeometry;
  interactiveBookGeo: THREE.BufferGeometry;
  interactivePageGeo: THREE.BufferGeometry;
  treadMats: THREE.Matrix4[];
  riserMats: THREE.Matrix4[];
  balusterMats: THREE.Matrix4[];
  dividerMats: THREE.Matrix4[];
  bracketMats: THREE.Matrix4[];
  outerStrapMats: THREE.Matrix4[];
  bookendMats: THREE.Matrix4[];
  bookMats: THREE.Matrix4[];
  bookColors: THREE.Color[];
  bookBandMats: THREE.Matrix4[];
}

function buildFloorModuleAssets(): FloorModuleAssets {
  const segs = 72;
  const oakURepeat = 28;
  const stairURepeat = 24;
  const stoneKickURepeat = 36;

  // Bookcase curved helical profiles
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

  const backWallGeo = buildSingleFloorProfileHelix(
    RIBBON_R + 0.32,
    1.9,
    backWallProfile,
    segs,
    oakURepeat * 0.85,
    3.2
  );
  const toePlinth = buildSingleFloorProfileHelix(RIBBON_R, 0.0, toeProfile, segs, oakURepeat, 2.4);
  const shelfGeos = shelfOffsets.map((yOff) =>
    buildSingleFloorProfileHelix(RIBBON_R, yOff, shelfProfile, segs, oakURepeat, 2.4)
  );
  const cornice = buildSingleFloorProfileHelix(RIBBON_R, 3.68, corProfile, segs, oakURepeat, 2.4);
  const oakTrimGeo = mergeGeometries([toePlinth, ...shelfGeos, cornice])!;

  const stoneKickGeo = buildSingleFloorProfileHelix(
    RIBBON_R + 0.08,
    -0.14,
    stoneKickProfile,
    segs,
    stoneKickURepeat,
    1.6
  );

  const coveGeo = mergeGeometries(
    [1.22, 2.28, 3.34].map((yOff) =>
      buildSingleFloorProfileHelix(RIBBON_R, yOff, coveProfile, 56, 12, 1.0)
    )
  )!;

  const stSpine = buildSingleFloorProfileHelix(STAIR_R, 0.0, stSpineProfile, segs, stairURepeat, 1.6);
  const inStr = buildSingleFloorProfileHelix(
    STAIR_R - railHalfW,
    0.04,
    strProfile,
    segs,
    stairURepeat,
    1.6
  );
  const outStr = buildSingleFloorProfileHelix(
    STAIR_R + railHalfW,
    0.04,
    strProfile,
    segs,
    stairURepeat,
    1.6
  );
  const stairTravGeo = mergeGeometries([stSpine, inStr, outStr])!;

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

  // Monumental stone/oak landing pad bridging stairs (r = 5.45m) to bookcase (r = 8.78m) at theta = 0
  const padShape = new THREE.Shape();
  padShape.moveTo(5.45, -0.22);
  padShape.lineTo(8.84, -0.22);
  padShape.lineTo(8.84, 0.115);
  padShape.lineTo(8.81, 0.14);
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

  const corbShape = new THREE.Shape();
  corbShape.moveTo(5.45, -0.22);
  corbShape.lineTo(8.82, -0.22);
  corbShape.lineTo(8.82, -0.62);
  corbShape.lineTo(7.15, -0.38);
  corbShape.lineTo(5.45, -0.68);
  corbShape.closePath();
  const landingCorbelGeo = new THREE.ExtrudeGeometry(corbShape, {
    depth: 0.88,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  landingCorbelGeo.translate(0, 0, -0.44);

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

  // Chamfered stone riser sealing gap beneath each tread to the previous step
  const riserGeo = new THREE.BoxGeometry(STAIR_W - 0.08, 0.28, 0.08);
  riserGeo.translate(0, -0.18, -0.38);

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
  const balusterGeo = new THREE.LatheGeometry(balPts, 14);

  // Chamfered vertical oak divider
  const divShape = new THREE.Shape();
  divShape.moveTo(-0.46, -1.92);
  divShape.lineTo(0.42, -1.92);
  divShape.lineTo(0.46, -1.78);
  divShape.lineTo(0.46, 1.66);
  divShape.lineTo(0.40, 1.74);
  divShape.lineTo(-0.46, 1.74);
  divShape.closePath();
  const dividerGeo = new THREE.ExtrudeGeometry(divShape, {
    depth: 0.064,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  dividerGeo.center();
  const divUv = dividerGeo.attributes.uv;
  for (let i = 0; i < divUv.count; i++) {
    divUv.setXY(i, divUv.getY(i) * 0.42, divUv.getX(i) * 0.42);
  }
  divUv.needsUpdate = true;

  // Curved brushed-brass corbel shelf bracket
  const brkShape = new THREE.Shape();
  brkShape.moveTo(0.0, 0.0);
  brkShape.lineTo(0.19, 0.0);
  brkShape.lineTo(0.19, -0.026);
  brkShape.lineTo(0.155, -0.026);
  brkShape.absarc(0.155, -0.155, 0.129, Math.PI * 0.5, Math.PI, false);
  brkShape.lineTo(0.026, -0.19);
  brkShape.lineTo(0.0, -0.19);
  brkShape.closePath();
  const bracketGeo = new THREE.ExtrudeGeometry(brkShape, {
    depth: 0.068,
    curveSegments: 12,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  bracketGeo.translate(0, 0, -0.034);
  bracketGeo.rotateY(-Math.PI / 2);

  // Outer brass pilaster strap bracket
  const strapShape = new THREE.Shape();
  strapShape.moveTo(-0.024, -0.44);
  strapShape.lineTo(0.024, -0.44);
  strapShape.lineTo(0.024, 0.44);
  strapShape.lineTo(-0.024, 0.44);
  strapShape.closePath();
  const outerStrapGeo = new THREE.ExtrudeGeometry(strapShape, {
    depth: 0.052,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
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

  // Rounded-spine hardcover museum book
  const bkShape = new THREE.Shape();
  const bhw = 0.043;
  const bhd = 0.172;
  bkShape.moveTo(-bhw, -bhd);
  bkShape.lineTo(bhw, -bhd);
  bkShape.lineTo(bhw, bhd * 0.72);
  bkShape.quadraticCurveTo(bhw * 0.88, bhd, 0, bhd * 1.16);
  bkShape.quadraticCurveTo(-bhw * 0.88, bhd, -bhw, bhd * 0.72);
  bkShape.closePath();
  const bookGeo = new THREE.ExtrudeGeometry(bkShape, {
    depth: 0.48,
    curveSegments: 3,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.005,
    bevelSegments: 1,
  });
  bookGeo.rotateX(-Math.PI / 2);
  bookGeo.center();

  const bookPageGeo = new THREE.BoxGeometry(0.066, 0.436, 0.308);
  bookPageGeo.translate(0, 0, 0.014);

  const bTop = new THREE.BoxGeometry(0.036, 0.006, 0.010);
  bTop.translate(0, 0.148, -0.194);
  const bMid = new THREE.BoxGeometry(0.038, 0.012, 0.010);
  bMid.translate(0, 0.024, -0.195);
  const bBot = new THREE.BoxGeometry(0.036, 0.006, 0.010);
  bBot.translate(0, -0.138, -0.194);
  const bookBandGeo = mergeGeometries([bTop, bMid, bBot]) ?? bTop;

  // Slightly larger hero interactive literary folio book
  const interactiveBookGeo = bookGeo.clone();
  interactiveBookGeo.scale(1.42, 1.18, 1.18);
  const interactivePageGeo = bookPageGeo.clone();
  interactivePageGeo.scale(1.38, 1.15, 1.15);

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

  // 32 vertical oak dividers + paired brass corbels + outer brass straps
  const divCount = 32;
  const divR = RIBBON_R + 0.02;
  const brkR = RIBBON_R - 0.30;
  const dividerHalfThick = 0.041;
  const bracketShelfUndersides = [1.182, 2.242, 3.302];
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
    dividerMats.push(toMat(cosA * divR, baseY + 1.83, sinA * divR, -angle));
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
    const strapR = RIBBON_R + 0.455;
    outerStrapMats.push(toMat(cosA * strapR, baseY + 3.16, sinA * strapR, -angle));
    outerStrapMats.push(toMat(cosA * strapR, baseY + 0.68, sinA * strapR, -angle));
  }

  // Curated cloth/linen book spine palette (~700 books per floor)
  const palette = [
    new THREE.Color('#F0EDE5'),
    new THREE.Color('#E3DAC8'),
    new THREE.Color('#CBBFA8'),
    new THREE.Color('#78828A'),
    new THREE.Color('#5E7364'),
    new THREE.Color('#6B3438'),
    new THREE.Color('#8B6A4A'),
    new THREE.Color('#3C4B5C'),
    new THREE.Color('#9A6B52'),
  ];
  const shelfTops = [0.198, 1.258, 2.318];
  const baseBookHeight = 0.48;
  const baseBookThick = 0.084;
  const totalArcLen = Math.PI * 2 * (RIBBON_R - 0.14);
  const avgBayArc = totalArcLen / divCount; // ~1.78m per bay

  const bookMats: THREE.Matrix4[] = [];
  const bookColors: THREE.Color[] = [];
  const bookBandMats: THREE.Matrix4[] = [];
  const bookendMats: THREE.Matrix4[] = [];

  for (let row = 0; row < 3; row++) {
    const shelfTop = shelfTops[row];
    for (let bay = 0; bay < divCount; bay++) {
      // Leave graceful open breathing space around the 4 interactive book angles on middle shelf
      const bayT0 = bay / divCount;
      const bayT1 = (bay + 1) / divCount;
      const isReadingBreak = (bay + row * 2) % 3 === 1;
      const runCount = isReadingBreak ? 6 + ((bay + row) % 3) : 8 + ((bay * 5 + row * 7) % 6);
      const startFromRight = (bay + row) % 3 === 0;
      let cursorOffset = 0.19;

      for (let k = 0; k < runCount; k++) {
        const tScale = 0.60 + (((bay * 17 + k * 13 + row * 11) % 9) * 0.072);
        const actualThick = baseBookThick * tScale;
        const hScale = 0.74 + (((bay * 19 + k * 23 + row * 5) % 10) * 0.052);
        const dScale = 0.85 + (((bay * 11 + k * 7 + row * 3) % 5) * 0.055);
        const prelimCenter = cursorOffset + actualThick * 0.5;
        if (prelimCenter > avgBayArc - 0.21) break;

        const isLastLean = k === runCount - 1 && (bay + row) % 3 === 1 && prelimCenter < avgBayArc - 0.34;
        const lean = isLastLean ? (startFromRight ? 0.11 : -0.11) : 0;
        const centerArc = prelimCenter + (isLastLean ? 0.032 : 0);
        const fracInBay = startFromRight ? 1 - centerArc / avgBayArc : centerArc / avgBayArc;
        const t = bayT0 + (bayT1 - bayT0) * fracInBay;
        const angle = t * Math.PI * 2;
        const baseY = t * FH;
        const y = baseY + shelfTop + baseBookHeight * hScale * 0.5 - 0.004;
        const r = RIBBON_R - 0.14 + (((bay + k) % 4) - 1.5) * 0.02;

        const mat = toMat(
          Math.cos(angle) * r,
          y,
          Math.sin(angle) * r,
          -angle + Math.PI * 0.5,
          lean,
          tScale,
          hScale,
          dScale
        );
        bookMats.push(mat);
        bookColors.push(palette[(bay * 3 + k * 5 + row * 2) % palette.length]);
        if ((bay + k + row) % 5 < 3) {
          bookBandMats.push(mat);
        }
        cursorOffset += actualThick + 0.006;
      }

      const endCursor = cursorOffset + 0.02;
      if (endCursor < avgBayArc - 0.18) {
        const beFrac = startFromRight ? 1 - endCursor / avgBayArc : endCursor / avgBayArc;
        const beT = bayT0 + (bayT1 - bayT0) * beFrac;
        const beAngle = beT * Math.PI * 2;
        const beBaseY = beT * FH;
        const beR = RIBBON_R - 0.14;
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
    stoneKickGeo,
    coveGeo,
    stairTravGeo,
    handrailGeo,
    landingPadGeo,
    landingCorbelGeo,
    treadGeo,
    riserGeo,
    balusterGeo,
    dividerGeo,
    bracketGeo,
    outerStrapGeo,
    bookendGeo,
    bookGeo,
    bookPageGeo,
    bookBandGeo,
    interactiveBookGeo,
    interactivePageGeo,
    treadMats,
    riserMats,
    balusterMats,
    dividerMats,
    bracketMats,
    outerStrapMats,
    bookendMats,
    bookMats,
    bookColors,
    bookBandMats,
  };
}

interface FloorSlotProps {
  assets: FloorModuleAssets;
  pbr: ReturnType<typeof getProceduralPBRSuite>;
  oakNormalScale: THREE.Vector2;
  travNormalScale: THREE.Vector2;
  brassNormalScale: THREE.Vector2;
  linenNormalScale: THREE.Vector2;
  slotRef: (el: THREE.Group | null) => void;
}

const StaticFloorModule: React.FC<FloorSlotProps> = React.memo(
  ({ assets, pbr, oakNormalScale, travNormalScale, brassNormalScale, linenNormalScale, slotRef }) => {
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

    useEffect(() => {
      const populate = (mesh: THREE.InstancedMesh | null, mats: THREE.Matrix4[]) => {
        if (!mesh) return;
        for (let i = 0; i < mats.length; i++) {
          mesh.setMatrixAt(i, mats[i]);
        }
        mesh.count = mats.length;
        mesh.instanceMatrix.needsUpdate = true;
      };
      populate(treadsRef.current, assets.treadMats);
      populate(risersRef.current, assets.riserMats);
      populate(balustersRef.current, assets.balusterMats);
      populate(dividersRef.current, assets.dividerMats);
      populate(bracketsRef.current, assets.bracketMats);
      populate(outerStrapsRef.current, assets.outerStrapMats);
      populate(bookendsRef.current, assets.bookendMats);
      populate(booksRef.current, assets.bookMats);
      populate(bookPagesRef.current, assets.bookMats);
      populate(bookBandsRef.current, assets.bookBandMats);

      if (booksRef.current) {
        for (let i = 0; i < assets.bookColors.length; i++) {
          booksRef.current.setColorAt(i, assets.bookColors[i]);
        }
        if (booksRef.current.instanceColor) {
          booksRef.current.instanceColor.needsUpdate = true;
        }
      }
    }, [assets]);

    return (
      <group ref={slotRef}>
        {/* Curved Light-Oak 3-Tier Bookcase */}
        <mesh geometry={assets.backWallGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={pbr.oakAlbedo}
            normalMap={pbr.oakNormal}
            normalScale={oakNormalScale}
            roughnessMap={pbr.oakRoughness}
            color="#B89E80"
            roughness={0.86}
            metalness={0.02}
            envMapIntensity={0.4}
          />
        </mesh>
        <mesh geometry={assets.oakTrimGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={pbr.oakAlbedo}
            normalMap={pbr.oakNormal}
            normalScale={oakNormalScale}
            roughnessMap={pbr.oakRoughness}
            color="#E0CAAA"
            roughness={0.78}
            metalness={0.03}
            envMapIntensity={0.6}
          />
        </mesh>
        <mesh geometry={assets.stoneKickGeo} receiveShadow>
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

        {/* Non-blooming warm cove light strip (emissiveIntensity <= 0.85) */}
        <mesh geometry={assets.coveGeo}>
          <meshStandardMaterial
            color="#F2C98A"
            emissive="#FFAD4D"
            emissiveIntensity={0.78}
            roughness={0.84}
          />
        </mesh>

        {/* Helical Travertine Stair Spine & Stringers */}
        <mesh geometry={assets.stairTravGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal}
            normalScale={travNormalScale}
            roughnessMap={pbr.travertineRoughness}
            roughness={1.0}
            metalness={0.0}
          />
        </mesh>

        {/* Brushed-Brass Inner & Outer Handrails */}
        <mesh geometry={assets.handrailGeo} castShadow receiveShadow>
          <meshStandardMaterial
            color="#C6A96C"
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={0.95}
            metalness={0.82}
          />
        </mesh>

        {/* Floor-start Stone/Oak Landing Pad bridging Stairs -> Bookcase */}
        <mesh geometry={assets.landingPadGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal}
            normalScale={travNormalScale}
            roughnessMap={pbr.travertineRoughness}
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
            color="#DFD7C8"
            roughness={0.95}
            metalness={0.0}
          />
        </mesh>
        <mesh position={[7.14, 0.142, 0.77]} receiveShadow>
          <boxGeometry args={[3.34, 0.018, 0.036]} />
          <meshStandardMaterial color="#B89652" roughness={0.38} metalness={0.82} />
        </mesh>
        <mesh position={[7.14, 0.142, -0.77]} receiveShadow>
          <boxGeometry args={[3.34, 0.018, 0.036]} />
          <meshStandardMaterial color="#B89652" roughness={0.38} metalness={0.82} />
        </mesh>

        {/* Instanced Architectural Components */}
        <instancedMesh ref={treadsRef} args={[assets.treadGeo, undefined, assets.treadMats.length]} castShadow receiveShadow>
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal}
            normalScale={travNormalScale}
            roughnessMap={pbr.travertineRoughness}
            color="#F0EBE0"
            roughness={0.98}
            metalness={0.0}
          />
        </instancedMesh>
        <instancedMesh ref={risersRef} args={[assets.riserGeo, undefined, assets.riserMats.length]} receiveShadow>
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal}
            normalScale={travNormalScale}
            roughnessMap={pbr.travertineRoughness}
            color="#E2DACB"
            roughness={1.0}
            metalness={0.0}
          />
        </instancedMesh>
        <instancedMesh ref={balustersRef} args={[assets.balusterGeo, undefined, assets.balusterMats.length]} receiveShadow>
          <meshStandardMaterial
            color="#C6A96C"
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={0.95}
            metalness={0.82}
          />
        </instancedMesh>
        <instancedMesh ref={dividersRef} args={[assets.dividerGeo, undefined, assets.dividerMats.length]} castShadow receiveShadow>
          <meshStandardMaterial
            map={pbr.oakAlbedo}
            normalMap={pbr.oakNormal}
            normalScale={oakNormalScale}
            roughnessMap={pbr.oakRoughness}
            color="#D5BC9B"
            roughness={0.94}
            metalness={0.03}
          />
        </instancedMesh>
        <instancedMesh ref={bracketsRef} args={[assets.bracketGeo, undefined, assets.bracketMats.length]} receiveShadow>
          <meshStandardMaterial color="#A88B52" roughness={0.46} metalness={0.8} />
        </instancedMesh>
        <instancedMesh ref={outerStrapsRef} args={[assets.outerStrapGeo, undefined, assets.outerStrapMats.length]} receiveShadow>
          <meshStandardMaterial color="#A88B52" roughness={0.46} metalness={0.8} />
        </instancedMesh>
        <instancedMesh ref={bookendsRef} args={[assets.bookendGeo, undefined, assets.bookendMats.length]} receiveShadow>
          <meshStandardMaterial color="#9D7E42" roughness={0.48} metalness={0.78} />
        </instancedMesh>
        <instancedMesh ref={booksRef} args={[assets.bookGeo, undefined, assets.bookMats.length]} receiveShadow>
          <meshStandardMaterial
            normalMap={pbr.plasterNormal}
            normalScale={linenNormalScale}
            roughnessMap={pbr.plasterRoughness}
            roughness={0.74}
            metalness={0.02}
          />
        </instancedMesh>
        <instancedMesh ref={bookPagesRef} args={[assets.bookPageGeo, undefined, assets.bookMats.length]} receiveShadow>
          <meshStandardMaterial color="#F4EFE4" roughness={0.9} metalness={0.0} />
        </instancedMesh>
        <instancedMesh ref={bookBandsRef} args={[assets.bookBandGeo, undefined, assets.bookBandMats.length]}>
          <meshStandardMaterial color="#B89652" roughness={0.34} metalness={0.82} />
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
  onHoverMove: (book: LiteraryBook, x: number, y: number) => void;
  onHoverOut: () => void;
}

const BOOK_SLOT_FRACS = [0.16, 0.36, 0.58, 0.78];

const InteractiveLiteraryBook: React.FC<InteractiveBookProps> = ({
  book,
  bookGeo,
  pageGeo,
  onHoverMove,
  onHoverOut,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const hoveredRef = useRef(false);
  const pullRef = useRef(0);

  const placement = useMemo(() => {
    const frac = BOOK_SLOT_FRACS[book.slotIndex % BOOK_SLOT_FRACS.length];
    const angle = getHelixAngleRad(frac);
    const y = book.floorIndex * FH + frac * FH + 1.258 + 0.29;
    const baseR = RIBBON_R - 0.34; // Pulled slightly proud so visitors notice & click easily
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
          color={book.spineColor}
          roughness={0.56}
          metalness={0.08}
        />
      </mesh>
      <mesh geometry={pageGeo} receiveShadow>
        <meshStandardMaterial color="#F7F1E2" roughness={0.9} metalness={0.0} />
      </mesh>
      {/* Brushed-brass spine crest plate & soft amber pip */}
      <mesh position={[0, 0.04, -0.228]}>
        <boxGeometry args={[0.058, 0.14, 0.012]} />
        <meshStandardMaterial color="#D4AF63" roughness={0.32} metalness={0.86} />
      </mesh>
      <mesh position={[0, 0.285, -0.18]}>
        <sphereGeometry args={[0.022, 10, 8]} />
        <meshStandardMaterial
          color="#FFD694"
          emissive="#FFAE4A"
          emissiveIntensity={0.82}
          roughness={0.4}
        />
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

      dummy.position.set(px, py, pz);
      dummy.rotation.set(
        Math.sin(t * s.tumble + s.phase) * 0.7,
        orbitAngle + Math.PI * 0.5,
        Math.cos(t * s.tumble * 0.82 + s.phase) * 0.5
      );
      dummy.scale.setScalar(0.75 + (i % 4) * 0.08);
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
  const assets = useMemo(() => buildFloorModuleAssets(), []);

  const oakNormalScale = useMemo(() => new THREE.Vector2(0.48, 0.48), []);
  const travNormalScale = useMemo(() => new THREE.Vector2(0.32, 0.32), []);
  const brassNormalScale = useMemo(() => new THREE.Vector2(0.35, 0.35), []);
  const linenNormalScale = useMemo(() => new THREE.Vector2(0.32, 0.32), []);

  const slotRefs = useRef<Array<THREE.Group | null>>([null, null, null, null]);
  const lastWindowStartRef = useRef<number>(-999);
  const baseCapRef = useRef<THREE.Group>(null);
  const topCapRef = useRef<THREE.Group>(null);
  const lastHoverRef = useRef<{ id: string; x: number; y: number } | null>(null);

  // Discrete floor index strictly for mounting interactive pull-out books (never updated per frame!)
  const [discreteFloor, setDiscreteFloor] = useState(() =>
    Math.min(SPIRAL_CONFIG.totalFloors - 1, Math.max(0, Math.floor(pilgrimTelemetry.progressFloors)))
  );

  useEffect(() => {
    let lastIdx = discreteFloor;
    const unsub = pilgrimTelemetry.subscribe((progressFloors) => {
      const nextIdx = Math.min(SPIRAL_CONFIG.totalFloors - 1, Math.max(0, Math.floor(progressFloors)));
      if (nextIdx !== lastIdx) {
        lastIdx = nextIdx;
        setDiscreteFloor(nextIdx);
      }
    });
    return unsub;
  }, []);

  // Apply O(1) modular sliding window [max(0, cur-1) .. min(18, cur+2)]
  useFrame(() => {
    const curFloor = Math.min(
      SPIRAL_CONFIG.totalFloors - 1,
      Math.max(0, Math.floor(pilgrimTelemetry.progressFloors + 0.001))
    );
    const startFloor = Math.max(0, Math.min(MAX_HELIX_FLOOR - (WINDOW_SIZE - 1), curFloor - 1));

    if (lastWindowStartRef.current !== startFloor) {
      lastWindowStartRef.current = startFloor;
      for (let i = 0; i < WINDOW_SIZE; i++) {
        const floorIdx = startFloor + i;
        const slotIdx = floorIdx % WINDOW_SIZE;
        const grp = slotRefs.current[slotIdx];
        if (!grp) continue;
        grp.visible = floorIdx >= 0 && floorIdx <= MAX_HELIX_FLOOR;
        grp.position.y = floorIdx * FH;
      }
    }

    if (baseCapRef.current) {
      baseCapRef.current.visible = startFloor === 0;
    }
    if (topCapRef.current) {
      topCapRef.current.visible = startFloor + WINDOW_SIZE - 1 >= MAX_HELIX_FLOOR;
    }
  });

  // Collect interactive literary books inside active nearby window
  const visibleBooks = useMemo(() => {
    const start = Math.max(0, discreteFloor - 1);
    const end = Math.min(MAX_HELIX_FLOOR, discreteFloor + 1);
    const list: LiteraryBook[] = [];
    for (let f = start; f <= end; f++) {
      const floor = worldPack.floors[f];
      if (floor && floor.books) {
        for (const b of floor.books) {
          list.push(b);
        }
      }
    }
    return list;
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
            oakNormalScale={oakNormalScale}
            travNormalScale={travNormalScale}
            brassNormalScale={brassNormalScale}
            linenNormalScale={linenNormalScale}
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
          <mesh position={[STAIR_R - 0.72, TREAD_TOP_OFF + 0.50, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.048, 0.062, 1.0, 20]} />
            <meshStandardMaterial color="#C6A96C" roughness={0.34} metalness={0.82} />
          </mesh>
          <mesh position={[STAIR_R + 0.72, TREAD_TOP_OFF + 0.50, 0]} castShadow receiveShadow>
            <cylinderGeometry args={[0.048, 0.062, 1.0, 20]} />
            <meshStandardMaterial color="#C6A96C" roughness={0.34} metalness={0.82} />
          </mesh>
          {/* Grounded 1F Bookcase Travertine End-Pilaster */}
          <group position={[RIBBON_R + 0.04, 0, 0]}>
            <mesh position={[0.04, 1.9, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.24, 3.86, 0.34]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                roughness={1.0}
              />
            </mesh>
            <mesh position={[0.04, -0.32, 0]} castShadow receiveShadow>
              <boxGeometry args={[1.46, 0.64, 0.52]} />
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

        {/* Clean 19F -> 20F Sanctuary Threshold Termination (stops at y = 199.5m, never shoots into dome) */}
        <group ref={topCapRef} visible={false} position={[0, SPIRAL_CONFIG.sanctuaryY, 0]}>
          <group position={[STAIR_R, 0, 0]}>
            <mesh position={[0, 0.0, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[1.18, 1.28, 0.28, 32]} />
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={travNormalScale}
                roughnessMap={pbr.travertineRoughness}
                roughness={1.0}
              />
            </mesh>
            <mesh position={[0, 0.145, 0]} receiveShadow>
              <ringGeometry args={[0.96, 1.12, 32]} />
              <meshStandardMaterial color="#C6A96C" roughness={0.34} metalness={0.85} side={THREE.DoubleSide} />
            </mesh>
          </group>
          <mesh position={[STAIR_R - 0.72, TREAD_TOP_OFF + 0.52, 0]} castShadow>
            <cylinderGeometry args={[0.048, 0.06, 1.04, 20]} />
            <meshStandardMaterial color="#C6A96C" roughness={0.34} metalness={0.82} />
          </mesh>
          <mesh position={[STAIR_R - 0.72, TREAD_TOP_OFF + 1.08, 0]}>
            <sphereGeometry args={[0.064, 16, 12]} />
            <meshStandardMaterial color="#D4AF63" roughness={0.28} metalness={0.88} />
          </mesh>
          <mesh position={[STAIR_R + 0.72, TREAD_TOP_OFF + 0.52, 0]} castShadow>
            <cylinderGeometry args={[0.048, 0.06, 1.04, 20]} />
            <meshStandardMaterial color="#C6A96C" roughness={0.34} metalness={0.82} />
          </mesh>
          <mesh position={[STAIR_R + 0.72, TREAD_TOP_OFF + 1.08, 0]}>
            <sphereGeometry args={[0.064, 16, 12]} />
            <meshStandardMaterial color="#D4AF63" roughness={0.28} metalness={0.88} />
          </mesh>
          {/* Terminal Bookcase Travertine Pilaster */}
          <mesh position={[RIBBON_R + 0.08, 1.9, 0]} castShadow receiveShadow>
            <boxGeometry args={[1.24, 3.86, 0.34]} />
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal}
              normalScale={travNormalScale}
              roughnessMap={pbr.travertineRoughness}
              roughness={1.0}
            />
          </mesh>
        </group>

        {/* Interactive Pull-Out Literary Books on Active / Nearby Floors */}
        {visibleBooks.map((book) => (
          <InteractiveLiteraryBook
            key={book.id}
            book={book}
            bookGeo={assets.interactiveBookGeo}
            pageGeo={assets.interactivePageGeo}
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
