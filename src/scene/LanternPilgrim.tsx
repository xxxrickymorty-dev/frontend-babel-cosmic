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
  cloakNormal: THREE.CanvasTexture;
  cowlAlbedo: THREE.CanvasTexture;
  cowlNormal: THREE.CanvasTexture;
  scarfAlbedo: THREE.CanvasTexture;
  dispose: () => void;
}

/** High-craft 512x512 procedural woven wool, raw silk linen & gold-thread tapestry borders for Lantern Pilgrim */
function createPilgrimFabricTextures(): PilgrimFabricTextures {
  const S = 512;

  const mkCanvas = () => {
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    return c;
  };

  // Helper: subtle normal map from height canvas
  const buildNormalFromHeight = (heightData: Float32Array, strength = 1.6): THREE.CanvasTexture => {
    const nc = mkCanvas();
    const nctx = nc.getContext('2d')!;
    const img = nctx.createImageData(S, S);
    for (let y = 0; y < S; y++) {
      const ym = (y - 1 + S) % S;
      const yp = (y + 1) % S;
      for (let x = 0; x < S; x++) {
        const xm = (x - 1 + S) % S;
        const xp = (x + 1) % S;
        const dx = (heightData[y * S + xp] - heightData[y * S + xm]) * strength;
        const dy = (heightData[yp * S + x] - heightData[ym * S + x]) * strength;
        const len = Math.hypot(dx, dy, 1);
        const i = (y * S + x) * 4;
        img.data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
        img.data[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
        img.data[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
        img.data[i + 3] = 255;
      }
    }
    nctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(nc);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  };

  // 1. Cloak: deep cinnabar-terracotta smooth matte wool (ZERO diagonal moire!) + woven antique-gold geometric hem tapestry
  const cc = mkCanvas();
  const cctx = cc.getContext('2d')!;
  const cHeight = new Float32Array(S * S);

  cctx.fillStyle = '#9A432D';
  cctx.fillRect(0, 0, S, S);
  const cImg = cctx.getImageData(0, 0, S, S);
  for (let y = 0; y < S; y++) {
    const v = 1 - y / S; // 0 = hem bottom, 1 = collar top
    for (let x = 0; x < S; x++) {
      // Soft low-frequency felted wool variation (zero high-frequency aliasing/moire!)
      const felt = Math.sin(x * 0.11 + Math.cos(y * 0.08) * 1.4) * 0.022 + Math.cos(y * 0.13) * 0.014;
      const u = (x / S) * Math.PI * 2;
      const pleatAO = 0.87 + 0.13 * Math.sin(u * 5.0) + 0.045 * Math.cos(u * 9.0 + 0.4);
      const hemShade = 0.82 + 0.18 * Math.min(1, v / 0.24);
      cHeight[y * S + x] = felt * 6.0 + Math.sin(u * 5.0) * 0.18;

      const idx = (y * S + x) * 4;
      const mult = pleatAO * hemShade + felt;
      cImg.data[idx] = Math.max(0, Math.min(255, Math.round(154 * mult)));
      cImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(67 * mult)));
      cImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(45 * mult)));
      cImg.data[idx + 3] = 255;
    }
  }
  cctx.putImageData(cImg, 0, 0);

  // Woven gold-thread geometric tapestry border along lower hem (y: 432..492 -> v: 0.04..0.16)
  cctx.fillStyle = '#5E2417';
  cctx.fillRect(0, 428, S, 64);
  cctx.fillStyle = '#D4AF63';
  cctx.fillRect(0, 426, S, 4);
  cctx.fillRect(0, 434, S, 2);
  cctx.fillRect(0, 488, S, 4);
  cctx.fillRect(0, 482, S, 2);
  // Repeating woven diamond & Greek-key fret motifs
  const cellW = 32;
  cctx.strokeStyle = '#DFC078';
  cctx.lineWidth = 2.6;
  for (let x = 0; x < S; x += cellW) {
    const cx = x + cellW * 0.5;
    const cy = 459;
    cctx.beginPath();
    cctx.moveTo(cx, cy - 15);
    cctx.lineTo(cx + 12, cy);
    cctx.lineTo(cx, cy + 15);
    cctx.lineTo(cx - 12, cy);
    cctx.closePath();
    cctx.stroke();
    cctx.fillStyle = '#E8CA86';
    cctx.beginPath();
    cctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
    cctx.fill();
    // Subtle dark-burgundy border notch
    cctx.fillStyle = '#D4AF63';
    cctx.fillRect(x + 1, cy - 2, 4, 4);
  }
  // Raise border thread slightly in normal map
  for (let y = 426; y < 492; y++) {
    for (let x = 0; x < S; x++) {
      cHeight[y * S + x] += 0.35;
    }
  }

  const cloakAlbedo = new THREE.CanvasTexture(cc);
  cloakAlbedo.colorSpace = THREE.SRGBColorSpace;
  cloakAlbedo.wrapS = THREE.RepeatWrapping;
  cloakAlbedo.wrapT = THREE.ClampToEdgeWrapping;
  cloakAlbedo.anisotropy = 4;
  cloakAlbedo.needsUpdate = true;
  const cloakNormal = buildNormalFromHeight(cHeight, 1.5);

  // 2. Cowl: warm unbleached raw silk/linen with delicate slubbed weave & antique-gold yoke embroidery
  const lc = mkCanvas();
  const lctx = lc.getContext('2d')!;
  const lHeight = new Float32Array(S * S);
  const lImg = lctx.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    const v = 1 - y / S;
    for (let x = 0; x < S; x++) {
      const warp = Math.sin(x * 1.15) * 0.35;
      const weft = Math.cos(y * 1.08) * 0.35;
      const slub = Math.sin(x * 0.08 + y * 0.04) * 0.12 + Math.cos(y * 0.24) * 0.08;
      const u = (x / S) * Math.PI * 2;
      const foldAO = 0.91 + 0.09 * Math.sin(u * 3.0);
      const neckShade = 0.88 + 0.12 * (1 - Math.abs(v - 0.55));
      lHeight[y * S + x] = warp * 0.4 + weft * 0.4 + slub;
      const mult = foldAO * neckShade + (warp + weft) * 0.025;
      const idx = (y * S + x) * 4;
      lImg.data[idx] = Math.max(0, Math.min(255, Math.round(241 * mult)));
      lImg.data[idx + 1] = Math.max(0, Math.min(255, Math.round(233 * mult)));
      lImg.data[idx + 2] = Math.max(0, Math.min(255, Math.round(216 * mult)));
      lImg.data[idx + 3] = 255;
    }
  }
  lctx.putImageData(lImg, 0, 0);
  // Subtle antique-gold embroidered shoulder trim along lower cowl hem
  lctx.fillStyle = '#C9A761';
  lctx.fillRect(0, 468, S, 4);
  lctx.fillRect(0, 480, S, 3);
  for (let x = 0; x < S; x += 24) {
    lctx.beginPath();
    lctx.arc(x + 12, 456, 2.8, 0, Math.PI * 2);
    lctx.fill();
  }
  // Delicate collar embroidery line near top neck opening
  lctx.fillStyle = 'rgba(184, 146, 78, 0.72)';
  lctx.fillRect(0, 56, S, 3);

  const cowlAlbedo = new THREE.CanvasTexture(lc);
  cowlAlbedo.colorSpace = THREE.SRGBColorSpace;
  cowlAlbedo.wrapS = THREE.RepeatWrapping;
  cowlAlbedo.wrapT = THREE.ClampToEdgeWrapping;
  cowlAlbedo.anisotropy = 4;
  cowlAlbedo.needsUpdate = true;
  const cowlNormal = buildNormalFromHeight(lHeight, 1.35);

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
    cloakNormal,
    cowlAlbedo,
    cowlNormal,
    scarfAlbedo,
    dispose: () => {
      cloakAlbedo.dispose();
      cloakNormal.dispose();
      cowlAlbedo.dispose();
      cowlNormal.dispose();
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
    // 1. Draped outer terracotta cloak mantle (BOTTOM y=0.26 -> TOP collar y=1.34)
    const cloakPts = [
      new THREE.Vector2(0.425, 0.26),
      new THREE.Vector2(0.385, 0.44),
      new THREE.Vector2(0.33, 0.68),
      new THREE.Vector2(0.285, 0.94),
      new THREE.Vector2(0.265, 1.16),
      new THREE.Vector2(0.215, 1.29),
      new THREE.Vector2(0.115, 1.35),
    ];
    const outerCloakGeo = new THREE.LatheGeometry(cloakPts, 36);
    const cPos = outerCloakGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const x = cPos.getX(i);
      const y = cPos.getY(i);
      const z = cPos.getZ(i);
      const theta = Math.atan2(z, x);
      const hemW = 1.0 - THREE.MathUtils.smoothstep(y, 0.26, 1.28);
      // Deeper organic vertical drapery pleats
      const flute =
        Math.sin(theta * 5.0) * 0.028 * hemW +
        Math.cos(theta * 9.0 + 0.4) * 0.015 * hemW +
        Math.sin(theta * 3.0) * 0.018 * hemW;
      // Noble swept-back Journey cape silhouette
      const r = Math.hypot(x, z);
      const backMask = z < 0 ? (-z / Math.max(0.08, r)) : 0;
      const frontMask = z > 0 ? (z / Math.max(0.08, r)) : 0;
      const backSweep = (0.19 * backMask - 0.045 * frontMask) * hemW;
      if (r > 0.01) {
        const scale = (r + flute) / r;
        const nx = x * scale;
        const nz = z * scale - backSweep;
        cPos.setX(i, nx);
        cPos.setZ(i, nz);
      }
    }
    outerCloakGeo.computeVertexNormals();

    // Conformed gold-braid hem ribbon strictly stride-sampling the bottom Lathe ring (j=0) for zero seam kinks
    const hemRingPts: THREE.Vector3[] = [];
    const cloakStride = cloakPts.length;
    for (let seg = 0; seg < 36; seg++) {
      const idx = seg * cloakStride;
      hemRingPts.push(new THREE.Vector3(cPos.getX(idx), cPos.getY(idx) + 0.008, cPos.getZ(idx)));
    }
    const hemTrimCurve = new THREE.CatmullRomCurve3(hemRingPts, true);
    const hemTrimGeo = new THREE.TubeGeometry(hemTrimCurve, 48, 0.011, 8, true);

    // 2. Inner ivory tunic column (BOTTOM -> TOP)
    const tunicPts = [
      new THREE.Vector2(0.27, 0.34),
      new THREE.Vector2(0.23, 0.54),
      new THREE.Vector2(0.185, 0.86),
      new THREE.Vector2(0.165, 1.18),
      new THREE.Vector2(0.095, 1.33),
    ];
    const innerTunicGeo = new THREE.LatheGeometry(tunicPts, 28);

    // 3. Softly draped ivory-parchment shoulder capelet / cowl (BOTTOM -> TOP, flowing S-curve — zero rigid mushroom shelf!)
    const cowlPts = [
      new THREE.Vector2(0.325, 1.00),
      new THREE.Vector2(0.315, 1.10),
      new THREE.Vector2(0.285, 1.21),
      new THREE.Vector2(0.235, 1.31),
      new THREE.Vector2(0.16, 1.38),
      new THREE.Vector2(0.105, 1.43),
    ];
    const cowlGeo = new THREE.LatheGeometry(cowlPts, 32);
    const cwPos = cowlGeo.attributes.position;
    for (let i = 0; i < cwPos.count; i++) {
      const x = cwPos.getX(i);
      const y = cwPos.getY(i);
      const z = cwPos.getZ(i);
      const theta = Math.atan2(z, x);
      const w = 1.0 - THREE.MathUtils.smoothstep(y, 1.00, 1.36);
      const drop = Math.sin(theta * 3.0) * 0.032 * w + (z < 0 ? -0.065 * w : 0.015 * w);
      cwPos.setY(i, y + drop);
      cwPos.setZ(i, z - (z < 0 ? 0.045 * w : 0));
    }
    cowlGeo.computeVertexNormals();

    // 4. Smooth sculpted matte alabaster hood silhouette (BOTTOM -> TOP so outward normals NEVER invert!)
    const hoodPts = [
      new THREE.Vector2(0.105, 1.37),
      new THREE.Vector2(0.122, 1.44),
      new THREE.Vector2(0.132, 1.54),
      new THREE.Vector2(0.112, 1.635),
      new THREE.Vector2(0.056, 1.695),
      new THREE.Vector2(0.0, 1.725),
    ];
    const hoodGeo = new THREE.LatheGeometry(hoodPts, 28);
    const hPos = hoodGeo.attributes.position;
    for (let i = 0; i < hPos.count; i++) {
      const y = hPos.getY(i);
      const z = hPos.getZ(i);
      const topW = THREE.MathUtils.smoothstep(y, 1.40, 1.72);
      hPos.setZ(i, z - topW * 0.075);
      // Slight graceful taper narrowing forward crest
      if (z > 0.04) {
        hPos.setZ(i, hPos.getZ(i) + Math.sin(topW * Math.PI) * 0.018);
      }
    }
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

    // Conformed brushed-bronze capelet lower hem trim strictly sampling bottom ring (j=0) of LatheGeometry
    const cowlRimPts: THREE.Vector3[] = [];
    const cowlRingStride = cowlPts.length;
    for (let seg = 0; seg < 32; seg++) {
      const idx = seg * cowlRingStride;
      cowlRimPts.push(new THREE.Vector3(cwPos.getX(idx), cwPos.getY(idx) + 0.004, cwPos.getZ(idx)));
    }
    const cowlTrimGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cowlRimPts, true), 40, 0.009, 8, true);

    // Dark-warm recessed shadow visor (deep forward inside hood opening — zero black skull from behind!)
    const faceShadowGeo = new THREE.SphereGeometry(0.072, 16, 12);
    faceShadowGeo.scale(0.84, 1.02, 0.56);

    // Slimmer museum-grade chamfered ankle boot whose SOLE sits strictly at local y = 0.0
    const bootShape = new THREE.Shape();
    bootShape.moveTo(-0.062, 0.0);
    bootShape.lineTo(0.132, 0.0);
    bootShape.quadraticCurveTo(0.156, 0.014, 0.146, 0.042);
    bootShape.lineTo(0.042, 0.088);
    bootShape.lineTo(0.036, 0.18);
    bootShape.lineTo(-0.056, 0.18);
    bootShape.lineTo(-0.066, 0.06);
    bootShape.closePath();
    const bootGeo = new THREE.ExtrudeGeometry(bootShape, {
      depth: 0.076,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.006,
      bevelSegments: 2,
    });
    bootGeo.translate(0, 0, -0.038);
    bootGeo.rotateY(-Math.PI * 0.5);
    bootGeo.computeBoundingBox();
    bootGeo.translate(0, -bootGeo.boundingBox!.min.y, 0);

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
      bootGeo,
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

  // Velvety heritage cinnabar-terracotta woven wool cloak material with gold tapestry hem
  const cloakMat = useMemo(() => {
    const mat = new THREE.MeshPhysicalMaterial({
      map: fabrics.cloakAlbedo,
      normalMap: fabrics.cloakNormal,
      normalScale: new THREE.Vector2(0.14, 0.14),
      color: '#FFFFFF',
      roughness: 0.92,
      metalness: 0.0,
      sheen: 0.55,
      sheenRoughness: 0.88,
      sheenColor: new THREE.Color('#E8C7AA'),
      side: THREE.DoubleSide,
    });
    attachCloakWindShader(mat, 'lantern-pilgrim-cloak-sway-v4');
    return mat;
  }, [fabrics.cloakAlbedo, fabrics.cloakNormal, cloakUniforms]);

  // Matched brushed-gold hem braid sharing identical wind-ripple vertex shader
  const hemTrimMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: '#D4AF63',
      roughness: 0.34,
      metalness: 0.88,
    });
    attachCloakWindShader(mat, 'lantern-pilgrim-hem-sway-v2');
    return mat;
  }, [cloakUniforms]);

  // Travelling-wave woven silk scarf shader pinned cleanly at the neck (y >= 1.32)
  const scarfMat = useMemo(() => {
    const mat = new THREE.MeshPhysicalMaterial({
      map: fabrics.scarfAlbedo,
      color: '#FFFFFF',
      roughness: 0.78,
      metalness: 0.08,
      sheen: 0.58,
      sheenRoughness: 0.68,
      sheenColor: new THREE.Color('#E8A68C'),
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
      const flicker = 1.0 + Math.sin(t * 7.3) * 0.04 + Math.cos(t * 13.1) * 0.025;
      const lightStrength = realm.atmosphere.isLightBg ? 2.2 : 5.4;
      if (lanternLightRef.current) {
        lanternLightRef.current.color.copy(lanternColorTmp);
        lanternLightRef.current.intensity = lightStrength * flicker;
      }
      if (lanternCoreMatRef.current) {
        lanternCoreMatRef.current.emissive.copy(lanternColorTmp);
        lanternCoreMatRef.current.emissiveIntensity = 1.45 * flicker;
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
              <mesh geometry={geoms.bootGeo} position={[0, -ANKLE_HEIGHT, 0]} castShadow receiveShadow>
                <meshStandardMaterial color="#2A2622" roughness={0.76} metalness={0.14} />
              </mesh>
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
              <mesh geometry={geoms.bootGeo} position={[0, -ANKLE_HEIGHT, 0]} castShadow receiveShadow>
                <meshStandardMaterial color="#2A2622" roughness={0.76} metalness={0.14} />
              </mesh>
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

          {/* Softly Draped Raw Silk Linen Shoulder Capelet with embroidered antique-gold yoke */}
          <mesh geometry={geoms.cowlGeo} castShadow receiveShadow>
            <meshPhysicalMaterial
              map={fabrics.cowlAlbedo}
              normalMap={fabrics.cowlNormal}
              normalScale={new THREE.Vector2(0.32, 0.32)}
              color="#FFFFFF"
              roughness={0.91}
              metalness={0.0}
              sheen={0.42}
              sheenRoughness={0.86}
              sheenColor="#F6F1E6"
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Conformed Brushed-Bronze Capelet Hem Trim */}
          <mesh geometry={geoms.cowlTrimGeo}>
            <meshStandardMaterial color="#B89652" roughness={0.38} metalness={0.82} />
          </mesh>

          {/* Seamless Ivory Neck Linen + Brushed-Bronze Mantle Collar (zero dark slicing gap!) */}
          <mesh position={[0, 1.388, -0.008]} rotation={[0.08, 0, 0]}>
            <cylinderGeometry args={[0.122, 0.150, 0.095, 24]} />
            <meshStandardMaterial color="#DFD6C2" roughness={0.90} metalness={0.0} />
          </mesh>
          <mesh position={[0, 1.382, -0.008]} rotation={[Math.PI * 0.5 + 0.08, 0, 0]}>
            <torusGeometry args={[0.132, 0.014, 10, 28]} />
            <meshStandardMaterial color="#C8A866" roughness={0.36} metalness={0.84} />
          </mesh>

          {/* Iconic Trailing Silk Scarf Ribbon (travelling-wave shader pinned at neck) */}
          <mesh geometry={geoms.scarfGeo} material={scarfMat} />

          {/* Brass Cloak Clasp */}
          <mesh position={[0, 1.31, 0.185]}>
            <cylinderGeometry args={[0.032, 0.032, 0.02, 16]} />
            <meshStandardMaterial color="#D4AF63" roughness={0.3} metalness={0.88} />
          </mesh>

          {/* Sculpted Matte Alabaster-Parchment Hood (outward normals!) & Deep Recessed Warm-Charcoal Visor */}
          <group ref={headRef}>
            <mesh geometry={geoms.hoodGeo} castShadow receiveShadow>
              <meshPhysicalMaterial
                map={fabrics.cowlAlbedo}
                normalMap={fabrics.cowlNormal}
                normalScale={new THREE.Vector2(0.24, 0.24)}
                color="#F2ECE0"
                roughness={0.90}
                metalness={0.0}
                sheen={0.38}
                sheenRoughness={0.88}
                sheenColor="#F8F4EC"
              />
            </mesh>
            <mesh geometry={geoms.faceShadowGeo} position={[0, 1.52, 0.068]}>
              <meshStandardMaterial color="#2C241E" roughness={0.96} metalness={0.0} />
            </mesh>
          </group>

          {/* Right Sleeve & Leather Gloved Hand Reaching Out to Grip Shepherd Crook */}
          <mesh geometry={geoms.crookGeo} castShadow>
            <meshStandardMaterial color="#C6A96C" roughness={0.32} metalness={0.86} />
          </mesh>
          <mesh position={[-0.24, 1.14, 0.16]} rotation={[Math.PI * 0.44, -0.58, 0.14]} castShadow>
            <cylinderGeometry args={[0.048, 0.036, 0.28, 12]} />
            <meshStandardMaterial color="#8E3F2B" roughness={0.9} />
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
              <meshStandardMaterial color="#D4AF63" roughness={0.28} metalness={0.88} />
            </mesh>
            {/* Outer gimbal ring */}
            <mesh position={[0, -0.20, 0]} rotation={[0, Math.PI * 0.25, 0]}>
              <torusGeometry args={[0.135, 0.011, 8, 24]} />
              <meshStandardMaterial color="#C6A96C" roughness={0.28} metalness={0.88} />
            </mesh>
            {/* Domed brass cap + top finial ring */}
            <mesh position={[0, -0.115, 0]}>
              <coneGeometry args={[0.095, 0.068, 6]} />
              <meshStandardMaterial color="#C6A96C" roughness={0.3} metalness={0.86} />
            </mesh>
            <mesh position={[0, -0.072, 0]} rotation={[0, Math.PI * 0.5, 0]}>
              <torusGeometry args={[0.022, 0.005, 8, 16]} />
              <meshStandardMaterial color="#D4AF63" roughness={0.28} metalness={0.88} />
            </mesh>
            {/* Base cup + stepped finial tip */}
            <mesh position={[0, -0.285, 0]}>
              <cylinderGeometry args={[0.072, 0.054, 0.036, 6]} />
              <meshStandardMaterial color="#C6A96C" roughness={0.32} metalness={0.86} />
            </mesh>
            <mesh position={[0, -0.322, 0]} rotation={[Math.PI, 0, 0]}>
              <coneGeometry args={[0.024, 0.042, 8]} />
              <meshStandardMaterial color="#C6A96C" roughness={0.3} metalness={0.86} />
            </mesh>
            {/* 6 Hexagonal brass cage mullions */}
            {[0, 1, 2, 3, 4, 5].map((m) => {
              const a = (m / 6) * Math.PI * 2;
              return (
                <mesh key={`mul-${m}`} position={[Math.cos(a) * 0.074, -0.20, Math.sin(a) * 0.074]}>
                  <cylinderGeometry args={[0.007, 0.007, 0.15, 6]} />
                  <meshStandardMaterial color="#D4AF63" roughness={0.3} metalness={0.88} />
                </mesh>
              );
            })}
            {/* Frosted glass inner sleeve + warm luminous filament bead */}
            <mesh position={[0, -0.20, 0]}>
              <cylinderGeometry args={[0.056, 0.052, 0.13, 14]} />
              <meshStandardMaterial
                ref={lanternCoreMatRef}
                color="#FFF5D9"
                emissive="#FFBE6B"
                emissiveIntensity={1.42}
                roughness={0.28}
                metalness={0.0}
                transparent
                opacity={0.84}
              />
            </mesh>
            <mesh position={[0, -0.195, 0]}>
              <sphereGeometry args={[0.022, 10, 8]} />
              <meshBasicMaterial color="#FFF9E6" />
            </mesh>
            {/* Warm inner flickering flame glow sprite */}
            <sprite position={[0, -0.19, 0]} scale={[0.16, 0.19, 1]}>
              <spriteMaterial
                map={pbr.softGlowSprite}
                color="#FFD888"
                transparent
                opacity={0.78}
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
