import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  SPIRAL_CONFIG,
  getStepSurfacePose,
  pilgrimTelemetry,
} from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';
import { acoustics } from '../audio/acoustics';
import { getProceduralPBRSuite } from './pbrTextures';

interface PilgrimFabricTextures {
  cloakAlbedo: THREE.CanvasTexture;
  cowlAlbedo: THREE.CanvasTexture;
  scarfAlbedo: THREE.CanvasTexture;
  dispose: () => void;
}

/** Deterministic value-noise fBm for organic felted wool / cotton fiber grain (zero periodic stripes or moire!) */
function woolNoise(x: number, y: number): number {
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
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

function woolFbm(x: number, y: number): number {
  return (
    woolNoise(x, y) * 0.55 +
    woolNoise(x * 2.13 + 17.3, y * 2.13 + 9.1) * 0.28 +
    woolNoise(x * 4.31 + 3.7, y * 4.31 + 29.5) * 0.17
  );
}

/** Non-uniformly spaced vertical fold profile for the outer wool cloak (top-narrow, bottom-wide) */
function evalCloakFold(theta: number): number {
  const tw =
    theta +
    0.22 * Math.sin(theta * 2.0 + 0.55) +
    0.13 * Math.cos(theta * 3.0 - 0.85);
  return (
    Math.sin(tw * 6.0 + 0.2) * 0.54 +
    Math.cos(tw * 9.0 - 0.9) * 0.30 +
    Math.sin(tw * 13.0 + 1.4) * 0.16 +
    Math.cos(tw * 4.0 - 0.4) * 0.22
  );
}

/** Independent non-uniformly spaced vertical fold profile for the white wool shoulder capelet */
function evalCowlFold(theta: number): number {
  const tw =
    theta +
    0.18 * Math.sin(theta * 2.0 - 0.7) +
    0.12 * Math.cos(theta * 3.0 + 0.4);
  return (
    Math.sin(tw * 5.0 - 0.3) * 0.50 +
    Math.cos(tw * 8.0 + 0.8) * 0.32 +
    Math.sin(tw * 11.0 - 1.1) * 0.16 +
    Math.sin(tw * 3.0 + 0.6) * 0.20
  );
}

function normalizeBootPart(g: THREE.BufferGeometry): THREE.BufferGeometry {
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

function mergeBootParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const list = parts.map(normalizeBootPart);
  const out = list[0];
  // Manual attribute concatenation keeps LanternPilgrim free of extra imports
  let totalVerts = 0;
  for (const g of list) totalVerts += g.getAttribute('position').count;
  const pos = new Float32Array(totalVerts * 3);
  const nrm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);
  let offset = 0;
  for (const g of list) {
    const gp = g.getAttribute('position');
    const gn = g.getAttribute('normal');
    const gu = g.getAttribute('uv');
    pos.set(gp.array as Float32Array, offset * 3);
    nrm.set(gn.array as Float32Array, offset * 3);
    uv.set(gu.array as Float32Array, offset * 2);
    offset += gp.count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(nrm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  void out;
  return merged;
}

/**
 * Sculpted cobbler leather ankle boot (oriented +Z forward) with rounded almond toe box,
 * thick beveled leather welt sole, stacked heel block, reinforced heel counter & rolled ankle cuff.
 * Sole bottom rests strictly at local y = 0.000 for millimeter foot-on-tread IK grounding.
 */
function buildLeatherBootGeometries(): {
  bootUpperGeo: THREE.BufferGeometry;
  bootSoleGeo: THREE.BufferGeometry;
} {
  // 1. Contoured thick leather sole + welt lip + stacked rear heel block
  const soleShape = new THREE.Shape();
  soleShape.moveTo(0.0, -0.072);
  soleShape.bezierCurveTo(0.044, -0.072, 0.048, -0.032, 0.044, 0.012);
  soleShape.bezierCurveTo(0.041, 0.044, 0.050, 0.088, 0.042, 0.126);
  soleShape.bezierCurveTo(0.034, 0.156, 0.016, 0.168, 0.0, 0.168);
  soleShape.bezierCurveTo(-0.016, 0.168, -0.034, 0.156, -0.042, 0.126);
  soleShape.bezierCurveTo(-0.050, 0.088, -0.041, 0.044, -0.044, 0.012);
  soleShape.bezierCurveTo(-0.048, -0.032, -0.044, -0.072, 0.0, -0.072);
  soleShape.closePath();

  const soleMain = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.016,
    curveSegments: 10,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  // ExtrudeGeometry builds in XY (+Z depth); rotate so thickness is +Y and toe is +Z
  soleMain.rotateX(-Math.PI * 0.5);
  soleMain.rotateY(Math.PI);
  soleMain.computeBoundingBox();
  soleMain.translate(0, -soleMain.boundingBox!.min.y + 0.004, 0);

  // Stacked leather heel block sitting flush at y = 0.000
  const heelShape = new THREE.Shape();
  heelShape.moveTo(-0.038, -0.070);
  heelShape.lineTo(0.038, -0.070);
  heelShape.lineTo(0.034, -0.010);
  heelShape.lineTo(-0.034, -0.010);
  heelShape.closePath();
  const heelBlock = new THREE.ExtrudeGeometry(heelShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.002,
    bevelSize: 0.002,
    bevelSegments: 1,
  });
  heelBlock.rotateX(-Math.PI * 0.5);
  heelBlock.rotateY(Math.PI);
  heelBlock.computeBoundingBox();
  heelBlock.translate(0, -heelBlock.boundingBox!.min.y, 0);

  const bootSoleGeo = mergeBootParts([soleMain, heelBlock]);

  // 2. Sculpted rounded leather upper (almond toe dome, instep vamp, tapered ankle shaft, heel counter & cuff)
  const upperParts: THREE.BufferGeometry[] = [];

  // Rounded curved toe box dome
  const toeDome = new THREE.SphereGeometry(0.046, 16, 12);
  toeDome.scale(0.92, 0.68, 1.56);
  toeDome.translate(0, 0.040, 0.088);
  upperParts.push(toeDome);

  // Smooth instep vamp bridging toe box into ankle shaft
  const vamp = new THREE.SphereGeometry(0.048, 14, 10);
  vamp.scale(0.88, 0.86, 1.32);
  vamp.rotateX(-0.34);
  vamp.translate(0, 0.068, 0.028);
  upperParts.push(vamp);

  // Midfoot base skirt sealing cleanly onto the thick leather sole welt
  const footSkirt = new THREE.CylinderGeometry(0.041, 0.044, 0.042, 16);
  footSkirt.scale(0.94, 1.0, 1.62);
  footSkirt.translate(0, 0.038, 0.018);
  upperParts.push(footSkirt);

  // Tapered oval ankle shaft
  const shaft = new THREE.CylinderGeometry(0.044, 0.041, 0.145, 16);
  shaft.scale(0.94, 1.0, 1.08);
  shaft.translate(0, 0.125, -0.016);
  upperParts.push(shaft);

  // Reinforced stitched rear heel counter (proud curved leather cup clearly visible from behind)
  const heelCup = new THREE.CylinderGeometry(0.044, 0.046, 0.068, 14, 1, false, Math.PI * 0.52, Math.PI * 0.96);
  heelCup.scale(0.95, 1.0, 1.06);
  heelCup.rotateY(Math.PI);
  heelCup.translate(0, 0.056, -0.024);
  upperParts.push(heelCup);

  // Rolled padded leather collar cuff crowning the boot shaft
  const cuff = new THREE.TorusGeometry(0.044, 0.009, 8, 18);
  cuff.rotateX(Math.PI * 0.5);
  cuff.scale(0.96, 1.0, 1.08);
  cuff.translate(0, 0.194, -0.016);
  upperParts.push(cuff);

  const bootUpperGeo = mergeBootParts(upperParts);
  // Align sole bottom strictly to y = 0.000
  bootSoleGeo.computeBoundingBox();
  const minY = bootSoleGeo.boundingBox!.min.y;
  bootSoleGeo.translate(0, -minY, 0);
  bootUpperGeo.translate(0, -minY, 0);

  return { bootUpperGeo, bootSoleGeo };
}

/** High-craft 512x512 procedural felted matte wool, raw cotton slub & gold-thread tapestry borders for Lantern Pilgrim */
function createPilgrimFabricTextures(): PilgrimFabricTextures {
  const S = 512;

  const mkCanvas = () => {
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    return c;
  };

  // 1. Cloak: deep rich crimson-oxblood heavy felted wool + 1:1 fold-valley AO + woven gold tapestry hem
  const cc = mkCanvas();
  const cctx = cc.getContext('2d')!;
  const cHeight = new Float32Array(S * S);

  cctx.fillStyle = '#7A1E1A';
  cctx.fillRect(0, 0, S, S);
  const cImg = cctx.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) {
    const v = 1 - y / S; // 0 = inner cuff start, 0.20 = outer rolled hem, 1 = collar top
    const outerV = Math.max(0, Math.min(1, (v - 0.18) / 0.82));
    const foldWeight = Math.pow(1 - outerV, 1.12);
    // Deep contact occlusion cast under the overhanging white shoulder capelet (upper torso)
    const capeShadow = outerV > 0.62 ? 1.0 - 0.28 * Math.min(1, (outerV - 0.62) / 0.22) : 1.0;
    const hemShade = 0.80 + 0.20 * Math.min(1, outerV / 0.26);
    for (let x = 0; x < S; x++) {
      // Organic non-periodic fBm felted wool grain + subtle micro weave
      const felt = woolFbm(x * 0.095, y * 0.095) * 0.042 + woolNoise(x * 0.42, y * 0.42) * 0.018;
      const weave = (Math.sin(x * 1.57) * Math.cos(y * 1.57)) * 0.016;
      // LatheGeometry maps (x,z) = (r*sin(phi), r*cos(phi)), so atan2(z,x) = PI/2 - phi = (0.25 - u) * 2PI
      const theta = (0.25 - x / S) * Math.PI * 2;
      const foldVal = evalCloakFold(theta);
      // Strong deep vertical pleat valley AO matching 3D geometry ridges & troughs 1:1
      const pleatAO = Math.max(0.46, Math.min(1.12, 0.90 + foldVal * 0.34 * foldWeight));
      cHeight[y * S + x] = (felt + weave) * 8.0 + foldVal * 0.62 * foldWeight;

      const idx = (y * S + x) * 4;
      const mult = pleatAO * hemShade * capeShadow + felt + weave;
      // Deep velvety crimson-oxblood wool (eliminates flat bright orange/plastic glare on 7F & 20F!)
      cImg.data[idx] = Math.max(0, Math.min(255, Math.round(126 * mult)));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(31 * mult)));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(28 * mult)));
      cImg.data[idx + 3] = 255;
    }
  }
  cctx.putImageData(cImg, 0, 0);

  // Sharpened woven antique-gold geometric tapestry border on lower outer skirt (v ≈ 0.23..0.34 -> y: 338..396)
  cctx.fillStyle = '#3B0E0D';
  cctx.fillRect(0, 338, S, 58);
  cctx.fillStyle = '#DCB562';
  cctx.fillRect(0, 335, S, 4);
  cctx.fillRect(0, 343, S, 2);
  cctx.fillRect(0, 392, S, 4);
  cctx.fillRect(0, 386, S, 2);
  const cellW = 32;
  cctx.strokeStyle = '#E4C272';
  cctx.lineWidth = 2.8;
  for (let x = 0; x < S; x += cellW) {
    const cx = x + cellW * 0.5;
    const cy = 367;
    cctx.beginPath();
    cctx.moveTo(cx, cy - 13);
    cctx.lineTo(cx + 12, cy);
    cctx.lineTo(cx, cy + 13);
    cctx.lineTo(cx - 12, cy);
    cctx.closePath();
    cctx.stroke();
    cctx.fillStyle = '#F0D388';
    cctx.beginPath();
    cctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    cctx.fill();
    cctx.fillStyle = '#DCB562';
    cctx.fillRect(x + 1, cy - 2, 4, 4);
  }
  for (let y = 335; y < 397; y++) {
    for (let x = 0; x < S; x++) {
      cHeight[y * S + x] += 0.42;
    }
  }

  const cloakAlbedo = new THREE.CanvasTexture(cc);
  cloakAlbedo.colorSpace = THREE.SRGBColorSpace;
  cloakAlbedo.wrapS = THREE.RepeatWrapping;
  cloakAlbedo.wrapT = THREE.ClampToEdgeWrapping;
  cloakAlbedo.anisotropy = 4;
  cloakAlbedo.needsUpdate = true;
  void cHeight;

  // 2. Cowl: warm antique-ivory felted matte wool with 1:1 soft fold-valley AO (no white blowout in 7F/20F!)
  const lc = mkCanvas();
  const lctx = lc.getContext('2d')!;
  const lHeight = new Float32Array(S * S);
  const lImg = lctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    const v = 1 - y / S;
    const outerV = Math.max(0, Math.min(1, (v - 0.21) / 0.79));
    const foldWeight = Math.pow(1 - outerV, 1.15);
    // Warm taupe shading right beneath the alabaster hood rim
    const neckShade = (0.86 + 0.14 * (1 - Math.abs(outerV - 0.56))) * (outerV > 0.80 ? 0.90 : 1.0);
    for (let x = 0; x < S; x++) {
      const slub = woolFbm(x * 0.12, y * 0.12) * 0.032 + woolNoise(x * 0.45, y * 0.45) * 0.015;
      const weave = (Math.sin(x * 1.57) * Math.cos(y * 1.57)) * 0.012;
      const theta = (0.25 - x / S) * Math.PI * 2;
      const foldVal = evalCowlFold(theta);
      const foldAO = Math.max(0.68, Math.min(1.06, 0.94 + foldVal * 0.22 * foldWeight));
      lHeight[y * S + x] = (slub + weave) * 8.5 + foldVal * 0.55 * foldWeight;
      const mult = foldAO * neckShade + slub + weave;
      const idx = (y * S + x) * 4;
      lImg.data[idx] = Math.max(0, Math.min(255, Math.round(224 * mult)));
      lImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(215 * mult)));
      lImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(196 * mult)));
      lImg.data[idx + 3] = 255;
    }
  }
  lctx.putImageData(lImg, 0, 0);
  // Crisp antique-gold embroidered trim above the rolled cloth cuff (y: 344..372)
  lctx.fillStyle = '#C9A252';
  lctx.fillRect(0, 353, S, 4);
  lctx.fillRect(0, 366, S, 3);
  for (let x = 0; x < S; x += 24) {
    lctx.beginPath();
    lctx.arc(x + 12, 344, 2.8, 0, Math.PI * 2);
    lctx.fill();
  }
  lctx.fillStyle = 'rgba(196, 156, 78, 0.72)';
  lctx.fillRect(0, 62, S, 3.5);

  const cowlAlbedo = new THREE.CanvasTexture(lc);
  cowlAlbedo.colorSpace = THREE.SRGBColorSpace;
  cowlAlbedo.wrapS = THREE.RepeatWrapping;
  cowlAlbedo.wrapT = THREE.ClampToEdgeWrapping;
  cowlAlbedo.anisotropy = 4;
  cowlAlbedo.needsUpdate = true;
  void lHeight;

  // 3. Scarf: deep oxblood-terracotta woven silk ribbon with gold edge borders
  const sc = mkCanvas();
  const sctx = sc.getContext('2d')!;
  sctx.fillStyle = '#7E3024';
  sctx.fillRect(0, 0, S, S);
  sctx.fillStyle = '#D6B162';
  sctx.fillRect(0, 26, S, 10);
  sctx.fillRect(0, S - 36, S, 10);
  sctx.strokeStyle = 'rgba(226, 192, 114, 0.78)';
  sctx.lineWidth = 3;
  for (let x = 16; x < S; x += 48) {
    sctx.beginPath();
    sctx.moveTo(x, S * 0.5 - 24);
    sctx.lineTo(x + 18, S * 0.5);
    sctx.lineTo(x, S * 0.5 + 24);
    sctx.lineTo(x - 18, S * 0.5);
    sctx.closePath();
    sctx.stroke();
  }
  const scarfAlbedo = new THREE.CanvasTexture(sc);
  scarfAlbedo.colorSpace = THREE.SRGBColorSpace;
  scarfAlbedo.wrapS = THREE.RepeatWrapping;
  scarfAlbedo.wrapT = THREE.ClampToEdgeWrapping;
  scarfAlbedo.anisotropy = 4;
  scarfAlbedo.needsUpdate = true;

  return {
    cloakAlbedo,
    cowlAlbedo,
    scarfAlbedo,
    dispose: () => {
      cloakAlbedo.dispose();
      cowlAlbedo.dispose();
      scarfAlbedo.dispose();
    },
  };
}

const STEPS_PER_FLOOR = SPIRAL_CONFIG.stepsPerFloor;
const MAX_STEP = (SPIRAL_CONFIG.totalFloors - 1) * STEPS_PER_FLOOR;
const THIGH_LEN = 0.39;
const SHIN_LEN = 0.39;
const ANKLE_HEIGHT = 0.095; // Distance from exact boot sole bottom (y=0) to ankle joint
const LATERAL_HIP = 0.125;

/** Shortest signed angle difference (-PI .. PI). */
function angleDiff(target: number, current: number): number {
  let d = (target - current) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Analytic 2-bone knee IK in the leg's local sagittal plane (Y up, Z forward).
 * Returns hip pitch angle (x-rot) and knee pitch angle (x-rot) so the ankle hits target exactly.
 */
function solveLegIK(
  dy: number,
  dz: number
): { hipRotX: number; kneeRotX: number } {
  const maxReach = THIGH_LEN + SHIN_LEN - 0.008;
  const minReach = 0.16;
  const dist = THREE.MathUtils.clamp(Math.hypot(dy, dz), minReach, maxReach);

  // Law of cosines for knee bend angle (positive bend bends shin backward relative to thigh)
  const cosKnee = THREE.MathUtils.clamp(
    (dist * dist - THIGH_LEN * THIGH_LEN - SHIN_LEN * SHIN_LEN) / (2 * THIGH_LEN * SHIN_LEN),
    -1,
    1
  );
  const kneeBend = Math.acos(cosKnee);

  const cosAlpha = THREE.MathUtils.clamp(
    (THIGH_LEN * THIGH_LEN + dist * dist - SHIN_LEN * SHIN_LEN) / (2 * THIGH_LEN * dist),
    -1,
    1
  );
  const alpha = Math.acos(cosAlpha);

  // Angle from straight down (-Y) toward forward (+Z)
  const targetAngle = Math.atan2(dz, -dy);
  // In Three.js right-handed coords, rotating a downward limb (0, -L, 0) by -theta around X swings it toward +Z
  const thighForward = targetAngle + alpha;
  const hipRotX = -thighForward;
  const kneeRotX = kneeBend;

  return { hipRotX, kneeRotX };
}

export const LanternPilgrim: React.FC = () => {
  const rootRef = useRef<THREE.Group>(null);
  const pelvisRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftHipRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const leftFootRef = useRef<THREE.Group>(null);
  const rightHipRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);
  const rightFootRef = useRef<THREE.Group>(null);
  const lanternPivotRef = useRef<THREE.Group>(null);
  const lanternLightRef = useRef<THREE.PointLight>(null);
  const lanternCoreMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const lastStrideIdxRef = useRef<number>(-1);
  const smoothedLanternIntRef = useRef<number>(2.0);
  const lanternColorTmp = useMemo(() => new THREE.Color('#FFBE6B'), []);
  const targetLanternColorTmp = useMemo(() => new THREE.Color('#FFBE6B'), []);
  const worldBootVec = useMemo(() => new THREE.Vector3(), []);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const fabrics = useMemo(() => createPilgrimFabricTextures(), []);

  // Shader uniforms for cloak gentle wind ripple & climb sway
  const cloakUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSway: { value: 0.04 },
    }),
    []
  );

  // Build museum-grade sculptural Pilgrim geometries (ALL LatheGeometry arrays ordered BOTTOM -> TOP for outward normals!)
  const geoms = useMemo(() => {
    // 1. High-resolution draped outer terracotta wool cloak (72 radial segs + rolled 1.5cm bottom hem cuff + inner lining return!)
    const cloakPts = [
      // Inner lining return (y decreasing -> inward-facing normals inside cloak skirt!)
      new THREE.Vector2(0.410, 0.325),
      new THREE.Vector2(0.412, 0.274),
      new THREE.Vector2(0.419, 0.258),
      // Outer rolled bottom lip -> climbs UP to collar (outward-facing normals!)
      new THREE.Vector2(0.431, 0.262), // <-- hemIdx = 3
      new THREE.Vector2(0.427, 0.285),
      new THREE.Vector2(0.411, 0.35),
      new THREE.Vector2(0.391, 0.44),
      new THREE.Vector2(0.366, 0.56),
      new THREE.Vector2(0.338, 0.69),
      new THREE.Vector2(0.312, 0.82),
      new THREE.Vector2(0.289, 0.96),
      new THREE.Vector2(0.272, 1.09),
      new THREE.Vector2(0.258, 1.19),
      new THREE.Vector2(0.228, 1.27),
      new THREE.Vector2(0.184, 1.32),
      new THREE.Vector2(0.118, 1.355),
    ];
    const cloakSegs = 72;
    const cloakHemIdx = 3;
    const cloakStride = cloakPts.length;
    const outerCloakGeo = new THREE.LatheGeometry(cloakPts, cloakSegs);
    const cPos = outerCloakGeo.attributes.position;
    const cColors = new Float32Array(cPos.count * 3);
    for (let i = 0; i < cPos.count; i++) {
      const x = cPos.getX(i);
      const y = cPos.getY(i);
      const z = cPos.getZ(i);
      const ringIdx = i % cloakStride;
      const theta = Math.atan2(z, x);
      // Top-narrow, bottom-wide natural gravity drapery folds (strong 3D shadow relief!)
      const hemW = Math.pow(1.0 - THREE.MathUtils.smoothstep(y, 0.26, 1.26), 1.25);
      const foldVal = evalCloakFold(theta);
      const flute = foldVal * 0.056 * hemW;
      const hemWaveY = foldVal * 0.015 * hemW;
      // Noble swept-back Journey cape silhouette
      const r = Math.hypot(x, z);
      const backMask = z < 0 ? (-z / Math.max(0.08, r)) : 0;
      const frontMask = z > 0 ? (z / Math.max(0.08, r)) : 0;
      const backSweep = (0.195 * backMask - 0.042 * frontMask) * hemW;
      if (r > 0.01) {
        const scale = (r + flute) / r;
        cPos.setX(i, x * scale);
        cPos.setY(i, y + hemWaveY);
        cPos.setZ(i, z * scale - backSweep);
      }
      // Sculpted vertex-color deep fold AO + shoulder capelet overhang shadow
      const isInner = ringIdx < cloakHemIdx;
      const foldAO = THREE.MathUtils.clamp(0.84 + foldVal * 0.26 * hemW, 0.46, 1.06);
      const underCape = THREE.MathUtils.smoothstep(y, 0.78, 1.06);
      const underCapeAO = 1.0 - 0.34 * underCape * (1.0 - THREE.MathUtils.smoothstep(y, 1.18, 1.32));
      const ao = isInner ? 0.38 : foldAO * underCapeAO;
      cColors[i * 3] = ao;
      cColors[i * 3 + 1] = ao * 0.96;
      cColors[i * 3 + 2] = ao * 0.94;
    }
    outerCloakGeo.setAttribute('color', new THREE.BufferAttribute(cColors, 3));
    outerCloakGeo.computeVertexNormals();

    // Conformed matte woven gold-cord hem piping strictly hugging outer-bottom Lathe ring
    const hemRingPts: THREE.Vector3[] = [];
    for (let seg = 0; seg < cloakSegs; seg++) {
      const idx = seg * cloakStride + cloakHemIdx;
      hemRingPts.push(new THREE.Vector3(cPos.getX(idx), cPos.getY(idx) + 0.006, cPos.getZ(idx)));
    }
    const hemTrimCurve = new THREE.CatmullRomCurve3(hemRingPts, true);
    const hemTrimGeo = new THREE.TubeGeometry(hemTrimCurve, 72, 0.0145, 8, true);

    // 2. Inner ivory tunic column (BOTTOM -> TOP)
    const tunicPts = [
      new THREE.Vector2(0.27, 0.34),
      new THREE.Vector2(0.23, 0.54),
      new THREE.Vector2(0.185, 0.86),
      new THREE.Vector2(0.165, 1.18),
      new THREE.Vector2(0.095, 1.33),
    ];
    const innerTunicGeo = new THREE.LatheGeometry(tunicPts, 28);

    // 3. High-resolution draped matte white wool shoulder capelet / cowl (64 radial segs + rolled 1.3cm cloth hem cuff!)
    const cowlPts = [
      // Inner return lining for visible thick cloth edge from below/rear
      new THREE.Vector2(0.312, 1.055),
      new THREE.Vector2(0.316, 1.008),
      new THREE.Vector2(0.324, 0.996),
      // Outer rolled bottom edge -> climbs UP to neck collar (outward-facing normals!)
      new THREE.Vector2(0.335, 1.002), // <-- cowlHemIdx = 3
      new THREE.Vector2(0.331, 1.028),
      new THREE.Vector2(0.325, 1.072),
      new THREE.Vector2(0.316, 1.125),
      new THREE.Vector2(0.301, 1.182),
      new THREE.Vector2(0.281, 1.238),
      new THREE.Vector2(0.256, 1.288),
      new THREE.Vector2(0.226, 1.332),
      new THREE.Vector2(0.188, 1.368),
      new THREE.Vector2(0.148, 1.398),
      new THREE.Vector2(0.106, 1.430),
    ];
    const cowlSegs = 64;
    const cowlHemIdx = 3;
    const cowlRingStride = cowlPts.length;
    const cowlGeo = new THREE.LatheGeometry(cowlPts, cowlSegs);
    const cwPos = cowlGeo.attributes.position;
    const cwColors = new Float32Array(cwPos.count * 3);
    for (let i = 0; i < cwPos.count; i++) {
      const x = cwPos.getX(i);
      const y = cwPos.getY(i);
      const z = cwPos.getZ(i);
      const ringIdx = i % cowlRingStride;
      const theta = Math.atan2(z, x);
      const r = Math.hypot(x, z);
      // Top-narrow, bottom-wide irregular vertical gravity folds (crisp tactile relief!)
      const w = Math.pow(1.0 - THREE.MathUtils.smoothstep(y, 0.996, 1.385), 1.28);
      const foldVal = evalCowlFold(theta);
      const radialFold = foldVal * 0.038 * w;
      const drop = foldVal * 0.016 * w + (z < 0 ? -0.068 * w : 0.014 * w);
      if (r > 0.01) {
        const scale = (r + radialFold) / r;
        cwPos.setX(i, x * scale);
        cwPos.setY(i, y + drop);
        cwPos.setZ(i, z * scale - (z < 0 ? 0.048 * w : 0));
      }
      // Sculpted soft wool fold crevice AO + warm taupe shadow beneath hood collar
      const isInner = ringIdx < cowlHemIdx;
      const foldAO = THREE.MathUtils.clamp(0.90 + foldVal * 0.16 * w, 0.68, 1.04);
      const collarShadow = 1.0 - 0.16 * THREE.MathUtils.smoothstep(y, 1.32, 1.43);
      const ao = isInner ? 0.48 : foldAO * collarShadow;
      cwColors[i * 3] = ao;
      cwColors[i * 3 + 1] = ao * 0.985;
      cwColors[i * 3 + 2] = ao * 0.955;
    }
    cowlGeo.setAttribute('color', new THREE.BufferAttribute(cwColors, 3));
    cowlGeo.computeVertexNormals();

    // 4. Sculpted matte wool alabaster hood silhouette (36 segs + subtle soft cloth nape creases!)
    const hoodPts = [
      new THREE.Vector2(0.105, 1.37),
      new THREE.Vector2(0.123, 1.43),
      new THREE.Vector2(0.132, 1.50),
      new THREE.Vector2(0.130, 1.57),
      new THREE.Vector2(0.109, 1.640),
      new THREE.Vector2(0.056, 1.696),
      new THREE.Vector2(0.0, 1.725),
    ];
    const hoodGeo = new THREE.LatheGeometry(hoodPts, 36);
    const hPos = hoodGeo.attributes.position;
    const hColors = new Float32Array(hPos.count * 3);
    for (let i = 0; i < hPos.count; i++) {
      const x = hPos.getX(i);
      const y = hPos.getY(i);
      const z = hPos.getZ(i);
      const theta = Math.atan2(z, x);
      const topW = THREE.MathUtils.smoothstep(y, 1.40, 1.72);
      const napeW = (1.0 - THREE.MathUtils.smoothstep(y, 1.38, 1.62)) * (z < 0 ? 1.0 : 0.25);
      const softCrease = (Math.sin(theta * 4.0 + 0.5) * 0.005 + Math.cos(theta * 7.0) * 0.003) * napeW;
      hPos.setX(i, x + Math.cos(theta) * softCrease);
      hPos.setZ(i, z - topW * 0.078 + Math.sin(theta) * softCrease);
      if (z > 0.04) {
        hPos.setZ(i, hPos.getZ(i) + Math.sin(topW * Math.PI) * 0.018);
      }
      const napeAO = 1.0 - 0.14 * napeW + softCrease * 8.0;
      const ao = THREE.MathUtils.clamp(napeAO, 0.78, 1.02);
      hColors[i * 3] = ao;
      hColors[i * 3 + 1] = ao * 0.99;
      hColors[i * 3 + 2] = ao * 0.965;
    }
    hoodGeo.setAttribute('color', new THREE.BufferAttribute(hColors, 3));
    hoodGeo.computeVertexNormals();

    // 5. Iconic sweeping flowing silk scarf ribbon draped CLEAR of cloak & cowl (prominently visible in rear-3/4 shots!)
    const scarfCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.08, 1.38, -0.18),
      new THREE.Vector3(0.18, 1.24, -0.34),
      new THREE.Vector3(0.28, 0.98, -0.46),
      new THREE.Vector3(0.24, 0.68, -0.56),
      new THREE.Vector3(0.32, 0.44, -0.66),
    ]);
    const scarfGeo = new THREE.TubeGeometry(scarfCurve, 28, 0.068, 8, false);
    scarfGeo.scale(1.5, 1.0, 0.22);
    scarfGeo.computeVertexNormals();

    // Thick matte woven cloth-piping trim conforming strictly to the outer-bottom ring of cowlGeo
    const cowlRimPts: THREE.Vector3[] = [];
    for (let seg = 0; seg < cowlSegs; seg++) {
      const idx = seg * cowlRingStride + cowlHemIdx;
      cowlRimPts.push(new THREE.Vector3(cwPos.getX(idx), cwPos.getY(idx) + 0.004, cwPos.getZ(idx)));
    }
    const cowlTrimGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cowlRimPts, true), 64, 0.0135, 8, true);

    // Dark-warm recessed shadow visor (deep forward inside hood opening — zero black skull from behind!)
    const faceShadowGeo = new THREE.SphereGeometry(0.072, 16, 12);
    faceShadowGeo.scale(0.84, 1.02, 0.56);

    // Sculpted cobbler leather boots (rounded toe dome, thick beveled sole, stacked heel block & padded collar!)
    const { bootUpperGeo, bootSoleGeo } = buildLeatherBootGeometries();

    // Extended forward-lateral brass shepherd crook: holds lantern cleanly out FRONT in 20f_hero & clear of torso in rear 3/4 views!
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.16, 1.18, 0.08),
      new THREE.Vector3(-0.34, 1.15, 0.22),
      new THREE.Vector3(-0.48, 1.24, 0.36),
      new THREE.Vector3(-0.50, 1.36, 0.44),
    ]);
    const crookGeo = new THREE.TubeGeometry(hookCurve, 22, 0.013, 8, false);

    return {
      outerCloakGeo,
      innerTunicGeo,
      hemTrimGeo,
      cowlGeo,
      cowlTrimGeo,
      hoodGeo,
      scarfGeo,
      faceShadowGeo,
      bootUpperGeo,
      bootSoleGeo,
      crookGeo,
    };
  }, []);

  // Shared wind-ripple vertex displacement so cloak & gold hem braid stay millimeter-welded
  const attachCloakWindShader = (
    mat: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial,
    cacheKey: string
  ) => {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = cloakUniforms.uTime;
      shader.uniforms.uSway = cloakUniforms.uSway;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uTime;
          uniform float uSway;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          float hemWeight = 1.0 - smoothstep(0.28, 1.22, transformed.y);
          float ripple = sin(uTime * 2.2 + transformed.x * 5.2 + transformed.y * 2.4) * 0.028;
          float billow = cos(uTime * 1.45 + transformed.z * 4.5) * 0.018;
          transformed.x += ripple * hemWeight * (0.65 + uSway * 3.0);
          transformed.z -= (abs(billow) + uSway * 0.8) * hemWeight;
          `
        );
    };
    mat.customProgramCacheKey = () => cacheKey;
  };

  // Velvety heavy woven crimson wool cloak material (woven-wool scan normal/roughness + deep fold AO + grazing sheen)
  const cloakMat = useMemo(() => {
    const mat = new THREE.MeshPhysicalMaterial({
      map: fabrics.cloakAlbedo,
      normalMap: pbr.fabricNormal,
      normalScale: new THREE.Vector2(0.58, 0.58),
      roughnessMap: pbr.fabricRoughness,
      vertexColors: true,
      color: '#FFFFFF',
      roughness: 1.0,
      metalness: 0.0,
      sheen: 0.54,
      sheenRoughness: 0.78,
      sheenColor: new THREE.Color('#B85046'),
      envMapIntensity: 0.34,
      side: THREE.DoubleSide,
    });
    attachCloakWindShader(mat, 'lantern-pilgrim-cloak-sway-v7');
    return mat;
  }, [fabrics.cloakAlbedo, pbr.fabricNormal, pbr.fabricRoughness, cloakUniforms]);

  // Sharpened antique-gold embroidered wool cord hem piping sharing identical wind-ripple vertex shader
  const hemTrimMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: '#D4AD5A',
      emissive: '#3D2608',
      emissiveIntensity: 0.14,
      roughness: 0.38,
      metalness: 0.68,
      envMapIntensity: 0.85,
    });
    attachCloakWindShader(mat, 'lantern-pilgrim-hem-sway-v4');
    return mat;
  }, [cloakUniforms]);

  // Travelling-wave matte woven scarf shader pinned cleanly at the neck (y >= 1.32)
  const scarfMat = useMemo(() => {
    const mat = new THREE.MeshPhysicalMaterial({
      map: fabrics.scarfAlbedo,
      color: '#FFFFFF',
      roughness: 0.90,
      metalness: 0.02,
      sheen: 0.16,
      sheenRoughness: 0.92,
      sheenColor: new THREE.Color('#D4A08C'),
      envMapIntensity: 0.38,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = cloakUniforms.uTime;
      shader.uniforms.uSway = cloakUniforms.uSway;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uTime;
          uniform float uSway;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          float tailW = 1.0 - smoothstep(0.60, 1.32, transformed.y);
          float wave = sin(uTime * 3.1 - (1.36 - transformed.y) * 5.8) * 0.042;
          float lift = cos(uTime * 2.1 - (1.36 - transformed.y) * 4.2) * 0.024;
          transformed.x += wave * tailW * (0.65 + uSway * 3.4);
          transformed.z -= (abs(lift) * 0.6 + uSway * 0.65) * tailW;
          `
        );
    };
    mat.customProgramCacheKey = () => 'lantern-pilgrim-scarf-sway-v1';
    return mat;
  }, [cloakUniforms]);

  useEffect(() => {
    return () => {
      cloakMat.dispose();
      hemTrimMat.dispose();
      scarfMat.dispose();
      fabrics.dispose();
      Object.values(geoms).forEach((g) => g.dispose());
    };
  }, [cloakMat, hemTrimMat, scarfMat, fabrics, geoms]);

  useFrame((state, delta) => {
    const root = rootRef.current;
    if (!root) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const progress = pilgrimTelemetry.progressFloors;
    const walkSpeed = pilgrimTelemetry.walkSpeed;
    const walkDir = pilgrimTelemetry.walkDirection;

    // 1. Compute continuous step pose & exact foot-on-tread IK
    const stepF = THREE.MathUtils.clamp(progress * STEPS_PER_FLOOR, 0, MAX_STEP);
    const isAtSanctuary = progress >= 18.88;
    const sanctuaryBlend = THREE.MathUtils.smoothstep(progress, 18.88, 18.99);

    const basePose = getStepSurfacePose(stepF);

    // Heading smoothly turns toward central 20F lectern (-PI/2) at Sanctuary arrival
    const targetYaw =
      isAtSanctuary
        ? basePose.tangentYaw + angleDiff(-Math.PI * 0.5, basePose.tangentYaw) * sanctuaryBlend
        : basePose.tangentYaw;

    root.position.set(basePose.x, basePose.treadTopY, basePose.z);
    root.rotation.set(0, targetYaw, 0);

    // Update shared non-reactive telemetry every frame
    pilgrimTelemetry.pilgrimPos[0] = basePose.x;
    pilgrimTelemetry.pilgrimPos[1] = basePose.treadTopY;
    pilgrimTelemetry.pilgrimPos[2] = basePose.z;
    pilgrimTelemetry.pilgrimYaw = targetYaw;

    // Foot target offsets relative to root (where root.y === basePose.treadTopY)
    const movingBlend = THREE.MathUtils.clamp(walkSpeed / 0.14, 0, 1);
    const strideBase = Math.floor(stepF);
    const phase = stepF - strideBase; // 0..1 across each step

    // Play tactile footstep chime when crossing integer tread boundary while moving
    if (movingBlend > 0.25 && strideBase !== lastStrideIdxRef.current && !isAtSanctuary) {
      lastStrideIdxRef.current = strideBase;
      const store = useWorldStore.getState();
      const floorRealm = store.worldPack.floors[basePose.floorIdx];
      if (floorRealm) {
        acoustics.playFootstep(floorRealm.artStyle);
      }
    }

    // Arc length per step along helix (~0.838m)
    const stepArc = (Math.PI * 2 * SPIRAL_CONFIG.stairRadius) / STEPS_PER_FLOOR;
    const stepRise = SPIRAL_CONFIG.floorHeight / STEPS_PER_FLOOR;

    // Compute exact planted vs swinging foot positions in root-local space (Y=0 is exact treadTopY)
    let leftY = 0;
    let leftZ = 0;
    let rightY = 0;
    let rightZ = 0;

    if (movingBlend < 0.04 || isAtSanctuary) {
      // Idle / Sanctuary stance: both boots cleanly planted flush on tread surface!
      leftY = 0;
      leftZ = 0.05;
      rightY = 0;
      rightZ = -0.05;
    } else {
      // Alternate left/right foot locked onto integer tread steps
      const isLeftPlanted = strideBase % 2 === 0;
      const plantedDeltaStep = strideBase - stepF; // <= 0
      const plantedZ = plantedDeltaStep * stepArc;
      const plantedY = getStepSurfacePose(strideBase).treadTopY - basePose.treadTopY;

      const fromStep = Math.max(0, strideBase - 1);
      const toStep = Math.min(MAX_STEP, strideBase + 1);
      const swingStepF = fromStep + (toStep - fromStep) * phase;
      const swingZ = (swingStepF - stepF) * stepArc;
      const baseSwingY =
        THREE.MathUtils.lerp(
          getStepSurfacePose(fromStep).treadTopY,
          getStepSurfacePose(toStep).treadTopY,
          phase
        ) - basePose.treadTopY;
      // Clean parabolic lift clearing stair nosings
      const liftY = Math.sin(phase * Math.PI) * (0.16 + stepRise * 0.15);
      const swingY = baseSwingY + liftY;

      if (isLeftPlanted) {
        leftY = plantedY;
        leftZ = plantedZ;
        rightY = THREE.MathUtils.lerp(0, swingY, movingBlend);
        rightZ = THREE.MathUtils.lerp(-0.05, swingZ, movingBlend);
      } else {
        rightY = plantedY;
        rightZ = plantedZ;
        leftY = THREE.MathUtils.lerp(0, swingY, movingBlend);
        leftZ = THREE.MathUtils.lerp(0.05, swingZ, movingBlend);
      }
    }

    // Ensure pelvis hip height smoothly bobs while keeping both legs reachable
    const lowestFootY = Math.min(leftY, rightY);
    const highestFootY = Math.max(leftY, rightY);
    const idleBreath = Math.sin(t * 2.1) * 0.012;
    const walkBob = Math.sin(phase * Math.PI * 2) * 0.022 * movingBlend;
    const hipBaseY = THREE.MathUtils.clamp(
      0.81 + walkBob + idleBreath * (1 - movingBlend),
      lowestFootY + 0.68,
      highestFootY + 0.84
    );

    if (pelvisRef.current) {
      pelvisRef.current.position.set(0, hipBaseY, 0);
      pelvisRef.current.rotation.z = Math.sin(phase * Math.PI) * (strideBase % 2 === 0 ? 0.03 : -0.03) * movingBlend;
    }

    // Solve 2-bone IK for left & right legs
    const lIK = solveLegIK(leftY + ANKLE_HEIGHT - hipBaseY, leftZ);
    const rIK = solveLegIK(rightY + ANKLE_HEIGHT - hipBaseY, rightZ);

    if (leftHipRef.current && leftKneeRef.current && leftFootRef.current) {
      leftHipRef.current.position.set(LATERAL_HIP, 0, 0);
      leftHipRef.current.rotation.x = lIK.hipRotX;
      leftKneeRef.current.rotation.x = lIK.kneeRotX;
      // Keep boot sole strictly horizontal flush with tread top!
      leftFootRef.current.rotation.x = -(lIK.hipRotX + lIK.kneeRotX);
    }

    if (rightHipRef.current && rightKneeRef.current && rightFootRef.current) {
      rightHipRef.current.position.set(-LATERAL_HIP, 0, 0);
      rightHipRef.current.rotation.x = rIK.hipRotX;
      rightKneeRef.current.rotation.x = rIK.kneeRotX;
      rightFootRef.current.rotation.x = -(rIK.hipRotX + rIK.kneeRotX);
    }

    // Subtle forward torso lean while climbing + gentle head look-around when idle
    if (torsoRef.current) {
      const targetLean = movingBlend * 0.14 * walkDir;
      torsoRef.current.rotation.x = THREE.MathUtils.lerp(torsoRef.current.rotation.x, targetLean, Math.min(dt * 8, 1));
    }
    if (headRef.current) {
      const idleLook = Math.sin(t * 0.65) * 0.14 * (1 - movingBlend);
      const idlePitch = Math.sin(t * 0.9) * 0.035;
      headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, idleLook, Math.min(dt * 5, 1));
      headRef.current.rotation.x = idlePitch - movingBlend * 0.05;
    }

    // Update cloak wind shader uniforms
    cloakUniforms.uTime.value = t;
    cloakUniforms.uSway.value = THREE.MathUtils.lerp(
      cloakUniforms.uSway.value,
      0.035 + movingBlend * 0.095,
      Math.min(dt * 6, 1)
    );

    // Gimbal lantern gentle pendulum sway + realm-tinted warm flicker pointLight
    if (lanternPivotRef.current) {
      const swingX = Math.sin(t * 3.1) * (0.04 + movingBlend * 0.14) - movingBlend * 0.08 * walkDir;
      const swingZ = Math.cos(t * 2.2) * (0.03 + movingBlend * 0.08);
      lanternPivotRef.current.rotation.x = swingX;
      lanternPivotRef.current.rotation.z = swingZ;
    }

    const store = useWorldStore.getState();
    const realm = store.worldPack.floors[basePose.floorIdx];
    if (realm) {
      targetLanternColorTmp.set(realm.atmosphere.lanternColor);
      lanternColorTmp.lerp(targetLanternColorTmp, Math.min(dt * 4, 1));
      const flicker = 1.0 + Math.sin(t * 7.3) * 0.045 + Math.cos(t * 13.1) * 0.025;
      // Smoothly wire debugSettings.lanternIntensity with relative light/nocturnal scaling
      const userLantern = store.debugSettings.lanternIntensity;
      const targetLightStrength = userLantern * (realm.atmosphere.isLightBg ? 0.46 : 1.48);
      smoothedLanternIntRef.current = THREE.MathUtils.lerp(
        smoothedLanternIntRef.current,
        targetLightStrength,
        Math.min(dt * 5.0, 1)
      );
      if (lanternLightRef.current) {
        lanternLightRef.current.color.copy(lanternColorTmp);
        lanternLightRef.current.intensity = smoothedLanternIntRef.current * flicker;
      }
      if (lanternCoreMatRef.current) {
        const coreTarget = realm.atmosphere.isLightBg ? 1.32 : 1.95;
        const userScale = THREE.MathUtils.clamp(userLantern / 3.6, 0.2, 2.2);
        lanternCoreMatRef.current.emissive.copy(lanternColorTmp);
        lanternCoreMatRef.current.emissiveIntensity = coreTarget * userScale * flicker;
      }
    }

    // Suppress unused variable warning for future raycast anchor
    worldBootVec.set(basePose.x, basePose.treadTopY, basePose.z);
  });

  return (
    <group ref={rootRef} name="lantern-pilgrim">
      {/* Articulated Pelvis Pivot */}
      <group ref={pelvisRef} position={[0, 0.81, 0]}>
        {/* LEFT LEG (+X in +Z-forward local space) */}
        <group ref={leftHipRef} position={[LATERAL_HIP, 0, 0]}>
          <mesh position={[0, -THIGH_LEN * 0.5, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.054, THIGH_LEN, 12]} />
            <meshStandardMaterial color="#38312B" roughness={0.86} metalness={0.05} />
          </mesh>
          <group ref={leftKneeRef} position={[0, -THIGH_LEN, 0]}>
            <mesh>
              <sphereGeometry args={[0.052, 12, 10]} />
              <meshStandardMaterial color="#2E2924" roughness={0.84} />
            </mesh>
            <mesh position={[0, -SHIN_LEN * 0.5, 0]} castShadow>
              <cylinderGeometry args={[0.05, 0.042, SHIN_LEN, 12]} />
              <meshStandardMaterial color="#2E2924" roughness={0.84} metalness={0.06} />
            </mesh>
            <group ref={leftFootRef} position={[0, -SHIN_LEN, 0]}>
              <group position={[0, -ANKLE_HEIGHT, 0]}>
                <mesh geometry={geoms.bootUpperGeo} castShadow receiveShadow>
                  <meshStandardMaterial
                    color="#4D3426"
                    normalMap={pbr.plasterNormal}
                    normalScale={new THREE.Vector2(0.14, 0.14)}
                    roughness={0.72}
                    metalness={0.06}
                  />
                </mesh>
                <mesh geometry={geoms.bootSoleGeo} castShadow receiveShadow>
                  <meshStandardMaterial color="#1D1713" roughness={0.90} metalness={0.02} />
                </mesh>
              </group>
            </group>
          </group>
        </group>

        {/* RIGHT LEG (-X in +Z-forward local space) */}
        <group ref={rightHipRef} position={[-LATERAL_HIP, 0, 0]}>
          <mesh position={[0, -THIGH_LEN * 0.5, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.054, THIGH_LEN, 12]} />
            <meshStandardMaterial color="#38312B" roughness={0.86} metalness={0.05} />
          </mesh>
          <group ref={rightKneeRef} position={[0, -THIGH_LEN, 0]}>
            <mesh>
              <sphereGeometry args={[0.052, 12, 10]} />
              <meshStandardMaterial color="#2E2924" roughness={0.84} />
            </mesh>
            <mesh position={[0, -SHIN_LEN * 0.5, 0]} castShadow>
              <cylinderGeometry args={[0.05, 0.042, SHIN_LEN, 12]} />
              <meshStandardMaterial color="#2E2924" roughness={0.84} metalness={0.06} />
            </mesh>
            <group ref={rightFootRef} position={[0, -SHIN_LEN, 0]}>
              <group position={[0, -ANKLE_HEIGHT, 0]}>
                <mesh geometry={geoms.bootUpperGeo} castShadow receiveShadow>
                  <meshStandardMaterial
                    color="#4D3426"
                    normalMap={pbr.plasterNormal}
                    normalScale={new THREE.Vector2(0.14, 0.14)}
                    roughness={0.72}
                    metalness={0.06}
                  />
                </mesh>
                <mesh geometry={geoms.bootSoleGeo} castShadow receiveShadow>
                  <meshStandardMaterial color="#1D1713" roughness={0.90} metalness={0.02} />
                </mesh>
              </group>
            </group>
          </group>
        </group>

        {/* Torso + Layered Cloak + Alabaster Hood + Gimbal Lantern (offset so cloak y matches full 1.72m figure) */}
        <group ref={torsoRef} position={[0, -0.81, 0]}>
          {/* Inner Ivory Tunic */}
          <mesh geometry={geoms.innerTunicGeo} castShadow receiveShadow>
            <meshStandardMaterial
              color="#ECE5D8"
              normalMap={pbr.plasterNormal}
              normalScale={new THREE.Vector2(0.10, 0.10)}
              roughness={0.90}
              metalness={0.0}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Outer Terracotta Wind-Rippled Cloak */}
          <mesh geometry={geoms.outerCloakGeo} material={cloakMat} castShadow receiveShadow />

          {/* Conformed Brushed-Gold Hem Braid (shares wind-ripple shader hook) */}
          <mesh geometry={geoms.hemTrimGeo} material={hemTrimMat} />

          {/* Softly Draped Heavy Matte Wool Shoulder Capelet with woven wool normal/roughness & sculpted fold AO */}
          <mesh geometry={geoms.cowlGeo} castShadow receiveShadow>
            <meshPhysicalMaterial
              map={fabrics.cowlAlbedo}
              normalMap={pbr.fabricNormal}
              normalScale={new THREE.Vector2(0.50, 0.50)}
              roughnessMap={pbr.fabricRoughness}
              vertexColors
              color="#FFFFFF"
              roughness={1.0}
              metalness={0.0}
              sheen={0.46}
              sheenRoughness={0.82}
              sheenColor="#EFE4CF"
              envMapIntensity={0.32}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Sharpened Antique-Gold Embroidered Piping along Capelet Hem */}
          <mesh geometry={geoms.cowlTrimGeo}>
            <meshStandardMaterial
              color="#CFA858"
              emissive="#3A2408"
              emissiveIntensity={0.10}
              roughness={0.38}
              metalness={0.66}
              envMapIntensity={0.82}
            />
          </mesh>

          {/* Seamless Ivory Neck Linen + Brushed-Bronze Mantle Collar (zero dark slicing gap!) */}
          <mesh position={[0, 1.388, -0.008]} rotation={[0.08, 0, 0]}>
            <cylinderGeometry args={[0.122, 0.150, 0.095, 24]} />
            <meshStandardMaterial color="#D4C9B2" roughness={0.94} metalness={0.0} envMapIntensity={0.32} />
          </mesh>
          <mesh position={[0, 1.382, -0.008]} rotation={[Math.PI * 0.5 + 0.08, 0, 0]}>
            <torusGeometry args={[0.132, 0.014, 10, 28]} />
            <meshStandardMaterial color="#CBA55C" roughness={0.40} metalness={0.68} envMapIntensity={0.78} />
          </mesh>

          {/* Iconic Trailing Silk Scarf Ribbon (travelling-wave shader pinned at neck) */}
          <mesh geometry={geoms.scarfGeo} material={scarfMat} />

          {/* Brass Cloak Clasp */}
          <mesh position={[0, 1.31, 0.185]}>
            <cylinderGeometry args={[0.032, 0.032, 0.02, 16]} />
            <meshStandardMaterial color="#D8B362" roughness={0.28} metalness={0.88} />
          </mesh>

          {/* Sculpted Matte Heavy-Wool Alabaster Hood & Deep Recessed Warm-Charcoal Visor */}
          <group ref={headRef}>
            <mesh geometry={geoms.hoodGeo} castShadow receiveShadow>
              <meshPhysicalMaterial
                map={fabrics.cowlAlbedo}
                normalMap={pbr.fabricNormal}
                normalScale={new THREE.Vector2(0.44, 0.44)}
                roughnessMap={pbr.fabricRoughness}
                vertexColors
                color="#ECE4D4"
                roughness={1.0}
                metalness={0.0}
                sheen={0.42}
                sheenRoughness={0.84}
                sheenColor="#F2E9D6"
                envMapIntensity={0.32}
              />
            </mesh>
            <mesh geometry={geoms.faceShadowGeo} position={[0, 1.52, 0.068]}>
              <meshStandardMaterial color="#2C241E" roughness={0.96} metalness={0.0} />
            </mesh>
          </group>

          {/* Right Sleeve & Leather Gloved Hand Reaching Out to Grip Shepherd Crook */}
          <mesh geometry={geoms.crookGeo} castShadow>
            <meshStandardMaterial color="#CFA85C" roughness={0.28} metalness={0.88} />
          </mesh>
          <mesh position={[-0.24, 1.14, 0.16]} rotation={[Math.PI * 0.44, -0.58, 0.14]} castShadow>
            <cylinderGeometry args={[0.048, 0.036, 0.28, 12]} />
            <meshStandardMaterial
              color="#741E1B"
              normalMap={pbr.fabricNormal}
              normalScale={new THREE.Vector2(0.42, 0.42)}
              roughnessMap={pbr.fabricRoughness}
              roughness={1.0}
            />
          </mesh>
          <mesh position={[-0.33, 1.155, 0.23]} rotation={[Math.PI * 0.44, -0.58, 0.14]}>
            <cylinderGeometry args={[0.038, 0.038, 0.032, 12]} />
            <meshStandardMaterial color="#D4AF63" roughness={0.34} metalness={0.84} />
          </mesh>
          <mesh position={[-0.36, 1.16, 0.25]}>
            <sphereGeometry args={[0.036, 10, 8]} />
            <meshStandardMaterial color="#2C241E" roughness={0.84} />
          </mesh>

          <group ref={lanternPivotRef} position={[-0.50, 1.35, 0.44]}>
            {/* Hanging brass bail */}
            <mesh position={[0, -0.055, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 0.11, 8]} />
              <meshStandardMaterial color="#DAB462" roughness={0.24} metalness={0.90} envMapIntensity={1.25} />
            </mesh>
            {/* Outer gimbal ring */}
            <mesh position={[0, -0.20, 0]} rotation={[0, Math.PI * 0.25, 0]}>
              <torusGeometry args={[0.135, 0.011, 8, 24]} />
              <meshStandardMaterial color="#D2AB5C" roughness={0.24} metalness={0.90} envMapIntensity={1.25} />
            </mesh>
            {/* Domed brass cap + top finial ring */}
            <mesh position={[0, -0.115, 0]}>
              <coneGeometry args={[0.095, 0.068, 6]} />
              <meshStandardMaterial color="#D2AB5C" roughness={0.26} metalness={0.88} envMapIntensity={1.22} />
            </mesh>
            <mesh position={[0, -0.072, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <torusGeometry args={[0.022, 0.005, 8, 16]} />
              <meshStandardMaterial color="#DAB462" roughness={0.24} metalness={0.90} envMapIntensity={1.25} />
            </mesh>
            {/* Base cup + stepped finial tip */}
            <mesh position={[0, -0.285, 0]}>
              <cylinderGeometry args={[0.072, 0.054, 0.036, 6]} />
              <meshStandardMaterial color="#D2AB5C" roughness={0.26} metalness={0.88} envMapIntensity={1.22} />
            </mesh>
            <mesh position={[0, -0.322, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.024, 0.042, 8]} />
              <meshStandardMaterial color="#D2AB5C" roughness={0.26} metalness={0.88} envMapIntensity={1.22} />
            </mesh>
            {/* 6 Hexagonal brass cage mullions */}
            {[0, 1, 2, 3, 4, 5].map((m) => {
              const a = (m / 6) * Math.PI * 2;
              return (
                <mesh key={`mul-${m}`} position={[Math.cos(a) * 0.074, -0.20, Math.sin(a) * 0.074]}>
                  <cylinderGeometry args={[0.007, 0.007, 0.15, 6]} />
                  <meshStandardMaterial color="#DFBA6A" roughness={0.24} metalness={0.90} envMapIntensity={1.28} />
                </mesh>
              );
            })}
            {/* Frosted glass inner sleeve + warm luminous filament bead */}
            <mesh position={[0, -0.20, 0]}>
              <cylinderGeometry args={[0.056, 0.052, 0.13, 14]} />
              <meshStandardMaterial
                ref={lanternCoreMatRef}
                color="#FFF3D1"
                emissive="#FFBA5E"
                emissiveIntensity={1.5}
                roughness={0.24}
                metalness={0.0}
                transparent
                opacity={0.86}
              />
            </mesh>
            <mesh position={[0, -0.195, 0]}>
              <sphereGeometry args={[0.024, 10, 8]} />
              <meshBasicMaterial color="#FFF8DF" />
            </mesh>
            {/* Warm inner flickering flame glow sprite + soft golden halo aura */}
            <sprite position={[0, -0.19, 0]} scale={[0.18, 0.21, 1]}>
              <spriteMaterial
                map={pbr.softGlowSprite}
                color="#FFD27A"
                transparent
                opacity={0.82}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </sprite>
            <sprite position={[0, -0.195, 0]} scale={[0.42, 0.42, 1]}>
              <spriteMaterial
                map={pbr.softGlowSprite}
                color="#FFB654"
                transparent
                opacity={0.26}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </sprite>
            {/* Balanced local pointLight illuminating stair treads without blowing out nearby credenza */}
            <pointLight
              ref={lanternLightRef}
              position={[0, -0.20, 0]}
              color="#FFBE6B"
              intensity={2.2}
              distance={7.5}
              decay={2.0}
            />
          </group>
        </group>
      </group>
    </group>
  );
};
