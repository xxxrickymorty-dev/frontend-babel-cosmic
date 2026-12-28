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
  nosingGeo: THREE.BufferGeometry;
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

  const backWallGeo = buildSingleFloorProfileHelix(
    RIBBON_R + 0.24,
    0.70,
    backWallProfile,
    segs,
    oakURepeat * 0.85,
    2.4
  );
  const toePlinth = buildSingleFloorProfileHelix(RIBBON_R, 0.0, toeProfile, segs, oakURepeat, 2.0);
  const shelfGeos = shelfOffsets.map((yOff) =>
    buildSingleFloorProfileHelix(RIBBON_R, yOff, shelfProfile, segs, oakURepeat, 2.0)
  );
  const cornice = buildSingleFloorProfileHelix(RIBBON_R, 1.30, corProfile, segs, oakURepeat, 2.0);
  const oakTrimGeo = mergeGeometries([toePlinth, ...shelfGeos, cornice])!;

  const stoneKickGeo = buildSingleFloorProfileHelix(
    RIBBON_R + 0.04,
    -0.06,
    stoneKickProfile,
    segs,
    stoneKickURepeat,
    1.6
  );

  const coveGeo = mergeGeometries(
    [0.72, 1.30].map((yOff) =>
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

  // Chamfered stone riser sealing gap beneath each tread to the previous step
  const riserGeo = new THREE.BoxGeometry(STAIR_W - 0.08, 0.28, 0.08);
  riserGeo.translate(0, -0.18, -0.38);
  applyMeterBoxUVs(riserGeo, 1.5);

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

  // Rounded-spine hardcover museum book (proportioned for 2-tier credenza)
  const bkShape = new THREE.Shape();
  const bhw = 0.038;
  const bhd = 0.145;
  bkShape.moveTo(-bhw, -bhd);
  bkShape.lineTo(bhw, -bhd);
  bkShape.lineTo(bhw, bhd * 0.72);
  bkShape.quadraticCurveTo(bhw * 0.88, bhd, 0, bhd * 1.16);
  bkShape.quadraticCurveTo(-bhw * 0.88, bhd, -bhw, bhd * 0.72);
  bkShape.closePath();
  const bookGeo = new THREE.ExtrudeGeometry(bkShape, {
    depth: 0.38,
    curveSegments: 3,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.004,
    bevelSegments: 1,
  });
  bookGeo.rotateX(-Math.PI / 2);
  bookGeo.center();

  const bookPageGeo = new THREE.BoxGeometry(0.056, 0.345, 0.255);
  bookPageGeo.translate(0, 0, 0.012);

  const bTop = new THREE.BoxGeometry(0.032, 0.005, 0.008);
  bTop.translate(0, 0.125, -0.160);
  const bUpper = new THREE.BoxGeometry(0.028, 0.004, 0.007);
  bUpper.translate(0, 0.072, -0.160);
  const bMid = new THREE.BoxGeometry(0.034, 0.026, 0.009);
  bMid.translate(0, 0.014, -0.161);
  const bLower = new THREE.BoxGeometry(0.028, 0.004, 0.007);
  bLower.translate(0, -0.056, -0.160);
  const bBot = new THREE.BoxGeometry(0.032, 0.005, 0.008);
  bBot.translate(0, -0.118, -0.160);
  const bookBandGeo = mergeGeometries([bTop, bUpper, bMid, bLower, bBot]) ?? bTop;
  if (bookBandGeo !== bTop) {
    bTop.dispose();
    bUpper.dispose();
    bMid.dispose();
    bLower.dispose();
    bBot.dispose();
  }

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

  // Curated archival cloth/linen/leather book spine palette (2 rows per floor)
  const palette = [
    new THREE.Color('#EFEAE0'),
    new THREE.Color('#DFD4BE'),
    new THREE.Color('#C7B89E'),
    new THREE.Color('#6F7B85'),
    new THREE.Color('#354C3D'),
    new THREE.Color('#5A2729'),
    new THREE.Color('#8A5E3B'),
    new THREE.Color('#263B52'),
    new THREE.Color('#A0703C'),
    new THREE.Color('#6A3B3D'),
    new THREE.Color('#4B5A68'),
  ];
  const shelfTops = [0.152, 0.752];
  const baseBookHeight = 0.38;
  const baseBookThick = 0.074;
  const totalArcLen = Math.PI * 2 * (RIBBON_R - 0.10);
  const avgBayArc = totalArcLen / divCount; // ~1.56m per bay

  const bookMats: THREE.Matrix4[] = [];
  const bookColors: THREE.Color[] = [];
  const bookBandMats: THREE.Matrix4[] = [];
  const bookendMats: THREE.Matrix4[] = [];

  for (let row = 0; row < 2; row++) {
    const shelfTop = shelfTops[row];
    for (let bay = 0; bay < divCount; bay++) {
      // Leave graceful open breathing space around the 4 interactive book angles on top shelf
      const bayT0 = bay / divCount;
      const bayT1 = (bay + 1) / divCount;
      const isReadingBreak = (bay + row * 2) % 3 === 1;
      const runCount = isReadingBreak ? 6 + ((bay + row) % 3) : 8 + ((bay * 5 + row * 7) % 6);
      const startFromRight = (bay + row) % 3 === 0;
      let cursorOffset = 0.16;

      for (let k = 0; k < runCount; k++) {
        const tScale = 0.56 + (((bay * 17 + k * 13 + row * 11) % 9) * 0.078);
        const actualThick = baseBookThick * tScale;
        const hScale = 0.68 + (((bay * 19 + k * 23 + row * 5) % 10) * 0.054);
        const dScale = 0.80 + (((bay * 11 + k * 7 + row * 3) % 6) * 0.062);
        const prelimCenter = cursorOffset + actualThick * 0.5;
        if (prelimCenter > avgBayArc - 0.18) break;

        const isLastLean = k === runCount - 1 && (bay + row) % 2 === 1 && prelimCenter < avgBayArc - 0.28;
        const isFirstLean = k === 0 && (bay * 3 + row) % 4 === 2;
        const leanMag = 0.085 + (((bay + k) % 3) * 0.025);
        const lean = isLastLean
          ? (startFromRight ? leanMag : -leanMag)
          : isFirstLean
            ? (startFromRight ? -leanMag * 0.72 : leanMag * 0.72)
            : 0;
        const centerArc = prelimCenter + (isLastLean ? 0.032 : isFirstLean ? -0.012 : 0);
        const fracInBay = startFromRight ? 1 - centerArc / avgBayArc : centerArc / avgBayArc;
        const t = bayT0 + (bayT1 - bayT0) * fracInBay;
        const angle = t * Math.PI * 2;
        const baseY = t * FH;
        const y = baseY + shelfTop + baseBookHeight * hScale * 0.5 - 0.004;
        const r = RIBBON_R - 0.10 + (((bay + k) % 5) - 2.0) * 0.016;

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
        if ((bay + k + row) % 5 < 4) {
          bookBandMats.push(mat);
        }
        cursorOffset += actualThick + 0.006;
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
  coveMat: THREE.MeshStandardMaterial;
  oakNormalScale: THREE.Vector2;
  travNormalScale: THREE.Vector2;
  brassNormalScale: THREE.Vector2;
  linenNormalScale: THREE.Vector2;
  slotRef: (el: THREE.Group | null) => void;
}

const StaticFloorModule: React.FC<FloorSlotProps> = React.memo(
  ({ assets, pbr, coveMat, oakNormalScale, travNormalScale, brassNormalScale, linenNormalScale, slotRef }) => {
    const treadsRef = useRef<THREE.InstancedMesh>(null);
    const risersRef = useRef<THREE.InstancedMesh>(null);
    const nosingsRef = useRef<THREE.InstancedMesh>(null);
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
      populate(nosingsRef.current, assets.treadMats);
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

      const allInstanced = [
        treadsRef.current,
        risersRef.current,
        nosingsRef.current,
        balustersRef.current,
        dividersRef.current,
        bracketsRef.current,
        outerStrapsRef.current,
        bookendsRef.current,
        booksRef.current,
        bookPagesRef.current,
        bookBandsRef.current,
      ];
      for (const m of allInstanced) {
        if (m) {
          m.computeBoundingSphere();
        }
      }
    }, [assets]);

    return (
      <group ref={slotRef}>
        {/* Curved Light-Oak 2-Tier Low Reading Credenza */}
        <mesh geometry={assets.backWallGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={pbr.oakAlbedo}
            normalMap={pbr.oakNormal}
            normalScale={oakNormalScale}
            roughnessMap={pbr.oakRoughness}
            color="#B89E80"
            roughness={0.86}
            metalness={0.02}
            envMapIntensity={0.62}
          />
        </mesh>
        <mesh geometry={assets.oakTrimGeo} castShadow receiveShadow>
          <meshStandardMaterial
            map={pbr.oakAlbedo}
            normalMap={pbr.oakNormal}
            normalScale={oakNormalScale}
            roughnessMap={pbr.oakRoughness}
            color="#E0C8A8"
            roughness={0.74}
            metalness={0.03}
            envMapIntensity={0.82}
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

        {/* Biome-reactive warm cove light strip (non-blooming, smoothly tinted by floor atmosphere) */}
        <mesh geometry={assets.coveGeo} material={coveMat} />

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
        <mesh position={[5.875, 0.142, 0.77]} receiveShadow>
          <boxGeometry args={[0.86, 0.018, 0.036]} />
          <meshStandardMaterial color="#B89652" roughness={0.38} metalness={0.82} />
        </mesh>
        <mesh position={[5.875, 0.142, -0.77]} receiveShadow>
          <boxGeometry args={[0.86, 0.018, 0.036]} />
          <meshStandardMaterial color="#B89652" roughness={0.38} metalness={0.82} />
        </mesh>

        {/* Instanced Architectural Components (frustumCulled=false prevents origin-sphere pop-out) */}
        <instancedMesh ref={treadsRef} args={[assets.treadGeo, undefined, assets.treadMats.length]} frustumCulled={false} castShadow receiveShadow>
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
        <instancedMesh ref={risersRef} args={[assets.riserGeo, undefined, assets.riserMats.length]} frustumCulled={false} receiveShadow>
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
        <instancedMesh ref={nosingsRef} args={[assets.nosingGeo, undefined, assets.treadMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            color="#D4B472"
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={0.62}
            metalness={0.88}
            envMapIntensity={1.18}
          />
        </instancedMesh>
        <instancedMesh ref={balustersRef} args={[assets.balusterGeo, undefined, assets.balusterMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            color="#C9A86A"
            normalMap={pbr.brassNormal}
            normalScale={brassNormalScale}
            roughnessMap={pbr.brassRoughness}
            roughness={0.78}
            metalness={0.86}
            envMapIntensity={1.12}
          />
        </instancedMesh>
        <instancedMesh ref={dividersRef} args={[assets.dividerGeo, undefined, assets.dividerMats.length]} frustumCulled={false} castShadow receiveShadow>
          <meshStandardMaterial
            map={pbr.oakAlbedo}
            normalMap={pbr.oakNormal}
            normalScale={oakNormalScale}
            roughnessMap={pbr.oakRoughness}
            color="#CEB492"
            roughness={0.84}
            metalness={0.03}
            envMapIntensity={0.64}
          />
        </instancedMesh>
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
        <instancedMesh ref={booksRef} args={[assets.bookGeo, undefined, assets.bookMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial
            normalMap={pbr.plasterNormal}
            normalScale={linenNormalScale}
            roughnessMap={pbr.plasterRoughness}
            roughness={0.72}
            metalness={0.02}
          />
        </instancedMesh>
        <instancedMesh ref={bookPagesRef} args={[assets.bookPageGeo, undefined, assets.bookMats.length]} frustumCulled={false} receiveShadow>
          <meshStandardMaterial color="#F4EFE4" roughness={0.9} metalness={0.0} />
        </instancedMesh>
        <instancedMesh ref={bookBandsRef} args={[assets.bookBandGeo, undefined, assets.bookBandMats.length]} frustumCulled={false}>
          <meshStandardMaterial
            color="#C2A05B"
            roughnessMap={pbr.brassRoughness}
            roughness={0.68}
            metalness={0.86}
            envMapIntensity={1.08}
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
  const plateMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const hoveredRef = useRef(false);
  const pullRef = useRef(0);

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
          color={book.spineColor}
          roughness={0.56}
          metalness={0.08}
        />
      </mesh>
      <mesh geometry={pageGeo} receiveShadow>
        <meshStandardMaterial color="#F7F1E2" roughness={0.9} metalness={0.0} />
      </mesh>
      {/* Brushed-brass spine crest plate, raised bands & silk bookmark ribbon */}
      <mesh position={[0, 0.03, -0.194]}>
        <boxGeometry args={[0.054, 0.115, 0.011]} />
        <meshStandardMaterial
          ref={plateMatRef}
          color="#D4AF63"
          emissive="#F2C879"
          emissiveIntensity={0.08}
          roughness={0.34}
          metalness={0.86}
        />
      </mesh>
      <mesh position={[0, 0.145, -0.188]}>
        <boxGeometry args={[0.072, 0.012, 0.014]} />
        <meshStandardMaterial color="#C6A15A" roughness={0.36} metalness={0.86} />
      </mesh>
      <mesh position={[0, -0.135, -0.188]}>
        <boxGeometry args={[0.072, 0.012, 0.014]} />
        <meshStandardMaterial color="#C6A15A" roughness={0.36} metalness={0.86} />
      </mesh>
      {/* Subtle silk bookmark ribbon peeking over top edge */}
      <mesh position={[0.012, 0.228, -0.095]} rotation={[0.42, 0.08, -0.08]}>
        <boxGeometry args={[0.014, 0.056, 0.004]} />
        <meshStandardMaterial color="#9E3326" roughness={0.88} metalness={0.02} />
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
  const assets = useMemo(() => buildFloorModuleAssets(), []);

  const oakNormalScale = useMemo(() => new THREE.Vector2(0.48, 0.48), []);
  const travNormalScale = useMemo(() => new THREE.Vector2(0.32, 0.32), []);
  const brassNormalScale = useMemo(() => new THREE.Vector2(0.35, 0.35), []);
  const linenNormalScale = useMemo(() => new THREE.Vector2(0.32, 0.32), []);
  const coveMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: '#F4DFBA',
        emissive: '#FFAD4D',
        emissiveIntensity: 0.65,
        roughness: 0.82,
      }),
    []
  );
  const coveColorTmp = useMemo(() => new THREE.Color('#FFAD4D'), []);
  const coveNeutralWarm = useMemo(() => new THREE.Color('#F2DEC0'), []);

  useEffect(() => {
    return () => {
      coveMat.dispose();
      const geos: THREE.BufferGeometry[] = [
        assets.backWallGeo,
        assets.oakTrimGeo,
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
        assets.bookBandGeo,
        assets.interactiveBookGeo,
        assets.interactivePageGeo,
      ];
      for (const g of geos) g.dispose();
    };
  }, [assets, coveMat]);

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
      const targetInt = activeFloor.atmosphere.isLightBg ? 0.38 : 0.72;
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
            coveMat={coveMat}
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
