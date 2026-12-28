import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { SPIRAL_CONFIG } from '../../world/contracts';
import { getProceduralPBRSuite } from '../pbrTextures';
import {
  createInkWashMountainMaterial,
  createOceanSurfaceMaterial,
  createUnderwaterCausticsMaterial,
  createVolumetricBeamMaterial,
} from '../CosmicShaders';
import {
  BRUSHED_BRASS_HEX,
  CulledFloor,
  FH,
  InstancedFormaPavilions,
  PavilionTransform,
  SOFT_CURB_NORMAL_SCALE,
  STONE_NORMAL_SCALE,
  buildAnimatedWaterfallMaterial,
  buildBoulderSkirtGeometry,
  buildChamferedObeliskShaftGeometry,
  buildCleanRingSlabGeometry,
  buildFeatheredMistBandMaterial,
  buildFlutedColumnShaftGeo,
  buildFoliageTuftGeo,
  buildPitchedEaveRoofGeo,
  buildSculptedBookcaseFootingGeo,
  buildTaperedKelpClusterGeo,
  createGlareNodeTexture,
  createLanternFlameTexture,
  createMistBandTexture,
  createStainedGlassTexture,
  createWaterRippleNormalTexture,
  getSeabedHeight,
  isFloorNear,
  useDispose,
} from './shared';

/** Procedural woven Homeric Greek linen sail texture with terracotta meander/stripe border */
function createGreekSailTexture(): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#E9E2CE');
  bg.addColorStop(0.6, '#DFD7C2');
  bg.addColorStop(1, '#B4B5AE');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Fine woven linen grid & vertical seam creases
  ctx.strokeStyle = 'rgba(130, 118, 96, 0.16)';
  ctx.lineWidth = 1;
  for (let i = 0; i < w; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
  }
  for (let j = 0; j < h; j += 8) {
    ctx.beginPath();
    ctx.moveTo(0, j);
    ctx.lineTo(w, j);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(92, 82, 66, 0.25)';
  ctx.lineWidth = 2;
  for (const sx of [64, 128, 192]) {
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, h);
    ctx.stroke();
  }

  // Terracotta Homeric border stripes & Greek key meander band
  ctx.fillStyle = '#9E3E2E';
  ctx.fillRect(0, 18, w, 12);
  ctx.fillRect(0, 56, w, 8);
  ctx.fillRect(0, h - 46, w, 12);
  ctx.strokeStyle = '#9E3E2E';
  ctx.lineWidth = 3;
  for (let x = 8; x < w - 16; x += 24) {
    ctx.strokeRect(x, 34, 16, 16);
    ctx.beginPath();
    ctx.moveTo(x + 4, 42);
    ctx.lineTo(x + 12, 42);
    ctx.lineTo(x + 12, 48);
    ctx.stroke();
  }
  // Faint central Aegean solar-eye emblem
  ctx.strokeStyle = 'rgba(158, 62, 46, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.52, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(158, 62, 46, 0.28)';
  ctx.beginPath();
  ctx.arc(w * 0.5, h * 0.52, 16, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 1F · 荷马 · 爱琴深海 (Sculpted sunken Greek trireme + ruined colonnade + amphorae + fish school) */
export const Floor01HomerSea: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const rippleNormal = useMemo(() => createWaterRippleNormalTexture(), []);
  const sailTex = useMemo(() => createGreekSailTexture(), []);
  const calmSandNormalScale = useMemo(() => new THREE.Vector2(0.55, 0.55), []);
  const causticsMat = useMemo(() => createUnderwaterCausticsMaterial(), []);
  const oceanSurfaceMat = useMemo(() => createOceanSurfaceMaterial(), []);
  const beamMat = useMemo(() => createVolumetricBeamMaterial('#B8F6FA', 0.13, 2.6), []);

  const bubblesRef = useRef<THREE.InstancedMesh>(null);
  const rocksRef = useRef<THREE.InstancedMesh>(null);
  const rockSkirtsRef = useRef<THREE.InstancedMesh>(null);
  const kelpRef = useRef<THREE.InstancedMesh>(null);
  const fishRef = useRef<THREE.InstancedMesh>(null);
  const amphoraeRef = useRef<THREE.InstancedMesh>(null);

  const bubbleCount = 110;
  const rockCount = 38;
  const kelpCount = 62;
  const fishCount = 34;
  const amphoraCount = 14;

  const {
    seabedGeo,
    causticsGeo,
    boulderGeo,
    boulderSkirtGeo,
    kelpGeo,
    footingGeo,
    flutedColGeo,
    sailGeo,
    amphoraGeo,
    fishGeo,
    bubbleGeo,
  } = useMemo(() => {
    const sGeo = new THREE.RingGeometry(0.001, 80, 88, 42);
    sGeo.rotateX(-Math.PI / 2);
    const sPos = sGeo.attributes.position;
    const sUv = sGeo.attributes.uv;
    for (let i = 0; i < sPos.count; i++) {
      const x = sPos.getX(i);
      const z = sPos.getZ(i);
      sPos.setY(i, getSeabedHeight(x, z));
      sUv.setXY(i, x * 0.34 + 0.5, z * 0.34 + 0.5);
    }
    sUv.needsUpdate = true;
    sGeo.computeVertexNormals();

    const cGeo = new THREE.RingGeometry(0.001, 36, 64, 24);
    cGeo.rotateX(-Math.PI / 2);
    const cPos = cGeo.attributes.position;
    const cUv = cGeo.attributes.uv;
    for (let i = 0; i < cPos.count; i++) {
      const x = cPos.getX(i);
      const z = cPos.getZ(i);
      cPos.setY(i, getSeabedHeight(x, z) + 0.045);
      cUv.setXY(i, x / 72 + 0.5, z / 72 + 0.5);
    }
    cUv.needsUpdate = true;
    cGeo.computeVertexNormals();

    const bGeo = new THREE.SphereGeometry(1, 20, 14);
    const bPos = bGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const x = bPos.getX(i);
      const y = bPos.getY(i);
      const z = bPos.getZ(i);
      const strata = (Math.round(Math.sin(y * 7.2 + x * 1.4) * 2.5) / 2.5) * 0.08;
      const ridge = 0.12 * Math.abs(Math.sin(x * 2.5 + z * 2.1)) * Math.cos(y * 2.2);
      const s = 1.0 + strata + ridge;
      bPos.setXYZ(i, x * s, (y < 0 ? y * 0.65 : y * 1.05) * s, z * s);
    }
    bGeo.computeVertexNormals();

    // Gently billowing tattered linen sail for the sunken trireme
    const slGeo = new THREE.PlaneGeometry(3.8, 3.2, 12, 12);
    const slPos = slGeo.attributes.position;
    for (let i = 0; i < slPos.count; i++) {
      const lx = slPos.getX(i);
      const ly = slPos.getY(i);
      const v = (ly + 1.6) / 3.2;
      const billow = Math.sin(v * Math.PI) * 0.72 + Math.cos(lx * 0.85) * 0.16;
      const fray = v < 0.2 ? Math.sin(lx * 4.5) * 0.28 * (0.2 - v) * 5.0 : 0;
      slPos.setXYZ(i, lx, ly + fray, billow);
    }
    slGeo.computeVertexNormals();

    // Classic Greek pointed-base terracotta amphora
    const aPts = [
      new THREE.Vector2(0.0, -0.45),
      new THREE.Vector2(0.09, -0.34),
      new THREE.Vector2(0.24, -0.05),
      new THREE.Vector2(0.26, 0.14),
      new THREE.Vector2(0.11, 0.28),
      new THREE.Vector2(0.1, 0.44),
      new THREE.Vector2(0.14, 0.48),
      new THREE.Vector2(0.09, 0.48),
    ];
    const amGeo = new THREE.LatheGeometry(aPts, 14);
    amGeo.computeVertexNormals();

    // Graceful tapered fish silhouette
    const fShape = new THREE.Shape();
    fShape.moveTo(0.28, 0);
    fShape.quadraticCurveTo(0.06, 0.11, -0.18, 0.03);
    fShape.lineTo(-0.34, 0.12);
    fShape.lineTo(-0.27, 0);
    fShape.lineTo(-0.34, -0.12);
    fShape.lineTo(-0.18, -0.03);
    fShape.quadraticCurveTo(0.06, -0.11, 0.28, 0);
    const fiGeo = new THREE.ShapeGeometry(fShape, 8);
    fiGeo.rotateY(Math.PI * 0.5);

    const fGeo = buildSculptedBookcaseFootingGeo(
      SPIRAL_CONFIG.ribbonRadius - 0.36,
      SPIRAL_CONFIG.ribbonRadius + 0.4,
      -5,
      36,
      40
    );

    return {
      seabedGeo: sGeo,
      causticsGeo: cGeo,
      boulderGeo: bGeo,
      boulderSkirtGeo: buildBoulderSkirtGeometry(20),
      kelpGeo: buildTaperedKelpClusterGeo(),
      footingGeo: fGeo,
      flutedColGeo: buildFlutedColumnShaftGeo(0.42, 0.34, 14, 10),
      sailGeo: slGeo,
      amphoraGeo: amGeo,
      fishGeo: fiGeo,
      bubbleGeo: new THREE.SphereGeometry(1, 10, 8),
    };
  }, []);

  useDispose([
    causticsMat,
    oceanSurfaceMat,
    beamMat,
    sailTex,
    seabedGeo,
    causticsGeo,
    boulderGeo,
    boulderSkirtGeo,
    kelpGeo,
    footingGeo,
    flutedColGeo,
    sailGeo,
    amphoraGeo,
    fishGeo,
    bubbleGeo,
  ]);

  const ruinTransforms: PavilionTransform[] = useMemo(() => {
    const degs = [22, 68, 122, 168, 208, 286, 338];
    return degs.map((deg, i) => {
      const a = (deg * Math.PI) / 180;
      const r = i === 2 || i === 3 ? 19.6 : 16.5 + (i % 3) * 1.2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const groundY = getSeabedHeight(x, z);
      // Lift flanking hero colonnade pavilions cleanly above credenza sightline
      const yLift = i === 2 || i === 3 ? 0.65 : -1.0;
      return {
        position: [x, groundY + yLift, z],
        rotation: [(i % 2 === 0 ? 1 : -1) * 0.055, -a + 0.4 + i * 0.2, (i % 3 === 0 ? -1 : 1) * 0.04],
        scale: i === 2 || i === 3 ? 1.56 : 1.4,
      };
    });
  }, []);

  const bubbleSeeds = useMemo(
    () =>
      Array.from({ length: bubbleCount }, (_, i) => ({
        r: 2.8 + ((i * 37) % 100) * 0.13,
        theta: (i * 2.39996) % (Math.PI * 2),
        y: (i * 0.43) % (FH - 0.8),
        speed: 0.24 + (i % 6) * 0.055,
        scale: 0.018 + (i % 5) * 0.008,
        wobble: i * 1.13,
      })),
    []
  );

  const kelpSeeds = useMemo(
    () =>
      Array.from({ length: kelpCount }, (_, i) => {
        const a = (i / kelpCount) * Math.PI * 2 + (i % 3) * 0.09;
        const r = 10.6 + (i % 6) * 1.85;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        return { x, z, a, baseY: getSeabedHeight(x, z) - 0.08, h: 1.9 + (i % 5) * 0.35, phase: i * 0.65 };
      }),
    []
  );

  const fishSeeds = useMemo(
    () =>
      Array.from({ length: fishCount }, (_, i) => ({
        angle0: 2.15 + (i % 17) * 0.055,
        radius: 12.2 + (i % 5) * 0.85,
        yBase: 3.1 + (i % 7) * 0.42,
        speed: 0.11 + (i % 4) * 0.018,
        phase: i * 0.72,
        scale: 0.78 + (i % 4) * 0.22,
      })),
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (rocksRef.current) {
      for (let i = 0; i < rockCount; i++) {
        const a = (i / rockCount) * Math.PI * 2 + (i % 3) * 0.1;
        const r = 10.2 + (i % 6) * 1.8;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const s = 0.72 + (i % 4) * 0.36;
        const gy = getSeabedHeight(x, z);
        dummy.position.set(x, gy - 0.42 * s, z);
        dummy.rotation.set((i % 5) * 0.08, a + i * 0.5, ((i + 2) % 5) * 0.06);
        dummy.scale.set(s * 1.24, s * 1.0, s * 1.08);
        dummy.updateMatrix();
        rocksRef.current.setMatrixAt(i, dummy.matrix);

        if (rockSkirtsRef.current) {
          dummy.position.set(x, gy - 0.14 * s, z);
          dummy.rotation.set(0, a + i * 0.5, 0);
          dummy.scale.set(s * 1.5, s * 0.55, s * 1.25);
          dummy.updateMatrix();
          rockSkirtsRef.current.setMatrixAt(i, dummy.matrix);
        }
      }
      rocksRef.current.instanceMatrix.needsUpdate = true;
      if (rockSkirtsRef.current) rockSkirtsRef.current.instanceMatrix.needsUpdate = true;
    }
    if (kelpRef.current) {
      const cols = [
        new THREE.Color('#1D5E57'),
        new THREE.Color('#246B62'),
        new THREE.Color('#19504D'),
        new THREE.Color('#2A7265'),
      ];
      for (let i = 0; i < kelpCount; i++) {
        kelpRef.current.setColorAt(i, cols[i % cols.length]);
      }
      if (kelpRef.current.instanceColor) kelpRef.current.instanceColor.needsUpdate = true;
    }
    if (amphoraeRef.current) {
      for (let i = 0; i < amphoraCount; i++) {
        const a = 2.0 + (i / amphoraCount) * Math.PI * 1.45;
        const r = 11.4 + (i % 4) * 1.45;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const gy = getSeabedHeight(x, z);
        dummy.position.set(x, gy + 0.24, z);
        dummy.rotation.set(i % 3 === 0 ? 1.15 : 0.24, a + i * 0.9, i % 2 === 0 ? 0.35 : -0.25);
        dummy.scale.setScalar(1.0 + (i % 3) * 0.22);
        dummy.updateMatrix();
        amphoraeRef.current.setMatrixAt(i, dummy.matrix);
      }
      amphoraeRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [dummy]);

  useFrame((state, delta) => {
    if (!isFloorNear(0, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    causticsMat.uniforms.uTime.value = t;
    oceanSurfaceMat.uniforms.uTime.value = t;

    if (bubblesRef.current) {
      for (let i = 0; i < bubbleCount; i++) {
        const b = bubbleSeeds[i];
        b.y += b.speed * dt;
        if (b.y > FH - 0.8) b.y = 0.25;
        const wob = Math.sin(t * 1.6 + b.wobble) * 0.08;
        dummy.position.set(
          Math.cos(b.theta + t * 0.04) * b.r + wob,
          b.y,
          Math.sin(b.theta + t * 0.04) * b.r
        );
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(b.scale * (0.9 + Math.sin(t * 2.2 + b.wobble) * 0.14));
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
        dummy.scale.set(0.92, k.h, 0.92);
        dummy.updateMatrix();
        kelpRef.current.setMatrixAt(i, dummy.matrix);
      }
      kelpRef.current.instanceMatrix.needsUpdate = true;
    }
    if (fishRef.current) {
      for (let i = 0; i < fishCount; i++) {
        const f = fishSeeds[i];
        const a = f.angle0 + t * f.speed;
        const rr = f.radius + Math.sin(t * 0.6 + f.phase) * 0.65;
        const fy = f.yBase + Math.sin(t * 1.15 + f.phase) * 0.28;
        dummy.position.set(Math.cos(a) * rr, fy, Math.sin(a) * rr);
        dummy.rotation.set(0, -a + Math.sin(t * 6.5 + f.phase) * 0.12, 0);
        dummy.scale.setScalar(f.scale);
        dummy.updateMatrix();
        fishRef.current.setMatrixAt(i, dummy.matrix);
      }
      fishRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  const beams = useMemo(
    () => [
      { pos: [4.2, FH * 0.45, 5.2] as [number, number, number], rot: [0.22, 0.2, -0.2] as [number, number, number], topR: 1.15, botR: 3.1 },
      { pos: [-5.6, FH * 0.45, 3.8] as [number, number, number], rot: [0.18, 0.4, -0.18] as [number, number, number], topR: 1.25, botR: 3.2 },
      { pos: [-4.2, FH * 0.45, -5.8] as [number, number, number], rot: [0.2, -0.2, -0.22] as [number, number, number], topR: 1.1, botR: 2.9 },
      { pos: [5.4, FH * 0.45, -4.4] as [number, number, number], rot: [0.22, 0.1, -0.16] as [number, number, number], topR: 1.05, botR: 2.8 },
    ],
    []
  );

  // Sculpted sunken Homeric Greek Trireme centered in open channel (2.52 rad), clear of flanking colonnade
  const shipA = 2.52;
  const shipX = Math.cos(shipA) * 15.6;
  const shipZ = Math.sin(shipA) * 15.6;
  const shipY = getSeabedHeight(shipX, shipZ);

  return (
    <CulledFloor floorIdx={0}>
      <mesh geometry={seabedGeo} receiveShadow>
        <meshStandardMaterial
          normalMap={rippleNormal}
          normalScale={calmSandNormalScale}
          color="#328191"
          roughness={0.86}
        />
      </mesh>
      <mesh geometry={footingGeo} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness}
          color="#B8C4BE"
          roughness={0.94}
        />
      </mesh>

      {/* Hero Homeric Greek Trireme lifted +0.35m above oak rail inside open channel (2.52 rad) */}
      <group position={[shipX, shipY + 2.0, shipZ]} rotation={[0.08, -shipA + 1.48, -0.1]} scale={1.12}>
        {/* Main curved timber hull */}
        <mesh position={[0, 0.55, 0]} scale={[1.05, 0.68, 2.85]}>
          <cylinderGeometry args={[0.38, 1.42, 2.75, 14, 1, true]} />
          <meshStandardMaterial map={pbr.oakAlbedo} color="#4F3D2E" roughness={0.92} side={THREE.DoubleSide} />
        </mesh>
        {/* Heavy keel beam & deck planks */}
        <mesh position={[0, 0.92, 0.2]}>
          <boxGeometry args={[1.65, 0.14, 5.2]} />
          <meshStandardMaterial map={pbr.oakAlbedo} color="#3E2E22" roughness={0.94} />
        </mesh>
        {/* Hull timber ribs */}
        {[-1.8, -0.9, 0, 0.9, 1.8].map((rz, idx) => (
          <mesh key={idx} position={[0, 0.58, rz]} rotation={[0, 0, Math.PI * 0.5]}>
            <torusGeometry args={[1.22 - Math.abs(idx - 2) * 0.08, 0.075, 6, 16, Math.PI]} />
            <meshStandardMaterial color="#3A2B1F" roughness={0.94} />
          </mesh>
        ))}
        {/* Gilded bronze naval ram (rostrum) catching Aegean light */}
        <mesh position={[0, 0.85, -3.55]} rotation={[-0.36, 0, 0]}>
          <coneGeometry args={[0.42, 2.45, 8]} />
          <meshStandardMaterial color="#E0BC68" emissive="#4A3410" emissiveIntensity={0.22} roughness={0.32} metalness={0.88} />
        </mesh>
        {/* Painted apotropaic bow eyes (ophthalmoli) */}
        {[-0.64, 0.64].map((ex, i) => (
          <group key={i} position={[ex, 1.25, -2.35]} rotation={[0, i === 0 ? -0.42 : 0.42, 0]}>
            <mesh>
              <circleGeometry args={[0.24, 16]} />
              <meshStandardMaterial color="#EFE6D2" roughness={0.8} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, 0, i === 0 ? -0.02 : 0.02]}>
              <circleGeometry args={[0.1, 14]} />
              <meshStandardMaterial color="#182D3B" roughness={0.6} side={THREE.DoubleSide} />
            </mesh>
          </group>
        ))}
        {/* Stern aphlaston curl */}
        <mesh position={[0, 2.45, 3.35]} rotation={[0.22, Math.PI * 0.5, 0.1]}>
          <torusGeometry args={[0.85, 0.12, 8, 18, Math.PI * 1.15]} />
          <meshStandardMaterial color="#584330" roughness={0.88} />
        </mesh>
        {/* Oar banks (dual tiers projecting from both sides) */}
        {[-1.5, -0.7, 0.1, 0.9, 1.7].map((oz, oi) =>
          [-1, 1].map((side) => (
            <mesh
              key={`oar-${oi}-${side}`}
              position={[side * 1.85, 0.65 - (oi % 2) * 0.24, oz]}
              rotation={[0.08, side * 0.22, side * 1.18]}
            >
              <cylinderGeometry args={[0.028, 0.042, 2.9, 6]} />
              <meshStandardMaterial color="#7A5B3E" roughness={0.78} metalness={0.14} />
            </mesh>
          ))
        )}
        {/* Tall mast, yardarm & billowing tattered linen sail */}
        <mesh position={[0, 3.35, -0.15]} rotation={[0.06, 0, 0.05]}>
          <cylinderGeometry args={[0.085, 0.15, 5.6, 10]} />
          <meshStandardMaterial color="#4D3D2F" roughness={0.92} />
        </mesh>
        <mesh position={[0, 5.05, -0.12]} rotation={[0.04, 0.2, Math.PI * 0.5]}>
          <cylinderGeometry args={[0.055, 0.065, 4.3, 8]} />
          <meshStandardMaterial color="#594534" roughness={0.9} />
        </mesh>
        <mesh geometry={sailGeo} position={[0.06, 3.45, -0.25]} rotation={[0.05, 0.2, 0.04]}>
          <meshStandardMaterial
            map={sailTex}
            color="#F0E9D8"
            emissive="#19424E"
            emissiveIntensity={0.2}
            roughness={0.92}
            transparent
            opacity={0.9}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Lifted ruined Greek colonnade flanking clear of the trireme channel */}
      {[
        { deg: 120, h: 5.8 },
        { deg: 168, h: 5.4 },
        { deg: 224, h: 4.8 },
        { deg: 266, h: 3.8 },
      ].map((c, idx) => {
        const a = (c.deg * Math.PI) / 180;
        const r = idx < 2 ? 15.8 : 13.8;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const gy = getSeabedHeight(x, z);
        return (
          <group key={`sunken-col-${idx}`} position={[x, gy - 0.1, z]} rotation={[0.025 * (idx - 1), -a, 0.02]}>
            <mesh geometry={flutedColGeo} scale={[1, c.h, 1]} receiveShadow>
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal}
                normalScale={STONE_NORMAL_SCALE}
                color="#9EBBC0"
                roughness={0.9}
              />
            </mesh>
            {/* Doric capital abacus */}
            <mesh position={[0, c.h + 0.14, 0]}>
              <boxGeometry args={[1.05, 0.24, 1.05]} />
              <meshStandardMaterial map={pbr.travertineAlbedo} color="#99B7BC" roughness={0.9} />
            </mesh>
            {idx === 0 && (
              <mesh position={[0, c.h + 0.45, -1.6]} rotation={[0, 0.2, 0.04]}>
                <boxGeometry args={[0.92, 0.42, 4.4]} />
                <meshStandardMaterial map={pbr.travertineAlbedo} color="#A6C1C4" roughness={0.92} />
              </mesh>
            )}
          </group>
        );
      })}

      <InstancedFormaPavilions transforms={ruinTransforms} tintHex="#5B9CAE" hideStele />
      <mesh geometry={causticsGeo}>
        <primitive object={causticsMat} attach="material" />
      </mesh>
      <mesh position={[0, FH - 0.12, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[76, 80]} />
        <primitive object={oceanSurfaceMat} attach="material" />
      </mesh>
      {beams.map((b, i) => (
        <mesh key={i} position={b.pos} rotation={b.rot}>
          <cylinderGeometry args={[b.topR, b.botR, FH * 1.05, 28, 1, true]} />
          <primitive object={beamMat} attach="material" />
        </mesh>
      ))}
      <instancedMesh ref={rockSkirtsRef} args={[boulderSkirtGeo, undefined, rockCount]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial normalMap={rippleNormal} normalScale={calmSandNormalScale} color="#2D7787" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={rocksRef} args={[boulderGeo, undefined, rockCount]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={STONE_NORMAL_SCALE} color="#2B5D6B" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={amphoraeRef} args={[amphoraGeo, undefined, amphoraCount]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial color="#8A604A" roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={kelpRef} args={[kelpGeo, undefined, kelpCount]} frustumCulled={false}>
        <meshStandardMaterial color="#A8DFD6" emissive="#0B3538" emissiveIntensity={0.35} roughness={0.52} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={fishRef} args={[fishGeo, undefined, fishCount]} frustumCulled={false}>
        <meshStandardMaterial
          color="#C2EAF2"
          emissive="#1C5B6E"
          emissiveIntensity={0.35}
          metalness={0.62}
          roughness={0.28}
          side={THREE.DoubleSide}
        />
      </instancedMesh>
      <instancedMesh ref={bubblesRef} args={[bubbleGeo, undefined, bubbleCount]} frustumCulled={false}>
        <meshStandardMaterial color="#D8F8FC" transparent opacity={0.22} roughness={0.14} metalness={0.1} depthWrite={false} />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 2F · 索福克勒斯 · 剧场 (Greek amphitheater, sculpted masks, bronze tripod braziers, olive urns & skene cornice) */
export const Floor02SophoclesTheater: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const flameTex = useMemo(() => createLanternFlameTexture(), []);

  const colRef = useRef<THREE.InstancedMesh>(null);
  const capRef = useRef<THREE.InstancedMesh>(null);
  const plinthRef = useRef<THREE.InstancedMesh>(null);
  const urnRef = useRef<THREE.InstancedMesh>(null);
  const foliageRef = useRef<THREE.InstancedMesh>(null);
  const obPlinthRef = useRef<THREE.InstancedMesh>(null);
  const obShaftRef = useRef<THREE.InstancedMesh>(null);
  const obTipRef = useRef<THREE.InstancedMesh>(null);
  const flamesRef = useRef<Array<THREE.Mesh | null>>([]);

  const {
    stepRings,
    mainSlabGeo,
    skeneCorniceGeo,
    obeliskShaftGeo,
    obeliskPlinthGeo,
    obeliskTipGeo,
    flutedColGeo,
    capGeo,
    plinthGeo,
    urnGeo,
    oliveTuftGeo,
    maskFaceGeo,
    pavilionTransforms,
    maskCols,
    obelisks,
    braziers,
  } = useMemo(() => {
    const tiers = [0, 1, 2, 3, 4].map((tier) => ({
      y: tier * 0.85,
      geo: buildCleanRingSlabGeometry(13.2 + tier * 1.45, 14.8 + tier * 1.45, 0.92, 0.04, 0, Math.PI * 2, 56, 0.14),
    }));
    const mGeo = buildCleanRingSlabGeometry(8.2, 13.6, 0.52, 0.035, 0, Math.PI * 2, 56, 0.12);
    // Exact flush span resting inside 132° (2.304 rad) & 158° (2.758 rad) Doric capitals — zero overhang!
    const corniceGeo = buildCleanRingSlabGeometry(15.48, 16.52, 0.42, 0.04, 2.295, 2.765, 28, 0.14);

    // Terracotta krater/amphora urn
    const uPts = [
      new THREE.Vector2(0.0, 0),
      new THREE.Vector2(0.24, 0),
      new THREE.Vector2(0.18, 0.16),
      new THREE.Vector2(0.36, 0.45),
      new THREE.Vector2(0.38, 0.72),
      new THREE.Vector2(0.46, 0.88),
      new THREE.Vector2(0.36, 0.9),
    ];
    const uGeo = new THREE.LatheGeometry(uPts, 16);
    uGeo.computeVertexNormals();

    // Sculpted bronze theatrical mask disc with slight convex relief
    const mfGeo = new THREE.SphereGeometry(0.38, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
    mfGeo.rotateX(Math.PI * 0.5);
    mfGeo.scale(0.92, 1.15, 0.36);

    const pavDegs = [22, 82, 142, 202, 262, 322];
    const pTransforms: PavilionTransform[] = pavDegs.map((deg) => {
      const a = (deg * Math.PI) / 180;
      return {
        position: [Math.cos(a) * 19.8, 3.4, Math.sin(a) * 19.8],
        rotation: [0, -a + Math.PI * 0.5, 0],
        scale: 1.24,
      };
    });

    const mCols = [12, 72, 132, 145, 158, 192, 252, 312].map((deg, idx) => {
      const a = (deg * Math.PI) / 180;
      return { a, idx, r: 16.0 };
    });

    const obs = [52, 112, 172, 232, 292, 352].map((deg) => {
      const a = (deg * Math.PI) / 180;
      return { pos: [Math.cos(a) * 12.2, 0, Math.sin(a) * 12.2] as [number, number, number], rotY: -a };
    });

    const brz = [2.36, 2.74, 3.65, 5.2].map((a) => ({
      pos: [Math.cos(a) * 13.9, 0.85, Math.sin(a) * 13.9] as [number, number, number],
      phase: a * 3.1,
    }));

    return {
      stepRings: tiers,
      mainSlabGeo: mGeo,
      skeneCorniceGeo: corniceGeo,
      obeliskShaftGeo: buildChamferedObeliskShaftGeometry(0.32, 0.18, 4.1, 0.28),
      obeliskPlinthGeo: new THREE.BoxGeometry(0.82, 0.32, 0.82),
      obeliskTipGeo: new THREE.CylinderGeometry(0, 0.24, 0.52, 4),
      flutedColGeo: buildFlutedColumnShaftGeo(0.42, 0.34, 16, 12),
      capGeo: new THREE.BoxGeometry(1.08, 0.28, 1.08),
      plinthGeo: new THREE.BoxGeometry(1.06, 0.36, 1.06),
      urnGeo: uGeo,
      oliveTuftGeo: buildFoliageTuftGeo(8, 0.42),
      maskFaceGeo: mfGeo,
      pavilionTransforms: pTransforms,
      maskCols: mCols,
      obelisks: obs,
      braziers: brz,
    };
  }, []);

  useDispose([
    ...stepRings.map((r) => r.geo),
    mainSlabGeo,
    skeneCorniceGeo,
    obeliskShaftGeo,
    obeliskPlinthGeo,
    obeliskTipGeo,
    flutedColGeo,
    capGeo,
    plinthGeo,
    urnGeo,
    oliveTuftGeo,
    maskFaceGeo,
  ]);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    maskCols.forEach((mc, i) => {
      const x = Math.cos(mc.a) * mc.r;
      const z = Math.sin(mc.a) * mc.r;
      const rotY = -mc.a + Math.PI * 0.5;

      if (plinthRef.current) {
        dummy.position.set(x, 1.83, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        plinthRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (colRef.current) {
        dummy.position.set(x, 2.0, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(0.92, 4.3, 0.92);
        dummy.updateMatrix();
        colRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (capRef.current) {
        dummy.position.set(x, 6.38, z);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        capRef.current.setMatrixAt(i, dummy.matrix);
      }

      const ux = x + Math.cos(rotY) * 1.15;
      const uz = z - Math.sin(rotY) * 1.15;
      if (urnRef.current) {
        dummy.position.set(ux, 1.65, uz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        urnRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (foliageRef.current) {
        dummy.position.set(ux, 2.86, uz);
        dummy.rotation.set(0, i * 0.9, 0.08);
        dummy.scale.set(1.12, 1.05, 1.02);
        dummy.updateMatrix();
        foliageRef.current.setMatrixAt(i, dummy.matrix);
      }
    });
    if (plinthRef.current) plinthRef.current.instanceMatrix.needsUpdate = true;
    if (colRef.current) colRef.current.instanceMatrix.needsUpdate = true;
    if (capRef.current) capRef.current.instanceMatrix.needsUpdate = true;
    if (urnRef.current) urnRef.current.instanceMatrix.needsUpdate = true;
    if (foliageRef.current) foliageRef.current.instanceMatrix.needsUpdate = true;

    obelisks.forEach((ob, i) => {
      if (obPlinthRef.current) {
        dummy.position.set(ob.pos[0], 0.16, ob.pos[2]);
        dummy.rotation.set(0, ob.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        obPlinthRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (obShaftRef.current) {
        dummy.position.set(ob.pos[0], 0.32, ob.pos[2]);
        dummy.rotation.set(0, ob.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        obShaftRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (obTipRef.current) {
        dummy.position.set(ob.pos[0], 4.65, ob.pos[2]);
        dummy.rotation.set(0, ob.rotY + Math.PI / 4, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        obTipRef.current.setMatrixAt(i, dummy.matrix);
      }
    });
    if (obPlinthRef.current) obPlinthRef.current.instanceMatrix.needsUpdate = true;
    if (obShaftRef.current) obShaftRef.current.instanceMatrix.needsUpdate = true;
    if (obTipRef.current) obTipRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy, maskCols, obelisks]);

  useFrame((state) => {
    if (!isFloorNear(1, 0.85)) return;
    const t = state.clock.elapsedTime;
    flamesRef.current.forEach((m, i) => {
      if (!m) return;
      const p = braziers[i]?.phase ?? i;
      const flicker = 0.88 + Math.sin(t * 7.5 + p) * 0.14 + Math.cos(t * 13.0 + p) * 0.06;
      m.scale.set(flicker * 0.9, flicker * 1.18, 1);
      m.lookAt(state.camera.position);
    });
  });

  return (
    <CulledFloor floorIdx={1}>
      <mesh geometry={mainSlabGeo} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness}
          color="#EAE3D5"
          roughness={1.0}
        />
      </mesh>
      {stepRings.map((ring, idx) => (
        <mesh key={`amph-${idx}`} geometry={ring.geo} position={[0, ring.y, 0]} receiveShadow>
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal}
            normalScale={SOFT_CURB_NORMAL_SCALE}
            color={idx % 2 === 0 ? '#E4DCCB' : '#DBD2C0'}
            roughness={0.94}
          />
        </mesh>
      ))}
      {/* Semicircular skene entablature cornice seated flush atop 132°/145°/158° columns */}
      <mesh geometry={skeneCorniceGeo} position={[0, 6.94, 0]} receiveShadow>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#EDE5D6" roughness={0.9} />
      </mesh>
      <InstancedFormaPavilions transforms={pavilionTransforms} hideStele />

      {/* Instanced perimeter columns, Doric plinths/capitals, terracotta urns & sculpted olive foliage */}
      <instancedMesh ref={plinthRef} args={[plinthGeo, undefined, maskCols.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#E0D7C6" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={colRef} args={[flutedColGeo, undefined, maskCols.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#EDE6D8" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={capRef} args={[capGeo, undefined, maskCols.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#EAE1D0" roughness={0.9} />
      </instancedMesh>
      <instancedMesh ref={urnRef} args={[urnGeo, undefined, maskCols.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial color="#B87654" roughness={0.86} />
      </instancedMesh>
      <instancedMesh ref={foliageRef} args={[oliveTuftGeo, undefined, maskCols.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial color="#4D6F48" roughness={0.9} />
      </instancedMesh>

      {/* Sculpted classical Hellenic gilded tragic/comic mask medallions on standing skene frieze */}
      {[
        { a: 2.36, tragic: true },
        { a: 2.68, tragic: false },
      ].map((m, mi) => (
        <group
          key={`frieze-mask-${mi}`}
          position={[Math.cos(m.a) * 15.42, 6.72, Math.sin(m.a) * 15.42]}
          rotation={[0, -m.a - Math.PI * 0.5, 0]}
          scale={1.42}
        >
          {/* Laurel wreath medallion ring */}
          <mesh position={[0, 0, 0.12]}>
            <torusGeometry args={[0.45, 0.044, 8, 28]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.88} />
          </mesh>
          {Array.from({ length: 10 }, (_, li) => {
            const side = li < 5 ? -1 : 1;
            const k = li % 5;
            const ang = Math.PI * 0.62 + k * 0.34;
            const lx = side * Math.sin(ang) * 0.45;
            const ly = Math.cos(ang) * 0.45;
            return (
              <mesh
                key={li}
                position={[lx, ly, 0.15]}
                rotation={[0, 0, side * (ang - 0.55)]}
                scale={[0.55, 1.45, 0.32]}
              >
                <octahedronGeometry args={[0.075, 0]} />
                <meshStandardMaterial color="#C8A85A" roughness={0.34} metalness={0.84} />
              </mesh>
            );
          })}
          {/* Contoured classical mask face */}
          <mesh geometry={maskFaceGeo} position={[0, 0, 0.06]}>
            <meshStandardMaterial color="#DFC072" emissive="#423212" emissiveIntensity={0.26} roughness={0.3} metalness={0.82} />
          </mesh>
          {/* Classical coiffure hair crest (onkos) */}
          {[-0.18, -0.09, 0, 0.09, 0.18].map((hx, hi) => (
            <mesh key={hi} position={[hx, 0.28 - Math.abs(hx) * 0.4, 0.16]} rotation={[0.15, 0, hx * -1.4]} scale={[0.75, 1.35, 0.55]}>
              <sphereGeometry args={[0.065, 8, 6]} />
              <meshStandardMaterial color="#CEAE5C" roughness={0.36} metalness={0.82} />
            </mesh>
          ))}
          {/* Sculpted brow ridges & straight Hellenic nose bridge */}
          {[-0.125, 0.125].map((bx, bi) => (
            <mesh key={bi} position={[bx, 0.12, 0.2]} rotation={[0, 0, (bi === 0 ? 1 : -1) * (m.tragic ? 0.22 : -0.18)]}>
              <boxGeometry args={[0.14, 0.028, 0.04]} />
              <meshStandardMaterial color="#C6A454" roughness={0.3} metalness={0.85} />
            </mesh>
          ))}
          <mesh position={[0, 0.015, 0.22]} rotation={[0.16, 0, 0]}>
            <boxGeometry args={[0.042, 0.18, 0.055]} />
            <meshStandardMaterial color="#E6C97E" roughness={0.26} metalness={0.86} />
          </mesh>
          {/* Almond-shaped recessed eye hollows */}
          {[-0.125, 0.125].map((ex, ei) => (
            <mesh key={ei} position={[ex, 0.055, 0.195]} rotation={[0, 0, (ei === 0 ? 1 : -1) * (m.tragic ? 0.14 : -0.08)]} scale={[1.45, 0.72, 0.5]}>
              <circleGeometry args={[0.048, 12]} />
              <meshStandardMaterial color="#20170F" roughness={0.94} />
            </mesh>
          ))}
          {/* Draped Greek chorus tragic/comic mouth opening with carved lip rim */}
          <group position={[0, -0.155, 0.19]} rotation={[0, 0, m.tragic ? Math.PI : 0]}>
            <mesh scale={[1.25, 0.72, 0.5]}>
              <circleGeometry args={[0.078, 14, 0, Math.PI]} />
              <meshStandardMaterial color="#1C140C" roughness={0.95} />
            </mesh>
            <mesh scale={[1.25, 0.72, 0.6]}>
              <torusGeometry args={[0.078, 0.016, 6, 14, Math.PI]} />
              <meshStandardMaterial color="#CBA958" roughness={0.3} metalness={0.84} />
            </mesh>
          </group>
        </group>
      ))}

      {/* Glowing bronze tripod braziers flanking the amphitheater vista */}
      {braziers.map((b, i) => (
        <group key={`brazier-${i}`} position={b.pos}>
          {[0, 1, 2].map((leg) => {
            const la = (leg / 3) * Math.PI * 2;
            return (
              <mesh key={leg} position={[Math.cos(la) * 0.28, 0.62, Math.sin(la) * 0.28]} rotation={[Math.sin(la) * 0.18, 0, -Math.cos(la) * 0.18]}>
                <cylinderGeometry args={[0.036, 0.048, 1.32, 6]} />
                <meshStandardMaterial color="#5E4930" metalness={0.8} roughness={0.4} />
              </mesh>
            );
          })}
          <mesh position={[0, 1.24, 0]}>
            <cylinderGeometry args={[0.46, 0.18, 0.28, 14]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} metalness={0.84} roughness={0.34} />
          </mesh>
          <mesh position={[0, 1.38, 0]}>
            <sphereGeometry args={[0.26, 10, 6]} />
            <meshStandardMaterial color="#FFB85C" emissive="#FF7A1C" emissiveIntensity={1.5} roughness={0.5} />
          </mesh>
          <mesh
            ref={(el) => {
              flamesRef.current[i] = el;
            }}
            position={[0, 1.72, 0]}
          >
            <planeGeometry args={[0.78, 0.96]} />
            <meshBasicMaterial
              map={flameTex}
              transparent
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ))}

      {/* Instanced classical obelisks */}
      <instancedMesh ref={obPlinthRef} args={[obeliskPlinthGeo, undefined, obelisks.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#DFD7C8" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={obShaftRef} args={[obeliskShaftGeo, undefined, obelisks.length]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={STONE_NORMAL_SCALE} color="#ECE6DA" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={obTipRef} args={[obeliskTipGeo, undefined, obelisks.length]} frustumCulled={false}>
        <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughnessMap={pbr.brassRoughness} roughness={0.3} metalness={0.86} />
      </instancedMesh>
    </CulledFloor>
  );
};

function createCalligraphyScrollTexture(variant: number): THREE.CanvasTexture {
  const w = 256;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#F3ECDC');
  bg.addColorStop(0.5, '#EDE4CF');
  bg.addColorStop(1, '#E3D7BF');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(130, 108, 78, 0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = 'rgba(42, 48, 56, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  ctx.fillStyle = 'rgba(48, 62, 74, 0.18)';
  ctx.beginPath();
  ctx.moveTo(24, 620);
  ctx.quadraticCurveTo(85, 480 + (variant % 2) * 35, 138, 560);
  ctx.quadraticCurveTo(188, 445, 232, 600);
  ctx.lineTo(232, 700);
  ctx.lineTo(24, 700);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(22, 26, 32, 0.86)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const colX = variant % 2 === 0 ? [156, 100] : [132, 78];
  colX.forEach((cx, cIdx) => {
    const count = cIdx === 0 ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const cy = 96 + i * 68 + cIdx * 24;
      const seed = (variant * 13 + cIdx * 7 + i * 5) % 11;
      ctx.lineWidth = 4.5 + (seed % 3) * 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 12, cy - 16 + (seed % 5));
      ctx.quadraticCurveTo(cx + (seed % 7) - 3, cy - 4, cx + 10, cy - 12);
      ctx.stroke();
      ctx.lineWidth = 5.5 + (seed % 2) * 2.0;
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy - 18);
      ctx.quadraticCurveTo(cx - 8 + (seed % 9), cy + 6, cx + 4 - (seed % 6), cy + 26);
      ctx.stroke();
    }
  });

  ctx.fillStyle = '#A83226';
  ctx.fillRect(46, 404, 28, 28);
  ctx.strokeStyle = '#F3ECDC';
  ctx.lineWidth = 2;
  ctx.strokeRect(51, 409, 18, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** 3F · 李白 · 蜀道云山 (Tall ink-wash peaks, upturned-eave cliff pavilion, animated waterfall, plank road, cranes & feathered mist) */
export const Floor03LiBaiMountains: React.FC = () => {
  const mountainMats = useMemo(
    () => [
      createInkWashMountainMaterial('#243442', '#EFE9DD', 0.94, 0.3),
      createInkWashMountainMaterial('#384C5C', '#F2ECE2', 0.86, 1.8),
      createInkWashMountainMaterial('#526776', '#F4EFE6', 0.74, 3.1),
      createInkWashMountainMaterial('#748694', '#F6F2EA', 0.58, 4.5),
      createInkWashMountainMaterial('#90A0AD', '#F7F3EC', 0.38, 6.2),
    ],
    []
  );
  const scrollTextures = useMemo(
    () => [createCalligraphyScrollTexture(0), createCalligraphyScrollTexture(1)],
    []
  );
  const mistBandTex = useMemo(() => createMistBandTexture(), []);
  const flameTex = useMemo(() => createLanternFlameTexture(), []);
  const waterfallMat = useMemo(() => buildAnimatedWaterfallMaterial('#F7FCFF'), []);
  const mistMats = useMemo(
    () => [
      buildFeatheredMistBandMaterial('#F2ECE0', 0.54),
      buildFeatheredMistBandMaterial('#EAE2D4', 0.48),
      buildFeatheredMistBandMaterial('#FBF4E4', 0.36),
    ],
    []
  );

  const { pineGeo, lowerEaveGeo, upperEaveGeo, craneGeo } = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.4, 0),
      new THREE.Vector3(-0.26, 0.85, 0.12),
      new THREE.Vector3(0.22, 1.85, -0.08),
      new THREE.Vector3(-0.18, 2.75, 0.06),
    ]);
    parts.push(new THREE.TubeGeometry(trunkCurve, 8, 0.11, 6, false).toNonIndexed());
    const limbA = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 1.45, 0),
      new THREE.Vector3(0.68, 1.72, 0.18),
      new THREE.Vector3(1.18, 1.85, 0.12),
    ]);
    parts.push(new THREE.TubeGeometry(limbA, 6, 0.055, 5, false).toNonIndexed());

    // Softer layered painterly pine-needle tufts (no flat dark oval discs)
    const padConfigs = [
      { pos: [1.12, 2.08, 0.12], sx: 1.18, sy: 0.58, sz: 0.92 },
      { pos: [-0.22, 3.04, 0.06], sx: 1.38, sy: 0.64, sz: 1.02 },
      { pos: [0.42, 2.74, -0.08], sx: 0.95, sy: 0.52, sz: 0.72 },
      { pos: [-0.52, 2.34, 0.25], sx: 0.88, sy: 0.48, sz: 0.66 },
    ];
    for (const p of padConfigs) {
      const tuft = buildFoliageTuftGeo(8, 0.52);
      tuft.scale(p.sx, p.sy, p.sz);
      tuft.translate(p.pos[0], p.pos[1], p.pos[2]);
      parts.push(tuft.toNonIndexed());
      tuft.dispose();
    }
    const mergedPine = mergeGeometries(parts)!;
    // Dispose all temporary intermediate geometries cleanly
    for (const p of parts) p.dispose();

    // Stylized gliding ink crane silhouette with swept wings, slender neck & trailing legs
    const cParts: THREE.BufferGeometry[] = [];
    const body = new THREE.ConeGeometry(0.11, 0.78, 6);
    body.rotateX(Math.PI * 0.5);
    cParts.push(body.toNonIndexed());
    body.dispose();
    const neck = new THREE.CylinderGeometry(0.025, 0.035, 0.56, 5);
    neck.rotateX(Math.PI * 0.5);
    neck.translate(0, 0.04, 0.56);
    cParts.push(neck.toNonIndexed());
    neck.dispose();
    for (const side of [-1, 1]) {
      const innerWing = new THREE.BoxGeometry(0.68, 0.024, 0.3);
      innerWing.rotateZ(side * 0.24);
      innerWing.translate(side * 0.34, 0.09, -0.02);
      cParts.push(innerWing.toNonIndexed());
      innerWing.dispose();
      const outerWing = new THREE.BoxGeometry(0.56, 0.02, 0.2);
      outerWing.rotateZ(-side * 0.08);
      outerWing.rotateY(-side * 0.22);
      outerWing.translate(side * 0.88, 0.14, -0.14);
      cParts.push(outerWing.toNonIndexed());
      outerWing.dispose();
    }
    const mergedCrane = mergeGeometries(cParts)!;
    for (const p of cParts) p.dispose();

    return {
      pineGeo: mergedPine,
      lowerEaveGeo: buildPitchedEaveRoofGeo(3.35, 1.45, 6, 7, 0.38),
      upperEaveGeo: buildPitchedEaveRoofGeo(2.2, 1.25, 6, 6, 0.3),
      craneGeo: mergedCrane,
    };
  }, []);

  const pinesRef = useRef<THREE.InstancedMesh>(null);
  const cranesRef = useRef<THREE.InstancedMesh>(null);
  const sprayPtsRef = useRef<THREE.Points>(null);
  const pineCount = 22;
  const craneCount = 12;

  const { sprayGeo, sprayMat } = useMemo(() => {
    const n = 42;
    const pos = new Float32Array(n * 3);
    const pavX = Math.cos(2.56) * 16.4;
    const pavZ = Math.sin(2.56) * 16.4;
    for (let i = 0; i < n; i++) {
      pos[i * 3] = pavX + ((i * 1.73) % 4.6) - 2.3;
      pos[i * 3 + 1] = 0.2 + ((i * 0.41) % 4.2);
      pos[i * 3 + 2] = pavZ + ((i * 2.19) % 4.6) - 2.3;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      map: mistBandTex,
      color: '#F4F0E6',
      size: 1.9,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      sizeAttenuation: true,
    });
    return { sprayGeo: g, sprayMat: m };
  }, [mistBandTex]);

  useDispose([
    ...mountainMats,
    ...scrollTextures,
    waterfallMat,
    ...mistMats,
    pineGeo,
    lowerEaveGeo,
    upperEaveGeo,
    craneGeo,
    sprayGeo,
    sprayMat,
  ]);

  const craneSeeds = useMemo(
    () => [
      // 4 hero cranes gliding continuously inside the 2.35–2.75 rad misted mountain vista
      { angle0: 2.38, r: 17.5, y: 7.4, speed: 0.22, phase: 0.2, hero: true },
      { angle0: 2.52, r: 18.6, y: 8.1, speed: 0.19, phase: 1.8, hero: true },
      { angle0: 2.68, r: 17.8, y: 6.95, speed: 0.24, phase: 3.1, hero: true },
      { angle0: 2.44, r: 19.8, y: 7.85, speed: 0.18, phase: 4.5, hero: true },
      ...Array.from({ length: craneCount - 4 }, (_, i) => ({
        angle0: 1.85 + i * 0.48,
        r: 16.8 + (i % 4) * 2.1,
        y: 6.6 + (i % 3) * 1.1,
        speed: 0.085 + (i % 3) * 0.014,
        phase: i * 1.1,
        hero: false,
      })),
    ],
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (!pinesRef.current) return;
    let count = 0;
    for (let i = 0; i < pineCount; i++) {
      const a = (i / pineCount) * Math.PI * 2 + 0.12;
      // Wide clearance around 3.55 rad lower-right under-stair peek (kills hanging dark branches!)
      const dStair = Math.abs(Math.atan2(Math.sin(a - 3.55), Math.cos(a - 3.55)));
      if (dStair < 0.62) continue;
      const r = 15.6 + (i % 3) * 2.4;
      dummy.position.set(Math.cos(a) * r, -0.2 + (i % 3) * 0.85, Math.sin(a) * r);
      dummy.rotation.set(0, -a + (i % 4) * 0.45, (i % 2 === 0 ? 1 : -1) * 0.05);
      const s = 0.86 + (i % 4) * 0.2;
      dummy.scale.set(s, s * 0.96, s);
      dummy.updateMatrix();
      pinesRef.current.setMatrixAt(count++, dummy.matrix);
    }
    pinesRef.current.count = count;
    pinesRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  useFrame((state) => {
    if (!isFloorNear(2, 0.85)) return;
    const t = state.clock.elapsedTime;
    waterfallMat.uniforms.uTime.value = t;
    mistMats[0].uniforms.uTime.value = t;
    mistMats[1].uniforms.uTime.value = t * 0.8;
    mistMats[2].uniforms.uTime.value = t * 0.45;
    if (sprayPtsRef.current) {
      sprayPtsRef.current.position.y = Math.sin(t * 0.7) * 0.32;
      sprayPtsRef.current.rotation.y = Math.sin(t * 0.35) * 0.025;
    }

    if (cranesRef.current) {
      for (let i = 0; i < craneCount; i++) {
        const c = craneSeeds[i];
        const a = c.hero ? c.angle0 + Math.sin(t * c.speed + c.phase) * 0.14 : c.angle0 + t * c.speed;
        const bob = Math.sin(t * 1.5 + c.phase) * 0.22;
        const bank = Math.sin(t * 2.4 + c.phase) * 0.14;
        dummy.position.set(Math.cos(a) * c.r, c.y + bob, Math.sin(a) * c.r);
        dummy.rotation.set(0, -a + (c.hero ? Math.PI * 0.5 : Math.PI), bank);
        dummy.scale.setScalar(c.hero ? 1.18 : 0.95 + (i % 3) * 0.18);
        dummy.updateMatrix();
        cranesRef.current.setMatrixAt(i, dummy.matrix);
      }
      cranesRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  // Flank scrolls clear of the dead-center 2.55–2.70 rad mountain/pavilion vista
  const bannerAngles = [1.68, 2.16, 2.98, 4.35, 5.38];

  return (
    <CulledFloor floorIdx={2}>
      {[17.0, 22.8, 31.0, 42.0, 54.0].map((r, i) => (
        <mesh key={`ink-ridge-${i}`} position={[0, 1.4 + i * 1.55, 0]}>
          <cylinderGeometry args={[r, r, 17.5 + i * 3.8, 44, 1, true]} />
          <primitive object={mountainMats[i]} attach="material" />
        </mesh>
      ))}
      {/* Soft feathered Shanshui drifting cloud-mist cylinders (no hard ringGeometry seams!) */}
      <mesh position={[0, 0.35, 0]}>
        <cylinderGeometry args={[14.2, 14.2, 4.6, 28, 1, true]} />
        <primitive object={mistMats[0]} attach="material" />
      </mesh>
      <mesh position={[0, 2.2, 0]}>
        <cylinderGeometry args={[20.5, 20.5, 6.2, 28, 1, true]} />
        <primitive object={mistMats[1]} attach="material" />
      </mesh>
      {/* Faint warm xuan-paper atmospheric glow drifting behind distant Shanshui peaks */}
      <mesh position={[0, 8.4, 0]}>
        <cylinderGeometry args={[50.0, 50.0, 10.5, 28, 1, true]} />
        <primitive object={mistMats[2]} attach="material" />
      </mesh>

      {/* Hero tiered cliffside pavilion (观瀑亭) framed cleanly in 2.56 rad open vista */}
      {[
        { ang: 2.56, r: 16.4, y: 2.35 },
        { ang: 4.18, r: 17.2, y: 1.4 },
      ].map((p, pIdx) => (
        <group
          key={`pavilion-${pIdx}`}
          position={[Math.cos(p.ang) * p.r, p.y, Math.sin(p.ang) * p.r]}
          rotation={[0, -p.ang + Math.PI * 0.5, 0]}
        >
          {/* Ink-wash crag pillar softened at throat by feathered cloud-mist veil */}
          <mesh position={[0, -4.1, 0]}>
            <cylinderGeometry args={[2.2, 3.6, 8.6, 12]} />
            <meshStandardMaterial color="#34424D" roughness={0.95} />
          </mesh>
          <mesh position={[0, -0.55, 2.35]}>
            <planeGeometry args={[7.4, 3.2]} />
            <meshBasicMaterial map={mistBandTex} color="#F6EFE2" transparent opacity={0.62} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
          {/* Timber deck + vermilion railing balustrade */}
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[2.38, 2.38, 0.24, 6]} />
            <meshStandardMaterial color="#6D4132" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.85, 0]}>
            <cylinderGeometry args={[2.18, 2.18, 0.52, 6, 1, true]} />
            <meshStandardMaterial color="#7C342B" roughness={0.82} side={THREE.DoubleSide} />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((c) => {
            const ca = (c / 6) * Math.PI * 2;
            return (
              <mesh key={c} position={[Math.cos(ca) * 1.68, 1.72, Math.sin(ca) * 1.68]}>
                <cylinderGeometry args={[0.1, 0.12, 2.56, 8]} />
                <meshStandardMaterial color="#80352C" roughness={0.76} />
              </mesh>
            );
          })}
          {/* Sweeping concave double-eave upturned dark-slate roofs */}
          <mesh geometry={lowerEaveGeo} position={[0, 2.55, 0]}>
            <meshStandardMaterial color="#242E38" roughness={0.88} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={upperEaveGeo} position={[0, 3.85, 0]}>
            <meshStandardMaterial color="#2A3542" roughness={0.88} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 5.22, 0]}>
            <sphereGeometry args={[0.2, 10, 8]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.34} metalness={0.82} />
          </mesh>
          {/* Warm silk paper lantern hanging inside pavilion */}
          <mesh position={[0, 2.1, 0]}>
            <sphereGeometry args={[0.26, 12, 10]} />
            <meshStandardMaterial color="#FFE2B0" emissive="#FFAA48" emissiveIntensity={1.35} roughness={0.4} />
          </mesh>
          <mesh position={[0, 2.1, 0.25]}>
            <planeGeometry args={[1.15, 1.15]} />
            <meshBasicMaterial
              map={flameTex}
              transparent
              opacity={0.55}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Wooden cliffside plank road (蜀道栈道) extending across rock face */}
          {pIdx === 0 && (
            <group position={[-4.2, -0.1, 0.4]} rotation={[0, 0, -0.12]}>
              <mesh>
                <boxGeometry args={[5.4, 0.14, 0.85]} />
                <meshStandardMaterial color="#5E3E2A" roughness={0.92} />
              </mesh>
              {[-1.8, -0.6, 0.6, 1.8].map((bx, bi) => (
                <mesh key={bi} position={[bx, -0.95, 0.1]} rotation={[0.42, 0, 0]}>
                  <cylinderGeometry args={[0.08, 0.1, 2.1, 6]} />
                  <meshStandardMaterial color="#4A3222" roughness={0.94} />
                </mesh>
              ))}
            </group>
          )}
          {/* Animated scrolling silk ink-wash waterfall lifted cleanly into hero vista */}
          <mesh position={[2.65, 0.35, -0.25]} rotation={[0.04, 0, -0.04]}>
            <planeGeometry args={[2.05, 13.0]} />
            <primitive object={waterfallMat} attach="material" />
          </mesh>
          <mesh position={[2.65, -4.4, 0.1]}>
            <planeGeometry args={[4.8, 2.8]} />
            <meshBasicMaterial map={mistBandTex} color="#F2EDE2" transparent opacity={0.55} depthWrite={false} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}

      <instancedMesh ref={pinesRef} args={[pineGeo, undefined, pineCount]} frustumCulled={false}>
        <meshStandardMaterial color="#4A5D6A" roughness={0.96} />
      </instancedMesh>
      <instancedMesh ref={cranesRef} args={[craneGeo, undefined, craneCount]} frustumCulled={false}>
        <meshStandardMaterial color="#F8F4EC" roughness={0.75} side={THREE.DoubleSide} />
      </instancedMesh>
      {/* Delicate single-draw-call waterfall spray shimmer drifting off 观瀑亭 */}
      <points ref={sprayPtsRef} geometry={sprayGeo} material={sprayMat} frustumCulled={false} />
      {bannerAngles.map((a, idx) => (
        <group key={`scroll-banner-${idx}`} position={[Math.cos(a) * 14.4, 2.25 + (idx % 2) * 0.65, Math.sin(a) * 14.4]} rotation={[0, -a + Math.PI * 0.5, 0]}>
          {/* Grounded dark ink crag pillar & scroll frame bracket (no floating scrolls in white air!) */}
          <mesh position={[0, -4.2, -0.18]}>
            <cylinderGeometry args={[0.72, 1.35, 4.4, 8]} />
            <meshStandardMaterial color="#384752" roughness={0.95} />
          </mesh>
          <mesh position={[0, 2.38, -0.14]}>
            <boxGeometry args={[1.92, 0.12, 0.22]} />
            <meshStandardMaterial color="#4A382B" roughness={0.86} />
          </mesh>
          <mesh>
            <planeGeometry args={[1.45, 4.4]} />
            <meshStandardMaterial map={scrollTextures[idx % 2]} roughness={0.94} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 2.22, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.048, 0.048, 1.78, 10]} />
            <meshStandardMaterial color="#8B6F43" roughness={0.45} metalness={0.62} />
          </mesh>
          <mesh position={[0, -2.22, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.056, 0.056, 1.78, 10]} />
            <meshStandardMaterial color="#3A3128" roughness={0.5} metalness={0.4} />
          </mesh>
        </group>
      ))}
    </CulledFloor>
  );
};

/** 4F · 但丁 · 九重神曲 (Instanced Gothic lancets with tracery mullions, Paradiso celestial rings + star nodes & candle chandeliers) */
export const Floor04DanteParadiso: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const stainedTex = useMemo(() => createStainedGlassTexture(), []);
  const flameTex = useMemo(() => createLanternFlameTexture(), []);
  const starTex = useMemo(() => createGlareNodeTexture(), []);
  const amberShaftMat = useMemo(() => createVolumetricBeamMaterial('#FFBF68', 0.13, 2.2), []);

  const spheresRef = useRef<THREE.Group>(null);
  const archRef = useRef<THREE.InstancedMesh>(null);
  const glassRef = useRef<THREE.InstancedMesh>(null);
  const mullionRef = useRef<THREE.InstancedMesh>(null);
  const plinthRef = useRef<THREE.InstancedMesh>(null);
  const chainRef = useRef<THREE.InstancedMesh>(null);
  const ringRef = useRef<THREE.InstancedMesh>(null);
  const taperRef = useRef<THREE.InstancedMesh>(null);
  const flameRef = useRef<THREE.InstancedMesh>(null);
  const starsRef = useRef<THREE.InstancedMesh>(null);
  const incenseRef = useRef<THREE.Points>(null);

  const archCount = 12;
  const candlesPerChand = 6;
  const starCount = 27;

  const { incenseGeo, incenseMat } = useMemo(() => {
    const n = 54;
    const pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = 1.0 + (i * 2.39996) % (Math.PI * 1.8);
      const r = 9.2 + (i % 7) * 0.95;
      pos[i * 3] = Math.cos(a) * r;
      pos[i * 3 + 1] = 1.2 + ((i * 0.67) % 6.8);
      pos[i * 3 + 2] = Math.sin(a) * r;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const m = new THREE.PointsMaterial({
      map: starTex,
      color: '#FFE0A0',
      size: 0.34,
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    });
    return { incenseGeo: g, incenseMat: m };
  }, [starTex]);

  const {
    gothicArchGeo,
    glassPaneGeo,
    mullionGeo,
    plinthGeo,
    chainGeo,
    chandRingGeo,
    taperGeo,
    flameGeo,
    starGeo,
  } = useMemo(() => {
    const outer = new THREE.Shape();
    outer.moveTo(-2.15, -2.5);
    outer.lineTo(2.15, -2.5);
    outer.lineTo(2.15, 6.2);
    outer.quadraticCurveTo(1.88, 9.6, 0, 11.4);
    outer.quadraticCurveTo(-1.88, 9.6, -2.15, 6.2);
    outer.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-1.46, -2.5);
    hole.lineTo(1.46, -2.5);
    hole.lineTo(1.46, 5.8);
    hole.quadraticCurveTo(1.24, 8.6, 0, 9.95);
    hole.quadraticCurveTo(-1.24, 8.6, -1.46, 5.8);
    hole.closePath();
    outer.holes.push(hole);

    const aGeo = new THREE.ExtrudeGeometry(outer, {
      depth: 0.72,
      curveSegments: 16,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    aGeo.translate(0, 0, -0.36);

    const shape = new THREE.Shape();
    shape.moveTo(-1.48, -2.5);
    shape.lineTo(1.48, -2.5);
    shape.lineTo(1.48, 5.8);
    shape.quadraticCurveTo(1.24, 8.6, 0, 9.95);
    shape.quadraticCurveTo(-1.24, 8.6, -1.48, 5.8);
    shape.closePath();
    const gGeo = new THREE.ShapeGeometry(shape, 16);
    const pos = gGeo.attributes.position;
    const uv = gGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + 1.48) / 2.96, (pos.getY(i) + 2.5) / 12.45);
    }
    uv.needsUpdate = true;

    return {
      gothicArchGeo: aGeo,
      glassPaneGeo: gGeo,
      mullionGeo: new THREE.BoxGeometry(0.14, 9.6, 0.24),
      plinthGeo: new THREE.BoxGeometry(4.5, 0.65, 1.05),
      chainGeo: new THREE.CylinderGeometry(0.025, 0.025, 3.6, 6),
      chandRingGeo: new THREE.TorusGeometry(0.68, 0.048, 8, 18),
      taperGeo: new THREE.CylinderGeometry(0.038, 0.042, 0.28, 7),
      flameGeo: new THREE.PlaneGeometry(0.32, 0.42),
      starGeo: new THREE.PlaneGeometry(0.55, 0.55),
    };
  }, []);

  useDispose([
    amberShaftMat,
    gothicArchGeo,
    glassPaneGeo,
    mullionGeo,
    plinthGeo,
    chainGeo,
    chandRingGeo,
    taperGeo,
    flameGeo,
    starGeo,
    incenseGeo,
    incenseMat,
  ]);

  const starSeeds = useMemo(
    () =>
      Array.from({ length: starCount }, (_, i) => ({
        ringIdx: i % 9,
        angle0: (i * 2.39996) % (Math.PI * 2),
        speed: 0.08 + (i % 4) * 0.025,
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    for (let i = 0; i < archCount; i++) {
      const a = (i / archCount) * Math.PI * 2;
      const rotY = -a + Math.PI * 0.5;

      if (archRef.current) {
        dummy.position.set(Math.cos(a) * 15.8, 0.2, Math.sin(a) * 15.8);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        archRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (plinthRef.current) {
        dummy.position.set(Math.cos(a) * 15.8, -0.32, Math.sin(a) * 15.8);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        plinthRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (glassRef.current) {
        dummy.position.set(Math.cos(a) * 16.0, 0.2, Math.sin(a) * 16.0);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        glassRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (mullionRef.current) {
        dummy.position.set(Math.cos(a) * 15.88, 2.3, Math.sin(a) * 15.88);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        mullionRef.current.setMatrixAt(i, dummy.matrix);
      }

      // Chandeliers placed between gothic bays
      const ca = ((i + 0.5) / archCount) * Math.PI * 2;
      const cx = Math.cos(ca) * 12.2;
      const cz = Math.sin(ca) * 12.2;
      if (chainRef.current) {
        dummy.position.set(cx, 6.0, cz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        chainRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (ringRef.current) {
        dummy.position.set(cx, 4.2, cz);
        dummy.rotation.set(Math.PI * 0.5, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ringRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (taperRef.current) {
        for (let k = 0; k < candlesPerChand; k++) {
          const ka = (k / candlesPerChand) * Math.PI * 2;
          dummy.position.set(cx + Math.cos(ka) * 0.68, 4.35, cz + Math.sin(ka) * 0.68);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          taperRef.current.setMatrixAt(i * candlesPerChand + k, dummy.matrix);
        }
      }
    }
    if (archRef.current) archRef.current.instanceMatrix.needsUpdate = true;
    if (plinthRef.current) plinthRef.current.instanceMatrix.needsUpdate = true;
    if (glassRef.current) glassRef.current.instanceMatrix.needsUpdate = true;
    if (mullionRef.current) mullionRef.current.instanceMatrix.needsUpdate = true;
    if (chainRef.current) chainRef.current.instanceMatrix.needsUpdate = true;
    if (ringRef.current) ringRef.current.instanceMatrix.needsUpdate = true;
    if (taperRef.current) taperRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  useFrame((state, delta) => {
    if (!isFloorNear(3, 0.85)) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    if (spheresRef.current) {
      spheresRef.current.children.forEach((child, idx) => {
        child.rotation.z += dt * (idx % 2 === 0 ? 0.065 : -0.055) * (1 + idx * 0.06);
      });
    }
    if (flameRef.current) {
      for (let i = 0; i < archCount; i++) {
        const ca = ((i + 0.5) / archCount) * Math.PI * 2;
        const cx = Math.cos(ca) * 12.2;
        const cz = Math.sin(ca) * 12.2;
        for (let k = 0; k < candlesPerChand; k++) {
          const idx = i * candlesPerChand + k;
          const ka = (k / candlesPerChand) * Math.PI * 2;
          const fx = cx + Math.cos(ka) * 0.68;
          const fz = cz + Math.sin(ka) * 0.68;
          const flicker = 0.88 + Math.sin(t * 7.2 + idx * 1.1) * 0.14;
          dummy.position.set(fx, 4.62, fz);
          dummy.lookAt(state.camera.position);
          dummy.scale.set(flicker, flicker * 1.12, 1);
          dummy.updateMatrix();
          flameRef.current.setMatrixAt(idx, dummy.matrix);
        }
      }
      flameRef.current.instanceMatrix.needsUpdate = true;
    }
    if (starsRef.current) {
      for (let i = 0; i < starCount; i++) {
        const s = starSeeds[i];
        const r = 7.4 + s.ringIdx * 0.62;
        const a = s.angle0 + t * s.speed * (s.ringIdx % 2 === 0 ? 1 : -1);
        const y = 5.45 + s.ringIdx * 0.64 + Math.sin(a) * s.ringIdx * 0.06;
        dummy.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
        dummy.lookAt(state.camera.position);
        const pulse = 0.72 + Math.sin(t * 2.4 + i) * 0.28;
        dummy.scale.setScalar(pulse);
        dummy.updateMatrix();
        starsRef.current.setMatrixAt(i, dummy.matrix);
      }
      starsRef.current.instanceMatrix.needsUpdate = true;
    }
    if (incenseRef.current) {
      incenseRef.current.rotation.y = t * 0.018;
      incenseRef.current.position.y = Math.sin(t * 0.42) * 0.28;
    }
  });

  return (
    <CulledFloor floorIdx={3}>
      <mesh position={[0, -0.6, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[8.4, 22, 48]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#4A3F3D" roughness={0.94} />
      </mesh>
      <instancedMesh ref={plinthRef} args={[plinthGeo, undefined, archCount]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#4D423E" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={archRef} args={[gothicArchGeo, undefined, archCount]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={STONE_NORMAL_SCALE} color="#5D514B" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={mullionRef} args={[mullionGeo, undefined, archCount]} receiveShadow frustumCulled={false}>
        <meshStandardMaterial color="#3F3633" roughness={0.92} />
      </instancedMesh>
      <instancedMesh ref={glassRef} args={[glassPaneGeo, undefined, archCount]} frustumCulled={false}>
        <meshStandardMaterial
          map={stainedTex}
          emissiveMap={stainedTex}
          emissive="#FFE1B0"
          emissiveIntensity={1.15}
          roughness={0.22}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      {/* 9 Concentric Ascending Golden Paradiso Celestial Spheres lifted so stained-glass tracery breathes */}
      <group ref={spheresRef} position={[0, 5.45, 0]}>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh
            key={`sphere-ring-${i}`}
            position={[0, i * 0.64, 0]}
            rotation={[Math.PI * 0.5 + (i - 4) * 0.065, (i % 3 - 1) * 0.08, i * 0.28]}
          >
            <torusGeometry args={[7.4 + i * 0.62, 0.022 + (i % 3) * 0.006, 10, 72]} />
            <meshStandardMaterial
              color={BRUSHED_BRASS_HEX}
              emissive="#FFC468"
              emissiveIntensity={0.44 + i * 0.04}
              roughness={0.26}
              metalness={0.9}
              transparent
              opacity={0.56}
            />
          </mesh>
        ))}
      </group>
      {/* Celestial star nodes orbiting along the 9 spheres */}
      <instancedMesh ref={starsRef} args={[starGeo, undefined, starCount]} frustumCulled={false}>
        <meshBasicMaterial
          map={starTex}
          color="#FFE8AE"
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      {/* Instanced wrought-iron candle chandeliers with ivory tapers & flickering flame halos */}
      <instancedMesh ref={chainRef} args={[chainGeo, undefined, archCount]} frustumCulled={false}>
        <meshStandardMaterial color="#241F1E" metalness={0.8} roughness={0.45} />
      </instancedMesh>
      <instancedMesh ref={ringRef} args={[chandRingGeo, undefined, archCount]} frustumCulled={false}>
        <meshStandardMaterial color="#3A2D24" metalness={0.82} roughness={0.4} />
      </instancedMesh>
      <instancedMesh ref={taperRef} args={[taperGeo, undefined, archCount * candlesPerChand]} frustumCulled={false}>
        <meshStandardMaterial color="#F2E7CF" roughness={0.78} />
      </instancedMesh>
      <instancedMesh ref={flameRef} args={[flameGeo, undefined, archCount * candlesPerChand]} frustumCulled={false}>
        <meshBasicMaterial
          map={flameTex}
          transparent
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </instancedMesh>

      {/* Warm volumetric amber stained-glass light shafts */}
      {[1.1, 2.2, 3.4, 4.7, 5.8].map((a, idx) => (
        <mesh key={idx} position={[Math.cos(a) * 13.0, 4.1, Math.sin(a) * 13.0]} rotation={[0.25, -a, -0.44]}>
          <cylinderGeometry args={[0.95, 2.8, 12.0, 20, 1, true]} />
          <primitive object={amberShaftMat} attach="material" />
        </mesh>
      ))}
      {/* Single-draw-call golden incense motes drifting through amber stained-glass shafts */}
      <points ref={incenseRef} geometry={incenseGeo} material={incenseMat} frustumCulled={false} />
    </CulledFloor>
  );
};
