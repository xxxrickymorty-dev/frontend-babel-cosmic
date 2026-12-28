import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { SPIRAL_CONFIG, pilgrimTelemetry } from '../../world/contracts';
import { FORMA_MODEL_PATHS, useEnhancedGLTF } from '../FormaAssets';
import { getProceduralPBRSuite } from '../pbrTextures';
import {
  createCumulusCloudMaterial,
  createGalacticDustLaneMaterial,
  createGalaxyPointsMaterial,
  createHokusaiWaveMaterial,
  createInkWashMountainMaterial,
  createMilkyWayNebulaMaterial,
  createOceanSurfaceMaterial,
  createPainterlyFoliageMaterial,
  createPaperButterflyMaterial,
  createSingularityLensMaterial,
  createSolarCoronaMaterial,
  createSolarPhotosphereMaterial,
  createUnderwaterCausticsMaterial,
  createVolumetricBeamMaterial,
} from '../CosmicShaders';
import {
  BRUSHED_BRASS_HEX,
  FH,
  InstancedFormaPavilions,
  PavilionTransform,
  SOFT_CURB_NORMAL_SCALE,
  STONE_NORMAL_SCALE,
  buildBoulderSkirtGeometry,
  buildChamferedObeliskShaftGeometry,
  buildCleanRingSlabGeometry,
  buildFlutedColumnShaftGeo,
  buildSculptedBookcaseFootingGeo,
  buildTaperedKelpClusterGeo,
  getCurtainWallTextures,
  getLunarHeight,
  getSeabedHeight,
} from './shared';

/** Helper wrapper that strictly distance-culls each floor's exterior world so adjacent towers/slabs never bleed */
const CulledFloor: React.FC<{
  floorIdx: number;
  maxDist?: number;
  minFloorFloat?: number;
  children: React.ReactNode;
}> = ({ floorIdx, maxDist = 0.72, minFloorFloat, children }) => {
  const ref = useRef<THREE.Group>(null);
  const checkVisible = () => {
    const pf = pilgrimTelemetry.progressFloors;
    if (minFloorFloat !== undefined) return pf >= minFloorFloat;
    return Math.abs(floorIdx - pf) <= maxDist;
  };
  useFrame(() => {
    if (ref.current) {
      ref.current.visible = checkVisible();
    }
  });
  return (
    <group
      ref={ref}
      position={[0, floorIdx * FH, 0]}
      visible={checkVisible()}
    >
      {children}
    </group>
  );
};

// ============================================================================
// ACT I (1F–4F) · 神话与古典源流
// ============================================================================

/** 1F · 荷马深海 (Homeric Abyssal Seabed) */
const Floor01HomericSeabed: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const calmSandNormalScale = useMemo(() => new THREE.Vector2(0.58, 0.58), []);
  const causticsMat = useMemo(() => createUnderwaterCausticsMaterial(), []);
  const oceanSurfaceMat = useMemo(() => createOceanSurfaceMaterial(), []);
  const beamMat = useMemo(() => createVolumetricBeamMaterial('#B8F6FA', 0.09, 2.8), []);

  const bubblesRef = useRef<THREE.InstancedMesh>(null);
  const rocksRef = useRef<THREE.InstancedMesh>(null);
  const rockSkirtsRef = useRef<THREE.InstancedMesh>(null);
  const kelpRef = useRef<THREE.InstancedMesh>(null);

  const bubbleCount = 120;
  const rockCount = 40;
  const kelpCount = 64;

  const { seabedGeo, causticsGeo, boulderGeo, boulderSkirtGeo, kelpGeo, footingGeo, flutedColGeo } =
    useMemo(() => {
      const sGeo = new THREE.RingGeometry(0.001, 80, 88, 42);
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

      const cGeo = new THREE.RingGeometry(0.001, 34, 64, 24);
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

      const fGeo = buildSculptedBookcaseFootingGeo(
        SPIRAL_CONFIG.ribbonRadius - 0.5,
        SPIRAL_CONFIG.ribbonRadius + 0.56,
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
      };
    }, []);

  const ruinTransforms: PavilionTransform[] = useMemo(() => {
    const degs = [22, 68, 138, 208, 286, 338];
    return degs.map((deg, i) => {
      const a = (deg * Math.PI) / 180;
      const r = 16.5 + (i % 3) * 1.2;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const groundY = getSeabedHeight(x, z);
      return {
        position: [x, groundY - 1.4, z],
        rotation: [
          (i % 2 === 0 ? 1 : -1) * 0.075,
          -a + 0.4 + i * 0.2,
          (i % 3 === 0 ? -1 : 1) * 0.06,
        ],
        scale: 1.42,
      };
    });
  }, []);

  const bubbleSeeds = useMemo(
    () =>
      Array.from({ length: bubbleCount }, (_, i) => ({
        r: 2.2 + ((i * 37) % 100) * 0.09,
        theta: (i * 2.39996) % (Math.PI * 2),
        y: (i * 0.43) % (FH - 0.8),
        speed: 0.26 + (i % 6) * 0.06,
        scale: 0.015 + (i % 5) * 0.005,
      })),
    []
  );

  const kelpSeeds = useMemo(
    () =>
      Array.from({ length: kelpCount }, (_, i) => {
        const a = (i / kelpCount) * Math.PI * 2 + (i % 3) * 0.09;
        const r = 11.4 + (i % 6) * 1.85;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        return { x, z, a, baseY: getSeabedHeight(x, z) - 0.08, h: 1.9 + (i % 5) * 0.35, phase: i * 0.65 };
      }),
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (rocksRef.current) {
      for (let i = 0; i < rockCount; i++) {
        const a = (i / rockCount) * Math.PI * 2 + (i % 3) * 0.1;
        const r = 10.8 + (i % 6) * 1.8;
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
  }, [dummy]);

  useFrame((state, delta) => {
    if (pilgrimTelemetry.currentFloorIndex > 1) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    causticsMat.uniforms.uTime.value = t;
    oceanSurfaceMat.uniforms.uTime.value = t;

    if (bubblesRef.current) {
      for (let i = 0; i < bubbleCount; i++) {
        const b = bubbleSeeds[i];
        b.y += b.speed * dt;
        if (b.y > FH - 0.8) b.y = 0.25;
        dummy.position.set(Math.cos(b.theta + t * 0.04) * b.r, b.y, Math.sin(b.theta + t * 0.04) * b.r);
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
        dummy.scale.set(0.92, k.h, 0.92);
        dummy.updateMatrix();
        kelpRef.current.setMatrixAt(i, dummy.matrix);
      }
      kelpRef.current.instanceMatrix.needsUpdate = true;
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

  return (
    <CulledFloor floorIdx={0}>
      <mesh geometry={seabedGeo} receiveShadow>
        <meshStandardMaterial normalMap={pbr.plasterNormal} normalScale={calmSandNormalScale} color="#328191" roughness={0.92} />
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
      {/* Sunken fluted colonnade fragments */}
      {[120, 152, 232, 264].map((deg, idx) => {
        const a = (deg * Math.PI) / 180;
        const r = 13.8;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const gy = getSeabedHeight(x, z);
        const h = idx % 2 === 0 ? 4.8 : 3.2;
        return (
          <mesh key={`sunken-col-${idx}`} geometry={flutedColGeo} position={[x, gy - 0.15, z]} scale={[1, h, 1]} rotation={[0.04 * (idx - 1), a, 0.03]} receiveShadow>
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal}
              normalScale={STONE_NORMAL_SCALE}
              color="#7DA2A6"
              roughness={0.92}
            />
          </mesh>
        );
      })}
      <InstancedFormaPavilions transforms={ruinTransforms} tintHex="#4A8A9A" hideStele />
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
      <instancedMesh ref={rockSkirtsRef} args={[boulderSkirtGeo, undefined, rockCount]} receiveShadow>
        <meshStandardMaterial normalMap={pbr.plasterNormal} normalScale={calmSandNormalScale} color="#2D7787" roughness={0.93} />
      </instancedMesh>
      <instancedMesh ref={rocksRef} args={[boulderGeo, undefined, rockCount]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={STONE_NORMAL_SCALE}
          color="#2B5D6B"
          roughness={0.92}
        />
      </instancedMesh>
      <instancedMesh ref={kelpRef} args={[kelpGeo, undefined, kelpCount]}>
        <meshStandardMaterial color="#A8DFD6" emissive="#0B3538" emissiveIntensity={0.35} roughness={0.52} side={THREE.DoubleSide} />
      </instancedMesh>
      <instancedMesh ref={bubblesRef} args={[undefined, undefined, bubbleCount]}>
        <sphereGeometry args={[1, 10, 6]} />
        <meshStandardMaterial color="#D8F8FC" transparent opacity={0.18} roughness={0.18} depthWrite={false} />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 2F · 古希腊柱廊 (Classical Greek Travertine Terrace) */
const Floor02GreekTerrace: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const { curbGeo, mainSlabGeo, parapetGeo, obeliskShaftGeo, pavilionTransforms, obelisks } = useMemo(() => {
    const cGeo = buildCleanRingSlabGeometry(10.65, 11.4, 0.42, 0.03, 0, Math.PI * 2, 48, 0.14);
    const mGeo = buildCleanRingSlabGeometry(11.35, 25.5, 0.52, 0.035, 0, Math.PI * 2, 48, 0.11);
    const pGeo = buildCleanRingSlabGeometry(24.6, 25.4, 1.08, 0.03, 0, Math.PI * 2, 48, 0.14);
    const shaft = buildChamferedObeliskShaftGeometry(0.32, 0.18, 4.1, 0.28);

    const pavDegs = [15, 60, 105, 150, 195, 240, 285, 330];
    const pTransforms: PavilionTransform[] = pavDegs.map((deg) => {
      const a = (deg * Math.PI) / 180;
      return {
        position: [Math.cos(a) * 18.8, 0, Math.sin(a) * 18.8],
        rotation: [0, -a + Math.PI * 0.5, 0],
        scale: 1.22,
      };
    });

    const obs = [36, 84, 132, 180, 228, 306].map((deg) => {
      const a = (deg * Math.PI) / 180;
      return { pos: [Math.cos(a) * 15.8, 0, Math.sin(a) * 15.8] as [number, number, number], rotY: -a };
    });

    return { curbGeo: cGeo, mainSlabGeo: mGeo, parapetGeo: pGeo, obeliskShaftGeo: shaft, pavilionTransforms: pTransforms, obelisks: obs };
  }, []);

  return (
    <CulledFloor floorIdx={1}>
      <mesh geometry={curbGeo} position={[0, 0.1, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness}
          color="#E6DFD1"
          roughness={1.0}
        />
      </mesh>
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
      <mesh geometry={parapetGeo} position={[0, 0.68, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          color="#DED6C6"
          roughness={0.94}
        />
      </mesh>
      <InstancedFormaPavilions transforms={pavilionTransforms} hideStele />
      {obelisks.map((ob, idx) => (
        <group key={idx} position={ob.pos} rotation={[0, ob.rotY, 0]}>
          <mesh position={[0, 0.16, 0]} receiveShadow>
            <boxGeometry args={[0.82, 0.32, 0.82]} />
            <meshStandardMaterial map={pbr.travertineAlbedo} color="#DFD7C8" roughness={0.94} />
          </mesh>
          <mesh geometry={obeliskShaftGeo} position={[0, 0.32, 0]} receiveShadow>
            <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={STONE_NORMAL_SCALE} color="#ECE6DA" roughness={0.92} />
          </mesh>
          <mesh position={[0, 4.65, 0]} rotation={[0, Math.PI / 4, 0]}>
            <cylinderGeometry args={[0, 0.24, 0.52, 4]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughnessMap={pbr.brassRoughness} roughness={0.3} metalness={0.86} />
          </mesh>
        </group>
      ))}
    </CulledFloor>
  );
};

/** Creates a crisp Xuan-paper hanging scroll CanvasTexture with expressive vertical ink calligraphy & vermilion seal */
function createCalligraphyScrollTexture(variant: number): THREE.CanvasTexture {
  const w = 256;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm aged Xuan paper gradient
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#F3ECDC');
  bg.addColorStop(0.5, '#EDE4CF');
  bg.addColorStop(1, '#E3D7BF');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle silk brocade mounting border
  ctx.strokeStyle = 'rgba(130, 108, 78, 0.45)';
  ctx.lineWidth = 8;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.strokeStyle = 'rgba(42, 48, 56, 0.25)';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, w - 40, h - 40);

  // Distant misty ink-wash mountain wash in lower half
  ctx.fillStyle = 'rgba(48, 62, 74, 0.18)';
  ctx.beginPath();
  ctx.moveTo(24, 620);
  ctx.quadraticCurveTo(85, 480 + (variant % 2) * 35, 138, 560);
  ctx.quadraticCurveTo(188, 445, 232, 600);
  ctx.lineTo(232, 700);
  ctx.lineTo(24, 700);
  ctx.closePath();
  ctx.fill();

  // Secondary darker foreground ink peak
  ctx.fillStyle = 'rgba(30, 38, 46, 0.30)';
  ctx.beginPath();
  ctx.moveTo(24, 660);
  ctx.quadraticCurveTo(96, 540, 165, 620);
  ctx.quadraticCurveTo(205, 575, 232, 650);
  ctx.lineTo(232, 710);
  ctx.lineTo(24, 710);
  ctx.closePath();
  ctx.fill();

  // Expressive vertical cursive brushwork glyphs (abstract calligraphic rhythm)
  ctx.strokeStyle = 'rgba(22, 26, 32, 0.86)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const colX = variant % 2 === 0 ? [156, 100] : [132, 78];
  colX.forEach((cx, cIdx) => {
    const count = cIdx === 0 ? 5 : 3;
    for (let i = 0; i < count; i++) {
      const cy = 96 + i * 68 + (cIdx * 24);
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

      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(cx - 15, cy + 4);
      ctx.quadraticCurveTo(cx + 4, cy + 12, cx + 16, cy + 2 + (seed % 6));
      ctx.stroke();
    }
  });

  // Classic vermilion square artist seal stamp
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

/** 3F · 唐宋水墨山水 (Tang-Song Ink-Wash Mountains) */
const Floor03InkWashMountains: React.FC = () => {
  const mountainMats = useMemo(
    () => [
      createInkWashMountainMaterial('#243442', '#EFE9DD', 0.92, 0.3),
      createInkWashMountainMaterial('#384C5C', '#F2ECE2', 0.84, 1.8),
      createInkWashMountainMaterial('#526776', '#F4EFE6', 0.72, 3.1),
      createInkWashMountainMaterial('#748694', '#F6F2EA', 0.56, 4.5),
    ],
    []
  );
  const scrollTextures = useMemo(
    () => [createCalligraphyScrollTexture(0), createCalligraphyScrollTexture(1)],
    []
  );

  const pinesRef = useRef<THREE.InstancedMesh>(null);
  const pineCount = 22;

  useEffect(() => {
    if (!pinesRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pineCount; i++) {
      const a = (i / pineCount) * Math.PI * 2 + 0.12;
      const r = 14.8 + (i % 3) * 2.4;
      // Raise pines cleanly above the mist shelf so gnarled trunks & flat cloud-tuft canopies read fully
      dummy.position.set(Math.cos(a) * r, -0.5 + (i % 3) * 0.8, Math.sin(a) * r);
      dummy.rotation.set(0, -a + (i % 4) * 0.45, (i % 2 === 0 ? 1 : -1) * 0.06);
      const s = 0.86 + (i % 4) * 0.22;
      dummy.scale.set(s, s * 0.96, s);
      dummy.updateMatrix();
      pinesRef.current.setMatrixAt(i, dummy.matrix);
    }
    pinesRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  // Organic gnarled Chinese ink pine grounded on a dark rocky crag pedestal (no bare floating sticks!)
  const pineGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const crag = new THREE.DodecahedronGeometry(0.95, 1);
    crag.scale(1.45, 0.52, 1.25);
    crag.translate(0, 0.15, 0);
    parts.push(crag.toNonIndexed());

    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.2, 0),
      new THREE.Vector3(-0.26, 1.05, 0.12),
      new THREE.Vector3(0.22, 1.95, -0.08),
      new THREE.Vector3(-0.18, 2.75, 0.06),
    ]);
    parts.push(new THREE.TubeGeometry(trunkCurve, 12, 0.1, 7, false).toNonIndexed());

    const limbA = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 1.45, 0),
      new THREE.Vector3(0.68, 1.72, 0.18),
      new THREE.Vector3(1.18, 1.85, 0.12),
    ]);
    parts.push(new THREE.TubeGeometry(limbA, 8, 0.05, 6, false).toNonIndexed());

    const limbB = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.16, 2.05, 0.04),
      new THREE.Vector3(-0.76, 2.32, -0.14),
      new THREE.Vector3(-1.12, 2.42, -0.04),
    ]);
    parts.push(new THREE.TubeGeometry(limbB, 8, 0.048, 6, false).toNonIndexed());

    const pads = [
      { pos: [1.15, 1.98, 0.12], sx: 1.28, sy: 0.26, sz: 0.82 },
      { pos: [0.68, 2.08, 0.16], sx: 0.92, sy: 0.24, sz: 0.64 },
      { pos: [-1.05, 2.55, -0.04], sx: 1.18, sy: 0.26, sz: 0.74 },
      { pos: [-0.18, 2.95, 0.06], sx: 1.38, sy: 0.30, sz: 0.86 },
      { pos: [0.36, 2.86, -0.06], sx: 0.88, sy: 0.22, sz: 0.58 },
    ];
    for (const p of pads) {
      const tuft = new THREE.IcosahedronGeometry(0.84, 1);
      tuft.scale(p.sx, p.sy, p.sz);
      tuft.translate(p.pos[0], p.pos[1], p.pos[2]);
      parts.push(tuft.toNonIndexed());
    }
    return mergeGeometries(parts)!;
  }, []);

  // Place hero calligraphy scrolls directly inside open right courtyard vista (3.72 rad) + ring
  const bannerAngles = [1.55, 2.65, 3.72, 4.45, 5.45];

  return (
    <CulledFloor floorIdx={2}>
      {/* Closer, layered Shanshui calligraphy ridge silhouettes sweeping right across open sightline */}
      {[16.5, 23.0, 31.0, 42.0].map((r, i) => (
        <mesh key={`ink-ridge-${i}`} position={[0, 0.2 + i * 1.15, 0]}>
          <cylinderGeometry args={[r, r, 14 + i * 3.0, 84, 1, true]} />
          <primitive object={mountainMats[i]} attach="material" />
        </mesh>
      ))}
      {/* Layered scroll-mist shelves seated below pines so trunks & crags stay grounded */}
      {[-0.95, -2.2, -3.5].map((my, i) => (
        <mesh key={`ink-mist-${i}`} position={[0, my, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[10.2, 68, 64]} />
          <meshBasicMaterial color={i === 0 ? '#F2ECE0' : '#E7DFD0'} transparent opacity={0.48 + i * 0.14} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* Organic gnarled ink pines on rocky crags */}
      <instancedMesh ref={pinesRef} args={[pineGeo, undefined, pineCount]}>
        <meshStandardMaterial color="#1F2933" roughness={0.94} />
      </instancedMesh>
      {/* Hanging Xuan-paper calligraphy scrolls with real brush strokes & vermilion seal */}
      {bannerAngles.map((a, idx) => (
        <group key={`scroll-banner-${idx}`} position={[Math.cos(a) * 13.4, 1.55 + (idx % 2) * 0.85, Math.sin(a) * 13.4]} rotation={[0, -a + Math.PI * 0.5, 0]}>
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

/** 4F · 中世纪手抄本 (Medieval Scriptorium Cloister) */
const Floor04MedievalCloister: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const amberShaftMat = useMemo(() => createVolumetricBeamMaterial('#F7C57A', 0.1, 2.4), []);
  const archRef = useRef<THREE.InstancedMesh>(null);
  const archCount = 12;

  const gothicArchGeo = useMemo(() => {
    const outer = new THREE.Shape();
    outer.moveTo(-2.1, -2.5);
    outer.lineTo(2.1, -2.5);
    outer.lineTo(2.1, 6.2);
    outer.quadraticCurveTo(1.85, 9.6, 0, 11.2);
    outer.quadraticCurveTo(-1.85, 9.6, -2.1, 6.2);
    outer.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-1.42, -2.5);
    hole.lineTo(1.42, -2.5);
    hole.lineTo(1.42, 5.8);
    hole.quadraticCurveTo(1.22, 8.6, 0, 9.9);
    hole.quadraticCurveTo(-1.22, 8.6, -1.42, 5.8);
    hole.closePath();
    outer.holes.push(hole);

    const g = new THREE.ExtrudeGeometry(outer, {
      depth: 0.72,
      curveSegments: 16,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
    });
    g.translate(0, 0, -0.36);
    return g;
  }, []);

  useEffect(() => {
    if (!archRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < archCount; i++) {
      const a = (i / archCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 16.4, 0.2, Math.sin(a) * 16.4);
      dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      archRef.current.setMatrixAt(i, dummy.matrix);
    }
    archRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <CulledFloor floorIdx={3}>
      {/* Cloister stone floor ring */}
      <mesh position={[0, -0.6, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[10.8, 22, 48]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#8E8477" roughness={0.94} />
      </mesh>
      <instancedMesh ref={archRef} args={[gothicArchGeo, undefined, archCount]} receiveShadow>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={STONE_NORMAL_SCALE} color="#9E9486" roughness={0.92} />
      </instancedMesh>
      {/* Warm amber lancet light shafts pouring through gothic cloister arches */}
      {[1.1, 2.2, 3.6, 5.1].map((a, idx) => (
        <mesh key={idx} position={[Math.cos(a) * 13.8, 4.4, Math.sin(a) * 13.8]} rotation={[0.25, -a, -0.42]}>
          <cylinderGeometry args={[0.9, 2.6, 12.0, 20, 1, true]} />
          <primitive object={amberShaftMat} attach="material" />
        </mesh>
      ))}
    </CulledFloor>
  );
};

// ============================================================================
// ACT II (5F–8F) · 东亚物语与浪漫主义
// ============================================================================

/** 5F · 江户浮世绘 (Edo Ukiyo-e Pavilion) */
const Floor05EdoUkiyoe: React.FC = () => {
  const waveMat = useMemo(() => createHokusaiWaveMaterial(), []);
  const sakuraRef = useRef<THREE.InstancedMesh>(null);
  const petalCount = 130;

  const petalSeeds = useMemo(
    () =>
      Array.from({ length: petalCount }, (_, i) => ({
        a: (i * 2.39996) % (Math.PI * 2),
        r: 5.2 + ((i * 19) % 100) * 0.16,
        y: (i * 0.37) % 10.0,
        speed: 0.32 + (i % 5) * 0.1,
        phase: i * 0.85,
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    if (Math.abs(4 - pilgrimTelemetry.progressFloors) > 0.85) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    waveMat.uniforms.uTime.value = t;
    if (sakuraRef.current) {
      for (let i = 0; i < petalCount; i++) {
        const p = petalSeeds[i];
        p.y -= p.speed * dt;
        if (p.y < -0.5) p.y = 10.2;
        const driftA = p.a + t * 0.05 + Math.sin(t + p.phase) * 0.07;
        dummy.position.set(Math.cos(driftA) * p.r, p.y, Math.sin(driftA) * p.r);
        dummy.rotation.set(t * 0.9 + p.phase, driftA, Math.sin(t * 0.8 + p.phase));
        dummy.scale.set(0.085, 0.052, 0.015);
        dummy.updateMatrix();
        sakuraRef.current.setMatrixAt(i, dummy.matrix);
      }
      sakuraRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  // Proud hero Torii gates framed right in 5f_hero open right vista (3.68 rad) & portal_arch (2.65 rad)!
  const toriiAngles = [1.48, 2.65, 3.68, 4.75];

  return (
    <CulledFloor floorIdx={4}>
      {/* Matte painterly Hokusai woodblock ocean swells (zero chrome sheen) */}
      {[15.2, 22.0, 30.5].map((r, idx) => (
        <mesh key={`wave-${idx}`} position={[0, -1.6 + idx * 0.48, 0]}>
          <cylinderGeometry args={[r, r + 1.4, 3.8 + idx * 1.1, 72, 1, true]} />
          <primitive object={waveMat} attach="material" />
        </mesh>
      ))}
      <mesh position={[0, -2.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[10.2, 78, 64]} />
        <meshStandardMaterial color="#183656" roughness={0.96} metalness={0.0} />
      </mesh>
      {/* Iconic snow-capped Mt. Fuji framed squarely in open right sightline of 5f_hero (4.05 rad) */}
      <group position={[Math.cos(4.05) * 42, -2.4, Math.sin(4.05) * 42]}>
        <mesh position={[0, 11.5, 0]}>
          <coneGeometry args={[23, 23, 40]} />
          <meshStandardMaterial color="#2D4663" roughness={0.96} metalness={0.0} />
        </mesh>
        <mesh position={[0, 19.4, 0]}>
          <coneGeometry args={[7.8, 7.8, 40]} />
          <meshStandardMaterial color="#F7F0E4" roughness={0.94} metalness={0.0} />
        </mesh>
      </group>
      {/* 4 Vermilion Lacquered Torii Gate Monuments */}
      {toriiAngles.map((a, idx) => (
        <group key={`torii-${idx}`} position={[Math.cos(a) * 15.8, -1.2, Math.sin(a) * 15.8]} rotation={[0, -a + Math.PI * 0.5, 0]}>
          {[-2.3, 2.3].map((px, pIdx) => (
            <group key={pIdx} position={[px, 0, 0]}>
              <mesh position={[0, 0.45, 0]}>
                <cylinderGeometry args={[0.38, 0.48, 0.9, 14]} />
                <meshStandardMaterial color="#272426" roughness={0.9} />
              </mesh>
              <mesh position={[0, 3.8, 0]}>
                <cylinderGeometry args={[0.28, 0.34, 6.2, 16]} />
                <meshStandardMaterial color="#C23528" roughness={0.44} />
              </mesh>
            </group>
          ))}
          <mesh position={[0, 5.4, 0]}>
            <boxGeometry args={[6.4, 0.38, 0.36]} />
            <meshStandardMaterial color="#C23528" roughness={0.44} />
          </mesh>
          <mesh position={[0, 6.75, 0]}>
            <boxGeometry args={[8.2, 0.48, 0.76]} />
            <meshStandardMaterial color="#C23528" roughness={0.4} />
          </mesh>
          <mesh position={[0, 7.08, 0]}>
            <boxGeometry args={[8.5, 0.18, 0.88]} />
            <meshStandardMaterial color="#1F1B1C" roughness={0.55} />
          </mesh>
          <mesh position={[0, 6.1, 0]}>
            <boxGeometry args={[0.72, 1.12, 0.24]} />
            <meshStandardMaterial color="#1F1B1C" roughness={0.45} />
          </mesh>
        </group>
      ))}
      {/* Soft translucent blush sakura petals (no dark Sobel outlines) */}
      <instancedMesh ref={sakuraRef} args={[undefined, undefined, petalCount]}>
        <circleGeometry args={[0.5, 6]} />
        <meshBasicMaterial color="#F8D2DC" side={THREE.DoubleSide} transparent opacity={0.78} depthWrite={false} />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 6F · 莎翁星夜剧场 (Shakespearean Midnight Globe) */
const Floor06ShakespeareGlobe: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const tiers = [0.6, 3.6, 6.6];
  const segments = 16;

  return (
    <CulledFloor floorIdx={5}>
      {tiers.map((ty, ti) => (
        <group key={`tier-${ti}`} position={[0, ty, 0]}>
          {Array.from({ length: segments }, (_, i) => {
            const a = (i / segments) * Math.PI * 2;
            const r = 18.2;
            return (
              <group key={i} position={[Math.cos(a) * r, 0, Math.sin(a) * r]} rotation={[0, -a + Math.PI * 0.5, 0]}>
                {/* Plaster panel bay */}
                <mesh position={[0, 1.4, 0]}>
                  <boxGeometry args={[6.9, 2.7, 0.45]} />
                  <meshStandardMaterial color="#CFC6B8" normalMap={pbr.plasterNormal} roughness={0.94} />
                </mesh>
                {/* Dark oak half-timber frame */}
                <mesh position={[0, 0.08, 0.26]}>
                  <boxGeometry args={[7.2, 0.26, 0.22]} />
                  <meshStandardMaterial map={pbr.oakAlbedo} color="#4A3423" roughness={0.86} />
                </mesh>
                <mesh position={[0, 2.72, 0.26]}>
                  <boxGeometry args={[7.2, 0.28, 0.24]} />
                  <meshStandardMaterial map={pbr.oakAlbedo} color="#4A3423" roughness={0.86} />
                </mesh>
                <mesh position={[-3.35, 1.4, 0.28]}>
                  <boxGeometry args={[0.28, 2.8, 0.26]} />
                  <meshStandardMaterial map={pbr.oakAlbedo} color="#3F2B1D" roughness={0.86} />
                </mesh>
                {/* Hanging warm brass stage lantern on every other bay */}
                {ti === 1 && i % 2 === 0 && (
                  <group position={[0, -0.4, -1.6]}>
                    <mesh>
                      <cylinderGeometry args={[0.16, 0.12, 0.36, 8]} />
                      <meshStandardMaterial color="#FFD28A" emissive="#FFB347" emissiveIntensity={1.25} roughness={0.3} />
                    </mesh>
                  </group>
                )}
              </group>
            );
          })}
        </group>
      ))}
    </CulledFloor>
  );
};

/** 7F · 印象派花园 (Impressionist Sunlit Garden with Grounded Planters & Monet Brushwork) */
const Floor07ImpressionistGarden: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const cypressMat = useMemo(() => createPainterlyFoliageMaterial('#25422D', '#5D8047'), []);
  const hedgeMat = useMemo(() => createPainterlyFoliageMaterial('#2E5537', '#6E9956'), []);
  const blossomMat = useMemo(() => createPainterlyFoliageMaterial('#9B6B9B', '#F0C778'), []);

  const cypressCardsRef = useRef<THREE.InstancedMesh>(null);
  const hedgeCardsRef = useRef<THREE.InstancedMesh>(null);
  const blossomCardsRef = useRef<THREE.InstancedMesh>(null);
  const cypressCoresRef = useRef<THREE.InstancedMesh>(null);

  const pavTransforms: PavilionTransform[] = useMemo(
    () =>
      [42, 145, 225, 315].map((deg) => {
        const a = (deg * Math.PI) / 180;
        return { position: [Math.cos(a) * 19.5, 0, Math.sin(a) * 19.5], rotation: [0, -a + Math.PI * 0.5, 0], scale: 1.15 };
      }),
    []
  );

  useEffect(() => {
    const dummy = new THREE.Object3D();
    // Fuller Tuscan cypresses: slim dark olive core wrapped densely in painterly foliage cards
    const trees = Array.from({ length: 16 }, (_, i) => {
      const a = (i / 16) * Math.PI * 2 + 0.1;
      const r = 15.6 + (i % 3) * 2.1;
      return { x: Math.cos(a) * r, z: Math.sin(a) * r, h: 6.2 + (i % 4) * 1.1 };
    });
    if (cypressCoresRef.current) {
      trees.forEach((tree, i) => {
        dummy.position.set(tree.x, tree.h * 0.45, tree.z);
        dummy.rotation.set(0, i * 0.4, 0);
        dummy.scale.set(0.62, tree.h * 0.92, 0.62);
        dummy.updateMatrix();
        cypressCoresRef.current!.setMatrixAt(i, dummy.matrix);
      });
      cypressCoresRef.current.instanceMatrix.needsUpdate = true;
    }
    if (cypressCardsRef.current) {
      let idx = 0;
      for (const tree of trees) {
        for (let c = 0; c < 20; c++) {
          const frac = c / 20;
          const rOff = (1 - frac * 0.78) * 0.66;
          const ang = c * 2.39996;
          dummy.position.set(tree.x + Math.cos(ang) * rOff, 0.6 + frac * tree.h * 0.88, tree.z + Math.sin(ang) * rOff);
          dummy.rotation.set(Math.sin(c) * 0.25, ang, Math.cos(c) * 0.2);
          const s = (1.1 - frac * 0.42) * 1.05;
          dummy.scale.set(s * 0.76, s * 1.05, 1);
          dummy.updateMatrix();
          cypressCardsRef.current.setMatrixAt(idx++, dummy.matrix);
        }
      }
      cypressCardsRef.current.count = idx;
      cypressCardsRef.current.instanceMatrix.needsUpdate = true;
    }

    // Grounded dense green garden bed hedges seated flush inside travertine planter curb
    if (hedgeCardsRef.current) {
      let idx = 0;
      for (let i = 0; i < 200; i++) {
        const a = (i / 200) * Math.PI * 2;
        const r = 13.5 + (i % 5) * 0.48;
        dummy.position.set(Math.cos(a) * r, 0.28 + (i % 3) * 0.26, Math.sin(a) * r);
        dummy.rotation.set(0.18 * Math.sin(i), -a + (i % 4) * 0.5, 0.14 * Math.cos(i));
        dummy.scale.set(1.05, 0.86, 1);
        dummy.updateMatrix();
        hedgeCardsRef.current.setMatrixAt(idx++, dummy.matrix);
      }
      hedgeCardsRef.current.count = idx;
      hedgeCardsRef.current.instanceMatrix.needsUpdate = true;
    }

    // Soft Monet lavender/iris/marigold blossoms nestled low inside the green hedge beds (NOT floating above!)
    if (blossomCardsRef.current) {
      let idx = 0;
      for (let i = 0; i < 120; i++) {
        const a = (i / 120) * Math.PI * 2 + 0.04;
        const r = 13.55 + (i % 4) * 0.52;
        dummy.position.set(Math.cos(a) * r, 0.45 + (i % 2) * 0.28, Math.sin(a) * r);
        dummy.rotation.set(0.22, -a + i * 0.4, 0.14 * Math.sin(i));
        dummy.scale.set(0.56, 0.52, 1);
        dummy.updateMatrix();
        blossomCardsRef.current.setMatrixAt(idx++, dummy.matrix);
      }
      blossomCardsRef.current.count = idx;
      blossomCardsRef.current.instanceMatrix.needsUpdate = true;
    }
  }, []);

  useFrame((state) => {
    if (Math.abs(6 - pilgrimTelemetry.progressFloors) > 0.85) return;
    const t = state.clock.elapsedTime;
    cypressMat.uniforms.uTime.value = t;
    hedgeMat.uniforms.uTime.value = t;
    blossomMat.uniforms.uTime.value = t * 1.1;
  });

  const planterCurbGeo = useMemo(
    () => buildCleanRingSlabGeometry(13.05, 13.38, 0.46, 0.04, 0, Math.PI * 2, 56, 0.14),
    []
  );

  return (
    <CulledFloor floorIdx={6}>
      {/* Sunlit Mediterranean terrace ring */}
      <mesh position={[0, -0.25, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[10.8, 30, 56]} />
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          normalScale={SOFT_CURB_NORMAL_SCALE}
          color="#EAE1CE"
          roughness={0.94}
        />
      </mesh>
      {/* Impressionist lily-pond reflecting basin */}
      <mesh position={[0, -0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[10.9, 13.1, 56]} />
        <meshStandardMaterial color="#4C7A8A" roughness={0.22} metalness={0.25} />
      </mesh>
      {/* Grounded travertine planter curb anchoring garden beds flush */}
      <mesh geometry={planterCurbGeo} position={[0, 0.24, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal}
          color="#E4DBCA"
          roughness={0.92}
        />
      </mesh>
      <InstancedFormaPavilions transforms={pavTransforms} tintHex="#F2E4CC" hideStele />
      <instancedMesh ref={cypressCoresRef} args={[undefined, undefined, 16]}>
        <coneGeometry args={[1, 1, 10]} />
        <meshStandardMaterial color="#27462F" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={cypressCardsRef} args={[undefined, undefined, 16 * 20]}>
        <planeGeometry args={[1, 1]} />
        <primitive object={cypressMat} attach="material" />
      </instancedMesh>
      <instancedMesh ref={hedgeCardsRef} args={[undefined, undefined, 200]}>
        <planeGeometry args={[1, 1]} />
        <primitive object={hedgeMat} attach="material" />
      </instancedMesh>
      <instancedMesh ref={blossomCardsRef} args={[undefined, undefined, 120]}>
        <planeGeometry args={[1, 1]} />
        <primitive object={blossomMat} attach="material" />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 8F · 浪漫主义风暴海 (Romantic Storm Coast) */
const Floor08RomanticStormCoast: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const moonBeamMat = useMemo(() => createVolumetricBeamMaterial('#B8D0F0', 0.095, 2.5), []);

  const stacks = useMemo(
    () =>
      [0.4, 1.35, 2.15, 2.95, 3.85, 4.75, 5.55].map((a, i) => ({
        x: Math.cos(a) * (17.5 + (i % 3) * 3.4),
        z: Math.sin(a) * (17.5 + (i % 3) * 3.4),
        r: 2.2 + (i % 3) * 0.9,
        h: 11.5 + (i % 4) * 3.6,
        rot: i * 0.65,
      })),
    []
  );

  return (
    <CulledFloor floorIdx={7}>
      {/* Dark storm sea */}
      <mesh position={[0, -1.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[9.5, 76, 64]} />
        <meshStandardMaterial color="#182736" roughness={0.34} metalness={0.38} />
      </mesh>
      {/* Basalt sea stacks */}
      {stacks.map((s, i) => (
        <mesh key={i} position={[s.x, s.h * 0.35 - 2.0, s.z]} rotation={[0.04 * (i % 2 === 0 ? 1 : -1), s.rot, 0.06]}>
          <cylinderGeometry args={[s.r * 0.42, s.r, s.h, 8]} />
          <meshStandardMaterial
            map={pbr.basaltAlbedo}
            normalMap={pbr.basaltNormal}
            color="#353E4A"
            roughness={0.92}
          />
        </mesh>
      ))}
      {/* Misty foaming spray sheet */}
      <mesh position={[0, -0.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[12.5, 48, 56]} />
        <meshBasicMaterial color="#9BB0C4" transparent opacity={0.2} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* Moonlit cloud break & beam */}
      <mesh position={[-18, 22, 24]}>
        <sphereGeometry args={[3.4, 28, 24]} />
        <meshBasicMaterial color="#E6F0FC" fog={false} />
      </mesh>
      <mesh position={[-9, 9, 12]} rotation={[0.35, -0.4, 0.48]}>
        <cylinderGeometry args={[2.2, 6.4, 24, 24, 1, true]} />
        <primitive object={moonBeamMat} attach="material" />
      </mesh>
    </CulledFloor>
  );
};

// ============================================================================
// ACT III (9F–12F) · 城市现代性与魔幻现实
// ============================================================================

/** 9F · 维多利亚雾都 (Victorian Fog Metropolis) */
const Floor09VictorianFogCity: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const curtain = useMemo(() => getCurtainWallTextures(), []);
  const towersRef = useRef<THREE.InstancedMesh>(null);
  const count = 32;

  useEffect(() => {
    if (!towersRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 2) * 0.05;
      const r = 21 + (i % 3) * 5.2;
      const h = 24 + (i % 5) * 4.5;
      dummy.position.set(Math.cos(a) * r, h * 0.5 - 16, Math.sin(a) * r);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(2.8 + (i % 3) * 0.9, h, 2.8 + ((i + 1) % 3) * 0.8);
      dummy.updateMatrix();
      towersRef.current.setMatrixAt(i, dummy.matrix);
    }
    towersRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <CulledFloor floorIdx={8}>
      <instancedMesh ref={towersRef} args={[undefined, undefined, count]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial
          map={curtain.map}
          emissiveMap={curtain.emissiveMap}
          emissive="#FFBE6B"
          emissiveIntensity={0.62}
          color="#6A737C"
          roughness={0.85}
        />
      </instancedMesh>
      {/* Dense Victorian fog shelf */}
      <mesh position={[0, -1.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[10.5, 76, 64]} />
        <meshBasicMaterial color="#9BA6B2" transparent opacity={0.44} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* Warm brass streetlamp beacons */}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * 14.5, -0.4, Math.sin(a) * 14.5]}>
            <mesh position={[0, 1.8, 0]}>
              <cylinderGeometry args={[0.06, 0.1, 3.8, 8]} />
              <meshStandardMaterial color="#34383C" roughness={0.6} metalness={0.65} />
            </mesh>
            <mesh position={[0, 3.85, 0]}>
              <sphereGeometry args={[0.28, 12, 10]} />
              <meshStandardMaterial
                color="#FFD79A"
                emissive="#FFA942"
                emissiveIntensity={1.35}
                roughnessMap={pbr.brassRoughness}
              />
            </mesh>
          </group>
        );
      })}
    </CulledFloor>
  );
};

/** 10F · 俄国冬夜铁道 (Russian Winter Nocturne) */
const Floor10RussianWinter: React.FC = () => {
  const snowRef = useRef<THREE.InstancedMesh>(null);
  const pinesRef = useRef<THREE.InstancedMesh>(null);
  const snowCount = 220;
  const pineCount = 28;

  const snowSeeds = useMemo(
    () =>
      Array.from({ length: snowCount }, (_, i) => ({
        a: (i * 2.39996) % (Math.PI * 2),
        r: 4.0 + ((i * 29) % 100) * 0.18,
        y: (i * 0.41) % 12.0,
        speed: 0.55 + (i % 5) * 0.18,
      })),
    []
  );
  const dummy = useMemo(() => new THREE.Object3D(), []);

  useEffect(() => {
    if (!pinesRef.current) return;
    for (let i = 0; i < pineCount; i++) {
      const a = (i / pineCount) * Math.PI * 2;
      const r = 15.6 + (i % 3) * 2.8;
      const s = 0.9 + (i % 4) * 0.35;
      dummy.position.set(Math.cos(a) * r, -1.2 + s * 2.2, Math.sin(a) * r);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(s, s * 1.45, s);
      dummy.updateMatrix();
      pinesRef.current.setMatrixAt(i, dummy.matrix);
    }
    pinesRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  useFrame((_, delta) => {
    if (Math.abs(9 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    if (!snowRef.current) return;
    const dt = Math.min(delta, 0.05);
    for (let i = 0; i < snowCount; i++) {
      const s = snowSeeds[i];
      s.y -= s.speed * dt;
      if (s.y < -1.0) s.y = 11.5;
      dummy.position.set(Math.cos(s.a) * s.r, s.y, Math.sin(s.a) * s.r);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.setScalar(0.055);
      dummy.updateMatrix();
      snowRef.current.setMatrixAt(i, dummy.matrix);
    }
    snowRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <CulledFloor floorIdx={9}>
      {/* Snow-covered ground ring */}
      <mesh position={[0, -1.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[10.2, 68, 56]} />
        <meshStandardMaterial color="#CFD9E5" roughness={0.94} />
      </mesh>
      {/* Lantern-lit viaduct arches */}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * 19.2, -1.4, Math.sin(a) * 19.2]} rotation={[0, -a + Math.PI * 0.5, 0]}>
            <mesh position={[-2.2, 3.8, 0]}>
              <boxGeometry args={[1.2, 7.6, 1.4]} />
              <meshStandardMaterial color="#586170" roughness={0.9} />
            </mesh>
            <mesh position={[0, 7.4, 0]}>
              <boxGeometry args={[10.4, 1.2, 1.5]} />
              <meshStandardMaterial color="#677282" roughness={0.88} />
            </mesh>
            <mesh position={[0, 6.2, -0.9]}>
              <sphereGeometry args={[0.24, 10, 8]} />
              <meshStandardMaterial color="#FFE2B0" emissive="#FFAE4A" emissiveIntensity={1.25} />
            </mesh>
          </group>
        );
      })}
      {/* Dark conifer silhouettes */}
      <instancedMesh ref={pinesRef} args={[undefined, undefined, pineCount]}>
        <coneGeometry args={[1.5, 4.4, 9]} />
        <meshStandardMaterial color="#253440" roughness={0.94} />
      </instancedMesh>
      {/* Falling snowflakes */}
      <instancedMesh ref={snowRef} args={[undefined, undefined, snowCount]}>
        <sphereGeometry args={[1, 6, 6]} />
        <meshBasicMaterial color="#F2F6FA" transparent opacity={0.82} />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 11F · 拉美魔幻云城 (Latin-American Magical Realism Cloud City) */
const Floor11MagicalCloudCity: React.FC = () => {
  const cloudMat = useMemo(() => createCumulusCloudMaterial('#FFE0B8', '#B892B0'), []);
  const butterflyMat = useMemo(() => createPaperButterflyMaterial(), []);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);

  const cloudsRef = useRef<THREE.InstancedMesh>(null);
  const butterfliesRef = useRef<THREE.InstancedMesh>(null);
  const airshipRef = useRef<THREE.Group>(null);

  const cloudCount = 160;
  const butterflyCount = 110;

  const cloudSeeds = useMemo(
    () =>
      Array.from({ length: cloudCount }, (_, i) => {
        const a = (i / cloudCount) * Math.PI * 2 * 3 + (i % 5) * 0.11;
        const r = 15.5 + (i % 4) * 5.8;
        const y = -3.4 + (i % 3) * 1.2;
        return { a, r, y, sx: 3.8 + (i % 4) * 1.1, sy: 0.72 + (i % 3) * 0.25, sz: 3.2 + ((i + 1) % 3) * 0.9 };
      }),
    []
  );

  const bSeeds = useMemo(
    () =>
      Array.from({ length: butterflyCount }, (_, i) => ({
        a: (i / butterflyCount) * Math.PI * 2,
        r: 7.2 + (i % 7) * 1.65,
        y: 0.9 + (i % 6) * 1.15,
        speed: 0.22 + (i % 4) * 0.08,
        phase: i * 0.7,
      })),
    []
  );

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state) => {
    if (Math.abs(10 - pilgrimTelemetry.progressFloors) > 0.85) return;
    const t = state.clock.elapsedTime;
    butterflyMat.uniforms.uTime.value = t;
    if (cloudsRef.current) {
      for (let i = 0; i < cloudCount; i++) {
        const c = cloudSeeds[i];
        const a = c.a + t * 0.008;
        dummy.position.set(Math.cos(a) * c.r, c.y + Math.sin(t * 0.3 + i) * 0.12, Math.sin(a) * c.r);
        dummy.rotation.set(0, -a, 0);
        dummy.scale.set(c.sx, c.sy, c.sz);
        dummy.updateMatrix();
        cloudsRef.current.setMatrixAt(i, dummy.matrix);
      }
      cloudsRef.current.instanceMatrix.needsUpdate = true;
    }
    if (butterfliesRef.current) {
      for (let i = 0; i < butterflyCount; i++) {
        const b = bSeeds[i];
        const a = b.a + t * b.speed * 0.35;
        dummy.position.set(Math.cos(a) * b.r, b.y + Math.sin(t * 1.6 + b.phase) * 0.45, Math.sin(a) * b.r);
        dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
        dummy.scale.set(0.44, 0.32, 0.44);
        dummy.updateMatrix();
        butterfliesRef.current.setMatrixAt(i, dummy.matrix);
      }
      butterfliesRef.current.instanceMatrix.needsUpdate = true;
    }
    if (airshipRef.current) {
      airshipRef.current.position.y = 1.65 + Math.sin(t * 0.55) * 0.24;
      airshipRef.current.rotation.y = 0.58 + Math.sin(t * 0.18) * 0.05;
    }
  });

  return (
    <CulledFloor floorIdx={10}>
      <instancedMesh ref={cloudsRef} args={[undefined, undefined, cloudCount]}>
        <sphereGeometry args={[1, 14, 10]} />
        <primitive object={cloudMat} attach="material" />
      </instancedMesh>
      {/* Vibrant terracotta floating arches framed squarely in open right sightline */}
      {[3.45, 4.35, 1.55].map((a, idx) => (
        <group key={idx} position={[Math.cos(a) * 14.8, -0.6 + idx * 0.55, Math.sin(a) * 14.8]} rotation={[0, -a + Math.PI * 0.5, 0]}>
          <mesh>
            <torusGeometry args={[2.8, 0.46, 12, 32, Math.PI]} />
            <meshStandardMaterial color="#C86A4B" roughness={0.86} />
          </mesh>
          <mesh position={[-2.8, -0.9, 0]}>
            <boxGeometry args={[0.92, 1.8, 0.92]} />
            <meshStandardMaterial color="#D6875D" roughness={0.88} />
          </mesh>
          <mesh position={[2.8, -0.9, 0]}>
            <boxGeometry args={[0.92, 1.8, 0.92]} />
            <meshStandardMaterial color="#D6875D" roughness={0.88} />
          </mesh>
        </group>
      ))}
      {/* Hero Brass-and-Linen Literary Airship framed broadside in right-center sky */}
      <group ref={airshipRef} position={[Math.cos(3.98) * 14.5, 1.65, Math.sin(3.98) * 14.5]} rotation={[0, 0.58, 0]} scale={1.18}>
        <mesh rotation={[0, 0, Math.PI / 2]} scale={[1.0, 2.35, 1.0]}>
          <sphereGeometry args={[1.18, 28, 20]} />
          <meshStandardMaterial color="#F2E8D5" roughness={0.82} />
        </mesh>
        {[-1.3, 0, 1.3].map((rx, idx) => (
          <mesh key={idx} position={[rx, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[idx === 1 ? 1.19 : 0.99, 0.032, 10, 36]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughnessMap={pbr.brassRoughness} roughness={0.32} metalness={0.86} />
          </mesh>
        ))}
        <mesh position={[2.75, 0, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <coneGeometry args={[0.18, 0.56, 14]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.3} metalness={0.88} />
        </mesh>
        <mesh position={[0, -1.85, 0]}>
          <boxGeometry args={[1.45, 0.42, 0.52]} />
          <meshStandardMaterial map={pbr.oakAlbedo} roughness={0.78} />
        </mesh>
        {[-0.58, 0.58].map((cx) => (
          <mesh key={cx} position={[cx, -1.32, 0]}>
            <cylinderGeometry args={[0.015, 0.015, 0.8, 6]} />
            <meshStandardMaterial color="#6D5C3E" metalness={0.75} roughness={0.4} />
          </mesh>
        ))}
      </group>
      {/* Swirling golden paper butterflies */}
      <instancedMesh ref={butterfliesRef} args={[undefined, undefined, butterflyCount]}>
        <planeGeometry args={[1, 0.65, 2, 1]} />
        <primitive object={butterflyMat} attach="material" />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 12F · 爵士现代摩天楼 (Art Deco Jazz Skyline) */
const Floor12ArtDecoSkyline: React.FC = () => {
  const curtain = useMemo(() => getCurtainWallTextures(), []);
  const beamMat = useMemo(() => createVolumetricBeamMaterial('#F7D894', 0.075, 2.2), []);
  const searchRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (Math.abs(11 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    if (searchRef.current) {
      searchRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.35) * 0.25;
    }
  });

  const towers = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2;
        const r = 21 + (i % 3) * 4.5;
        return { x: Math.cos(a) * r, z: Math.sin(a) * r, a, h: 26 + (i % 4) * 5.2, w: 3.2 + (i % 3) * 0.8 };
      }),
    []
  );

  return (
    <CulledFloor floorIdx={11}>
      {towers.map((t, i) => (
        <group key={i} position={[t.x, -16, t.z]} rotation={[0, -t.a, 0]}>
          <mesh position={[0, t.h * 0.5, 0]}>
            <boxGeometry args={[t.w, t.h, t.w]} />
            <meshStandardMaterial
              map={curtain.map}
              emissiveMap={curtain.emissiveMap}
              emissive="#FFCF7C"
              emissiveIntensity={0.68}
              color="#2A3442"
              roughness={0.6}
              metalness={0.45}
            />
          </mesh>
          <mesh position={[0, t.h + 1.8, 0]}>
            <boxGeometry args={[t.w * 0.62, 3.6, t.w * 0.62]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.34} metalness={0.86} />
          </mesh>
          <mesh position={[0, t.h + 5.2, 0]}>
            <cylinderGeometry args={[0.04, 0.22, 3.4, 8]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.9} />
          </mesh>
        </group>
      ))}
      <group ref={searchRef}>
        {[0.8, 2.5, 4.4].map((a, idx) => (
          <mesh key={idx} position={[Math.cos(a) * 18, 6, Math.sin(a) * 18]} rotation={[0.42, -a, -0.3]}>
            <cylinderGeometry args={[0.45, 2.6, 26, 20, 1, true]} />
            <primitive object={beamMat} attach="material" />
          </mesh>
        ))}
      </group>
    </CulledFloor>
  );
};

// ============================================================================
// ACT IV (13F–16F) · 星辰精密与科幻黄金 (Pure Cinematic PBR)
// ============================================================================

/** 13F · 阿拉伯星盘台 (Arabian Astrolabe Observatory) */
const Floor13ArabianAstrolabe: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const obsModel = useEnhancedGLTF(FORMA_MODEL_PATHS.observatory);
  const ringsRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (Math.abs(12 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    if (ringsRef.current) {
      ringsRef.current.rotation.y += Math.min(delta, 0.05) * 0.06;
    }
  });

  return (
    <CulledFloor floorIdx={12}>
      <group ref={ringsRef} position={[0, 4.6, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[14.8, 0.14, 14, 96]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} normalMap={pbr.brassNormal} roughnessMap={pbr.brassRoughness} roughness={0.3} metalness={0.9} />
        </mesh>
        <mesh rotation={[0.38, 0.4, 0.18]}>
          <torusGeometry args={[16.8, 0.09, 12, 96]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughnessMap={pbr.brassRoughness} roughness={0.32} metalness={0.88} />
        </mesh>
        <mesh rotation={[-0.44, 1.1, 0.25]}>
          <torusGeometry args={[18.8, 0.075, 12, 96]} />
          <meshStandardMaterial color="#D8BE86" roughness={0.34} metalness={0.86} />
        </mesh>
      </group>
      {[1.6, 4.7].map((a, idx) => (
        <group key={idx} position={[Math.cos(a) * 19.2, -1.2, Math.sin(a) * 19.2]} rotation={[0, -a + Math.PI * 0.5, 0]}>
          <mesh position={[0, 1.8, 0]} receiveShadow>
            <cylinderGeometry args={[2.8, 3.6, 3.8, 24]} />
            <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#D8CEBA" roughness={0.92} />
          </mesh>
          <group position={[0, 3.7, 0]} scale={1.35}>
            <primitive object={obsModel.clone(true)} />
          </group>
        </group>
      ))}
    </CulledFloor>
  );
};

/** 14F · 凡尔纳月面 (Verne Lunar Mare & Crater Observatory) */
const Floor14VerneLunar: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const observatoryModel = useEnhancedGLTF(FORMA_MODEL_PATHS.observatory);
  const rocksRef = useRef<THREE.InstancedMesh>(null);
  const rockCount = 48;

  const { lunarTerrainGeo, boulderGeo, dishGeo } = useMemo(() => {
    const tGeo = new THREE.RingGeometry(0.001, 78, 72, 36);
    tGeo.rotateX(-Math.PI / 2);
    const pos = tGeo.attributes.position;
    const uv = tGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      pos.setY(i, getLunarHeight(x, z));
      uv.setXY(i, x * 0.048 + 0.5, z * 0.048 + 0.5);
    }
    uv.needsUpdate = true;
    tGeo.computeVertexNormals();

    const bGeo = new THREE.IcosahedronGeometry(1, 2);
    const bPos = bGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const x = bPos.getX(i);
      const y = bPos.getY(i);
      const z = bPos.getZ(i);
      const k = 1.0 + 0.22 * Math.sin(x * 3.1 + z * 2.4) * Math.cos(y * 2.8);
      bPos.setXYZ(i, x * k, y * k * 0.72, z * k);
    }
    bGeo.computeVertexNormals();

    const dishPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 14; i++) {
      const u = i / 14;
      dishPts.push(new THREE.Vector2(u * 2.6, u * u * 1.15));
    }
    return { lunarTerrainGeo: tGeo, boulderGeo: bGeo, dishGeo: new THREE.LatheGeometry(dishPts, 28) };
  }, []);

  useEffect(() => {
    if (!rocksRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < rockCount; i++) {
      const a = (i / rockCount) * Math.PI * 2 + (i % 3) * 0.11;
      const r = 11.4 + (i % 7) * 3.1;
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      const y = getLunarHeight(x, z);
      const s = 0.28 + (i % 5) * 0.18;
      dummy.position.set(x, y - s * 0.46, z);
      dummy.rotation.set((i % 4) * 0.2, a * 1.7, ((i + 1) % 3) * 0.25);
      dummy.scale.set(s * 1.38, s * 0.78, s * 1.18);
      dummy.updateMatrix();
      rocksRef.current.setMatrixAt(i, dummy.matrix);
    }
    rocksRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  const obsA = 1.45;
  const obsX = Math.cos(obsA) * 23;
  const obsZ = Math.sin(obsA) * 23;
  const obsY = getLunarHeight(obsX, obsZ);

  const dishA = 2.05;
  const dishX = Math.cos(dishA) * 25.5;
  const dishZ = Math.sin(dishA) * 25.5;
  const dishY = getLunarHeight(dishX, dishZ);

  return (
    <CulledFloor floorIdx={13}>
      <mesh geometry={lunarTerrainGeo} position={[0, -0.75, 0]} receiveShadow>
        <meshStandardMaterial map={pbr.lunarAlbedo} normalMap={pbr.basaltNormal} normalScale={new THREE.Vector2(0.68, 0.68)} color="#D2CEC6" roughness={0.96} />
      </mesh>
      <instancedMesh ref={rocksRef} args={[boulderGeo, undefined, rockCount]} position={[0, -0.75, 0]}>
        <meshStandardMaterial map={pbr.lunarAlbedo} color="#9A9B9E" roughness={0.95} />
      </instancedMesh>
      <group position={[obsX, obsY - 0.85, obsZ]} rotation={[0, -obsA + Math.PI * 0.65, 0]}>
        <mesh position={[0, 3.0, 0]} receiveShadow>
          <cylinderGeometry args={[2.55, 3.45, 6.2, 24]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.basaltNormal} color="#A9A69E" roughness={0.94} />
        </mesh>
        <group position={[0, 6.25, 0]} scale={1.65}>
          <primitive object={observatoryModel} />
        </group>
      </group>
      <group position={[dishX, dishY - 0.85, dishZ]} rotation={[0, -dishA + 0.5, 0]}>
        <mesh position={[0, 2.9, 0]}>
          <cylinderGeometry args={[0.98, 1.48, 6.0, 20]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#CCC8BF" roughness={0.92} />
        </mesh>
        <group position={[0, 6.55, 0]} rotation={[0.62, -0.45, 0]}>
          <mesh geometry={dishGeo}>
            <meshStandardMaterial color="#EAE6DD" roughness={0.58} metalness={0.38} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 1.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.6, 0.055, 10, 48]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.3} metalness={0.88} />
          </mesh>
        </group>
      </group>
      {/* Earthrise */}
      <mesh position={[Math.cos(1.75) * 48, 14.5, Math.sin(1.75) * 48]} rotation={[0.25, 1.9, -0.22]}>
        <sphereGeometry args={[5.4, 36, 28]} />
        <meshStandardMaterial map={pbr.earthAlbedo} roughness={0.84} metalness={0.04} />
      </mesh>
    </CulledFloor>
  );
};

/** 15F · 太阳系天体仪 (Golden Sci-Fi Solar System Orrery with Polar-UV Saturn Rings) */
const Floor15SolarOrrery: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const solarMat = useMemo(() => createSolarPhotosphereMaterial(), []);
  const coronaMat = useMemo(() => createSolarCoronaMaterial(), []);
  const sharedBrassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: BRUSHED_BRASS_HEX,
        normalMap: pbr.brassNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: pbr.brassRoughness,
        roughness: 0.31,
        metalness: 0.88,
      }),
    [pbr]
  );

  const saturnRingGeo = useMemo(() => {
    const innerR = 5.6;
    const outerR = 12.2;
    const geo = new THREE.RingGeometry(innerR, outerR, 72, 1);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const texInner = 108 / 512;
    const texOuter = 252 / 512;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const r = Math.hypot(x, y);
      const t = Math.max(0, Math.min(1, (r - innerR) / (outerR - innerR)));
      const texR = texInner + t * (texOuter - texInner);
      const invR = r > 1e-5 ? 1 / r : 0;
      uv.setXY(i, 0.5 + x * invR * texR, 0.5 + y * invR * texR);
    }
    uv.needsUpdate = true;
    return geo;
  }, []);

  const armillaryRef = useRef<THREE.Group>(null);
  const saturnGroupRef = useRef<THREE.Group>(null);
  const coronaRef = useRef<THREE.Mesh>(null);
  const innerArmRef = useRef<THREE.Group>(null);
  const outerArmRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    if (Math.abs(14 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    solarMat.uniforms.uTime.value = t;
    if (armillaryRef.current) armillaryRef.current.rotation.y += dt * 0.08;
    if (saturnGroupRef.current) saturnGroupRef.current.rotation.y += dt * 0.08;
    if (coronaRef.current) coronaRef.current.lookAt(state.camera.position);
    if (innerArmRef.current) innerArmRef.current.rotation.y = t * 0.24 + 2.55;
    if (outerArmRef.current) outerArmRef.current.rotation.y = -t * 0.16 + 0.35;
  });

  const satA = 3.98;
  return (
    <CulledFloor floorIdx={14}>
      {/* Centered inside open right void of 15f_hero so blazing Sun & gimbal dominate the vista */}
      <group position={[0, 2.0, 0]}>
        <mesh>
          <sphereGeometry args={[1.28, 40, 36]} />
          <primitive object={solarMat} attach="material" />
        </mesh>
        <mesh ref={coronaRef}>
          <planeGeometry args={[6.8, 6.8]} />
          <primitive object={coronaMat} attach="material" />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.045, 0.045, 7.6, 12]} />
          <primitive object={sharedBrassMat} attach="material" />
        </mesh>
        <group rotation={[0.12, 0, -0.06]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[3.25, 0.055, 12, 96]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
        </group>
        <group ref={armillaryRef}>
          <mesh rotation={[0.38, 0.25, 0.14]}>
            <torusGeometry args={[2.35, 0.042, 12, 72]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <mesh rotation={[-0.48, 0.72, 0.28]}>
            <torusGeometry args={[3.65, 0.028, 12, 72]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
        </group>
        <group ref={innerArmRef}>
          <mesh position={[1.45, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.022, 0.022, 2.9, 8]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <mesh position={[2.9, 0.36, 0]}>
            <sphereGeometry args={[0.28, 24, 24]} />
            <meshStandardMaterial map={pbr.travertineAlbedo} color="#D4A672" roughness={0.78} />
          </mesh>
        </group>
        <group ref={outerArmRef}>
          <mesh position={[1.95, -0.35, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.022, 0.022, 3.9, 8]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <mesh position={[3.9, 0.28, 0]}>
            <sphereGeometry args={[0.38, 24, 24]} />
            <meshStandardMaterial map={pbr.lunarAlbedo} color="#8BA2BA" roughness={0.8} />
          </mesh>
        </group>
      </group>
      {/* Hero Ringed Saturn framed cleanly in upper-right vista with Cassini & Encke divisions */}
      <group ref={saturnGroupRef} position={[Math.cos(satA) * 21.5, 3.4, Math.sin(satA) * 21.5]}>
        <mesh>
          <sphereGeometry args={[5.4, 48, 36]} />
          <meshStandardMaterial map={pbr.saturnAlbedo} roughness={0.84} metalness={0.02} />
        </mesh>
        <mesh geometry={saturnRingGeo} rotation={[Math.PI * 0.41, 0.28, 0.14]}>
          <meshStandardMaterial map={pbr.saturnRingMap} transparent roughness={0.85} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh position={[9.4, 1.4, 2.2]}>
          <sphereGeometry args={[0.62, 20, 20]} />
          <meshStandardMaterial color="#D4BE98" roughness={0.88} />
        </mesh>
      </group>
    </CulledFloor>
  );
};

/** 16F · 银河星尘带 (Milky Way Spiral Galaxy) */
const Floor16MilkyWay: React.FC = () => {
  const galaxyGroupRef = useRef<THREE.Group>(null);
  const astrolabeRef = useRef<THREE.Group>(null);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const galaxyMat = useMemo(() => createGalaxyPointsMaterial(), []);
  const nebulaMat = useMemo(() => createMilkyWayNebulaMaterial(), []);
  const dustLaneMat = useMemo(() => createGalacticDustLaneMaterial(), []);

  const { positions, colors, sizes } = useMemo(() => {
    const count = 9000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    const cCore = new THREE.Color('#F6E6C6');
    const cGold = new THREE.Color('#D4B17A');
    const cArm = new THREE.Color('#A9BBD1');
    const tmp = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const arm = i % 2;
      const frac = Math.pow(i / count, 0.85);
      const r = 2.6 + frac * 34.0;
      const spin = frac * Math.PI * 4.4;
      const angle = arm * Math.PI + spin + Math.sin(i * 12.9898) * 0.44;
      const spread = (1.15 - frac * 0.45) * 1.85;
      pos[i * 3] = Math.cos(angle) * r + Math.cos(i * 4.3) * Math.sin(i * 1.7) * spread;
      pos[i * 3 + 1] = Math.sin(i * 7.7) * (1.4 - frac * 0.8) * 0.85;
      pos[i * 3 + 2] = Math.sin(angle) * r + Math.sin(i * 3.1) * Math.cos(i * 2.3) * spread;
      tmp.copy(frac < 0.25 ? cCore : cGold).lerp(frac < 0.25 ? cGold : cArm, frac < 0.25 ? frac / 0.25 : (frac - 0.25) / 0.75);
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
      sz[i] = 0.26 + (i % 7) * 0.08;
    }
    return { positions: pos, colors: col, sizes: sz };
  }, []);

  useFrame((_, delta) => {
    if (Math.abs(15 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    const dt = Math.min(delta, 0.05);
    if (galaxyGroupRef.current) galaxyGroupRef.current.rotation.y += dt * 0.024;
    if (astrolabeRef.current) astrolabeRef.current.rotation.z += dt * 0.035;
  });

  return (
    <CulledFloor floorIdx={15}>
      <group ref={galaxyGroupRef} position={[0, 5.0, 0]} rotation={[0.22, 0, -0.14]}>
        <points>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" count={positions.length / 3} array={positions} itemSize={3} />
            <bufferAttribute attach="attributes-color" count={colors.length / 3} array={colors} itemSize={3} />
            <bufferAttribute attach="attributes-aSize" count={sizes.length} array={sizes} itemSize={1} />
          </bufferGeometry>
          <primitive object={galaxyMat} attach="material" />
        </points>
        <mesh position={[0, -0.06, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[58, 58]} />
          <primitive object={nebulaMat} attach="material" />
        </mesh>
        <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[56, 56]} />
          <primitive object={dustLaneMat} attach="material" />
        </mesh>
      </group>
      <group ref={astrolabeRef} position={[Math.cos(1.8) * 21.5, 7.2, Math.sin(1.8) * 21.5]}>
        <mesh>
          <torusGeometry args={[3.4, 0.09, 16, 80]} />
          <meshStandardMaterial color="#F5EBDA" emissive="#E8C994" emissiveIntensity={1.1} roughness={0.32} metalness={0.45} />
        </mesh>
        <mesh rotation={[0, Math.PI * 0.25, 0]}>
          <torusGeometry args={[4.2, 0.036, 12, 80]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughnessMap={pbr.brassRoughness} roughness={0.3} metalness={0.88} />
        </mesh>
      </group>
    </CulledFloor>
  );
};

// ============================================================================
// ACT V (17F–20F) · 哲学抽象与无限巴别
// ============================================================================

/** 17F · 卡夫卡几何迷宫 (Kafkaesque Geometric Labyrinth) */
const Floor17KafkaLabyrinth: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const monoliths = useMemo(
    () =>
      Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2;
        const r = 16.5 + (i % 3) * 3.8;
        return {
          pos: [Math.cos(a) * r, (i % 3 - 1) * 3.2, Math.sin(a) * r] as [number, number, number],
          rot: [(i % 2 === 0 ? 1 : -1) * 0.25, -a, (i % 3 === 0 ? 1 : -1) * 0.42] as [number, number, number],
          scale: [1.6 + (i % 2) * 0.8, 7.5 + (i % 3) * 2.5, 1.2] as [number, number, number],
        };
      }),
    []
  );

  return (
    <CulledFloor floorIdx={16}>
      {monoliths.map((m, i) => (
        <mesh key={i} position={m.pos} rotation={m.rot} scale={m.scale}>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            map={i % 2 === 0 ? pbr.travertineAlbedo : pbr.basaltAlbedo}
            color={i % 2 === 0 ? '#D4CEC2' : '#4E535C'}
            roughness={0.88}
          />
        </mesh>
      ))}
    </CulledFloor>
  );
};

/** 18F · 存在主义星渊 (Existential Star Void) */
const Floor18ExistentialVoid: React.FC = () => {
  const ringsRef = useRef<THREE.Group>(null);
  useFrame((_, delta) => {
    if (Math.abs(17 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    if (ringsRef.current) {
      ringsRef.current.rotation.y += Math.min(delta, 0.05) * 0.04;
      ringsRef.current.rotation.x += Math.min(delta, 0.05) * 0.02;
    }
  });
  return (
    <CulledFloor floorIdx={17}>
      <group ref={ringsRef} position={[0, 4.5, 0]}>
        <mesh rotation={[0.45, 0.2, 0.15]}>
          <torusGeometry args={[15.5, 0.085, 12, 96]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.9} />
        </mesh>
        <mesh rotation={[-0.6, 0.85, 0.3]}>
          <torusGeometry args={[18.8, 0.05, 12, 96]} />
          <meshStandardMaterial color="#DCD4C4" roughness={0.42} metalness={0.78} />
        </mesh>
        <mesh rotation={[0.12, -0.45, 1.1]}>
          <torusGeometry args={[22.0, 0.036, 10, 96]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.34} metalness={0.85} />
        </mesh>
      </group>
    </CulledFloor>
  );
};

/** 19F · 引力奇点 (Gravitational Lens Singularity) */
const Floor19Singularity: React.FC = () => {
  const pylonsRef = useRef<THREE.InstancedMesh>(null);
  const lensMat = useMemo(() => createSingularityLensMaterial(), []);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);

  useEffect(() => {
    if (!pylonsRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 13.2, 0, Math.sin(a) * 13.2);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1, i % 4 === 0 ? 1.55 : 0.9, 1);
      dummy.updateMatrix();
      pylonsRef.current.setMatrixAt(i, dummy.matrix);
    }
    pylonsRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((state) => {
    if (Math.abs(18 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    lensMat.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <CulledFloor floorIdx={18}>
      {/* Positioned & tilted cleanly inside the open right-center void of 19f_hero */}
      <group position={[0, 2.1, 0]}>
        <mesh>
          <sphereGeometry args={[1.45, 36, 36]} />
          <meshStandardMaterial color="#020306" roughness={0.98} />
        </mesh>
        <mesh rotation={[-Math.PI * 0.34, 0.25, -0.18]}>
          <planeGeometry args={[10.2, 10.2]} />
          <primitive object={lensMat} attach="material" />
        </mesh>
        <mesh rotation={[Math.PI * 0.44, 0.16, 0]}>
          <torusGeometry args={[12.8, 0.085, 14, 112]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} normalMap={pbr.brassNormal} roughnessMap={pbr.brassRoughness} roughness={0.32} metalness={0.88} />
        </mesh>
        <mesh rotation={[Math.PI * 0.5 - 0.14, 0.22, 0]}>
          <torusGeometry args={[15.2, 0.055, 12, 112]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#E5DED0" roughness={0.88} />
        </mesh>
        <instancedMesh ref={pylonsRef} args={[undefined, undefined, 16]}>
          <boxGeometry args={[0.38, 0.92, 0.34]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#DFD7C8" roughness={0.9} />
        </instancedMesh>
      </group>
    </CulledFloor>
  );
};

/** 20F · 博尔赫斯无限巴别穹顶 (Borges Infinite Babel Sanctuary Dome) */
const Floor20BabelSanctuary: React.FC = () => {
  const domeModel = useEnhancedGLTF(FORMA_MODEL_PATHS.sanctuaryDome);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const wedgeNormalScale = useMemo(() => new THREE.Vector2(0.42, 0.42), []);
  const coneMatOuter = useMemo(() => createVolumetricBeamMaterial('#FFF9EC', 0.085, 2.5), []);
  const coneMatInner = useMemo(() => createVolumetricBeamMaterial('#FFFFFF', 0.115, 2.2), []);
  const spotTarget = useMemo(() => new THREE.Object3D(), []);
  const slopeAngle = useMemo(() => Math.atan2(0.15, 0.33), []);

  const instArchRef = useRef<THREE.InstancedMesh>(null);
  const instMullionRef = useRef<THREE.InstancedMesh>(null);
  const instExtColsRef = useRef<THREE.InstancedMesh>(null);
  const instCoffersRef = useRef<THREE.InstancedMesh>(null);
  const instCodexCoverRef = useRef<THREE.InstancedMesh>(null);
  const instCodexPagesRef = useRef<THREE.InstancedMesh>(null);

  const windowSkyShaderArgs = useMemo(
    () => ({
      uniforms: {
        uBottom: { value: new THREE.Color('#FFF0D4') },
        uMid: { value: new THREE.Color('#FFF8EC') },
        uTop: { value: new THREE.Color('#DAE8F6') },
      },
      vertexShader: /* glsl */ `
        varying float vY;
        void main() {
          vY = uv.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uBottom;
        uniform vec3 uMid;
        uniform vec3 uTop;
        varying float vY;
        void main() {
          vec3 col = mix(mix(uBottom, uMid, smoothstep(0.02, 0.45, vY)), uTop, smoothstep(0.45, 0.96, vY));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      fog: false,
    }),
    []
  );

  const {
    archSurroundGeo,
    windowMullionGeo,
    extEntablatureGeo,
    extVerandaGeo,
    cofferFrameGeo,
    coverWingGeo,
    openPagesGeo,
    instCodexCoverGeo,
    instCodexPagesGeo,
  } = useMemo(() => {
    const cleanNonIdx = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

    const archOuter = new THREE.Shape();
    archOuter.moveTo(-0.78, 0);
    archOuter.lineTo(0.78, 0);
    archOuter.lineTo(0.78, 1.56);
    archOuter.absarc(0, 1.56, 0.78, 0, Math.PI, false);
    archOuter.closePath();
    const archHole = new THREE.Path();
    archHole.moveTo(-0.64, 0.02);
    archHole.lineTo(-0.64, 1.56);
    archHole.absarc(0, 1.56, 0.64, Math.PI, 0, true);
    archHole.lineTo(0.64, 0.02);
    archHole.closePath();
    archOuter.holes.push(archHole);
    const aSurroundGeo = new THREE.ExtrudeGeometry(archOuter, {
      depth: 0.22,
      curveSegments: 28,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    aSurroundGeo.translate(0, 0, -0.11);

    const mParts: THREE.BufferGeometry[] = [
      cleanNonIdx(new THREE.BoxGeometry(0.024, 2.18, 0.026).translate(0, 1.11, 0)),
      cleanNonIdx(new THREE.BoxGeometry(1.28, 0.026, 0.028).translate(0, 1.56, 0)),
      cleanNonIdx(new THREE.BoxGeometry(1.28, 0.022, 0.024).translate(0, 0.8, 0)),
    ];
    for (const mx of [-0.32, 0.32]) {
      mParts.push(cleanNonIdx(new THREE.BoxGeometry(0.022, 1.98, 0.024).translate(mx, 1.0, 0)));
    }
    const wMullionGeo = mergeGeometries(mParts)!;

    // Two-tier stepped recessed Pantheon coffer frame cassettes (64/64)
    const paintGeo = (g: THREE.BufferGeometry, hex: string) => {
      const ni = cleanNonIdx(g);
      const col = new THREE.Color(hex);
      const arr = new Float32Array(ni.attributes.position.count * 3);
      for (let i = 0; i < ni.attributes.position.count; i++) {
        arr[i * 3] = col.r;
        arr[i * 3 + 1] = col.g;
        arr[i * 3 + 2] = col.b;
      }
      ni.setAttribute('color', new THREE.BufferAttribute(arr, 3));
      return ni;
    };
    const cofOuter = new THREE.Shape();
    cofOuter.moveTo(-0.88, -0.58);
    cofOuter.lineTo(0.88, -0.58);
    cofOuter.lineTo(0.88, 0.58);
    cofOuter.lineTo(-0.88, 0.58);
    cofOuter.closePath();
    const cofHole = new THREE.Path();
    cofHole.moveTo(-0.66, -0.38);
    cofHole.lineTo(-0.66, 0.38);
    cofHole.lineTo(0.66, 0.38);
    cofHole.lineTo(0.66, -0.38);
    cofHole.closePath();
    cofOuter.holes.push(cofHole);
    const outerRim = new THREE.ExtrudeGeometry(cofOuter, {
      depth: 0.056,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.016,
      bevelSegments: 2,
    });
    outerRim.translate(0, 0, -0.028);

    const cofInner = new THREE.Shape();
    cofInner.moveTo(-0.67, -0.39);
    cofInner.lineTo(0.67, -0.39);
    cofInner.lineTo(0.67, 0.39);
    cofInner.lineTo(-0.67, 0.39);
    cofInner.closePath();
    const cofInnerHole = new THREE.Path();
    cofInnerHole.moveTo(-0.5, -0.25);
    cofInnerHole.lineTo(-0.5, 0.25);
    cofInnerHole.lineTo(0.5, 0.25);
    cofInnerHole.lineTo(0.5, -0.25);
    cofInnerHole.closePath();
    cofInner.holes.push(cofInnerHole);
    const innerStep = new THREE.ExtrudeGeometry(cofInner, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.01,
      bevelSegments: 1,
    });
    innerStep.translate(0, 0, -0.024);

    const recessBack = new THREE.BoxGeometry(1.06, 0.54, 0.01);
    recessBack.translate(0, 0, -0.02);
    const cFrameGeo = mergeGeometries([
      paintGeo(outerRim, '#F4F0E8'),
      paintGeo(innerStep, '#D3CBBC'),
      paintGeo(recessBack, '#BBB2A1'),
    ])!;

    // Central open-codex geometry
    const wing = new THREE.BoxGeometry(0.284, 0.014, 0.208);
    const pages = new THREE.BoxGeometry(0.252, 0.028, 0.36);

    // Closed codex geometry
    const cover = new THREE.BoxGeometry(0.27, 0.048, 0.34);
    const pBlock = new THREE.BoxGeometry(0.24, 0.03, 0.31);

    return {
      archSurroundGeo: aSurroundGeo,
      windowMullionGeo: wMullionGeo,
      extEntablatureGeo: buildCleanRingSlabGeometry(10.85, 11.75, 0.42, 0.04, 0, Math.PI * 2, 64, 0.14),
      extVerandaGeo: buildCleanRingSlabGeometry(10.45, 12.15, 0.38, 0.03, 0, Math.PI * 2, 64, 0.12),
      cofferFrameGeo: cFrameGeo,
      coverWingGeo: wing,
      openPagesGeo: pages,
      instCodexCoverGeo: cover,
      instCodexPagesGeo: pBlock,
    };
  }, []);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    if (instArchRef.current && instMullionRef.current && instExtColsRef.current) {
      for (let i = 0; i < 16; i++) {
        const ang = ((i + 0.5) / 16) * Math.PI * 2;
        const ax = Math.cos(ang) * 9.86;
        const az = Math.sin(ang) * 9.86;
        dummy.position.set(ax, 1.63, az);
        dummy.rotation.set(0, Math.atan2(-ax, -az), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instArchRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(Math.cos(ang) * 10.05, 1.63, Math.sin(ang) * 10.05);
        dummy.updateMatrix();
        instMullionRef.current.setMatrixAt(i, dummy.matrix);

        const cAng = (i / 16) * Math.PI * 2;
        dummy.position.set(Math.cos(cAng) * 11.25, 2.75, Math.sin(cAng) * 11.25);
        dummy.rotation.set(0, -cAng, 0);
        dummy.updateMatrix();
        instExtColsRef.current.setMatrixAt(i, dummy.matrix);
      }
      instArchRef.current.instanceMatrix.needsUpdate = true;
      instMullionRef.current.instanceMatrix.needsUpdate = true;
      instExtColsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (instCoffersRef.current) {
      const tiers = [
        { r: 9.64, y: 6.13, tilt: 0.24, sx: 1.78, sy: 0.52 },
        { r: 9.02, y: 7.05, tilt: 0.44, sx: 1.62, sy: 0.58 },
        { r: 7.95, y: 7.96, tilt: 0.64, sx: 1.4, sy: 0.62 },
        { r: 5.36, y: 8.78, tilt: 0.78, sx: 0.9, sy: 0.5 },
      ];
      let cIdx = 0;
      for (const tier of tiers) {
        for (let i = 0; i < 16; i++) {
          const ang = ((i + 0.5) / 16) * Math.PI * 2;
          dummy.position.set(Math.cos(ang) * tier.r, tier.y, Math.sin(ang) * tier.r);
          const dir = new THREE.Vector3(
            -Math.cos(ang) * Math.cos(tier.tilt),
            -Math.sin(tier.tilt),
            -Math.sin(ang) * Math.cos(tier.tilt)
          ).normalize();
          const tangent = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).normalize();
          const localUp = new THREE.Vector3().crossVectors(dir, tangent).normalize();
          dummy.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(tangent, localUp, dir));
          if (localUp.y < 0) dummy.rotateZ(Math.PI);
          dummy.scale.set(tier.sx, tier.sy, 1);
          dummy.updateMatrix();
          instCoffersRef.current.setMatrixAt(cIdx++, dummy.matrix);
        }
      }
      instCoffersRef.current.instanceMatrix.needsUpdate = true;
    }

    // Align 27 closed archival codices directly onto heaven_sanctuary_dome.glb's 27 exact pedestals
    if (instCodexCoverRef.current && instCodexPagesRef.current) {
      const palette = [
        new THREE.Color('#B8AF9E'),
        new THREE.Color('#9A8E7A'),
        new THREE.Color('#7D887E'),
        new THREE.Color('#8B7A6E'),
        new THREE.Color('#C7BBA5'),
      ];
      for (let i = 0; i < 27; i++) {
        const ang = (i / 27) * Math.PI * 2;
        const px = Math.cos(ang) * 5.8;
        const pz = -Math.sin(ang) * 5.8;
        dummy.position.set(px, 1.15, pz);
        dummy.rotation.set(0, ang, slopeAngle * 0.42);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        instCodexCoverRef.current.setMatrixAt(i, dummy.matrix);
        instCodexCoverRef.current.setColorAt(i, palette[i % palette.length]);
        instCodexPagesRef.current.setMatrixAt(i, dummy.matrix);
      }
      instCodexCoverRef.current.instanceMatrix.needsUpdate = true;
      instCodexPagesRef.current.instanceMatrix.needsUpdate = true;
      if (instCodexCoverRef.current.instanceColor) instCodexCoverRef.current.instanceColor.needsUpdate = true;
    }
  }, [slopeAngle]);

  return (
    <CulledFloor floorIdx={19} minFloorFloat={18.65}>
      <primitive object={spotTarget} position={[0, 0.42, 0]} />
      <spotLight
        position={[0.65, 10.6, 0.5]}
        target={spotTarget}
        intensity={44}
        angle={0.48}
        penumbra={0.68}
        distance={30}
        decay={1.2}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.00018}
        shadow-normalBias={0.028}
        color="#FFEED6"
      />
      <pointLight position={[0, 2.0, 0]} intensity={4.2} distance={26} decay={1.4} color="#FFF5E4" />
      <primitive object={domeModel} />

      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[12.5, 12.5, 6.2, 48, 1, true]} />
        <shaderMaterial args={[windowSkyShaderArgs]} />
      </mesh>

      {/* Central open-codex walnut-oak lectern */}
      <group position={[0, 1.5, 0.01]} rotation={[0, Math.PI / 2, 0]}>
        <group rotation={[0, 0, 0.27]} scale={1.55}>
          <mesh geometry={coverWingGeo} position={[0, 0.01, -0.108]} rotation={[0.085, 0, 0]}>
            <meshStandardMaterial color="#C9B690" roughness={0.62} />
          </mesh>
          <mesh geometry={coverWingGeo} position={[0, 0.01, 0.108]} rotation={[-0.085, 0, 0]}>
            <meshStandardMaterial color="#C9B690" roughness={0.62} />
          </mesh>
          <mesh geometry={openPagesGeo} position={[0, 0.028, 0]}>
            <meshStandardMaterial map={pbr.printedPageAlbedo} color="#E6DAC2" roughness={0.92} />
          </mesh>
        </group>
      </group>

      {/* Luminous triple white-gold oculus halo */}
      <mesh position={[0, 9.18, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.45, 3.35, 64]} />
        <meshBasicMaterial color="#FFF6E5" transparent opacity={0.22} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>

      <instancedMesh ref={instArchRef} args={[archSurroundGeo, undefined, 16]} receiveShadow>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={wedgeNormalScale} color="#EFEAE0" roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={instMullionRef} args={[windowMullionGeo, undefined, 16]}>
        <meshStandardMaterial color="#7C7060" roughness={0.52} metalness={0.58} />
      </instancedMesh>
      <instancedMesh ref={instExtColsRef} args={[undefined, undefined, 16]}>
        <cylinderGeometry args={[0.34, 0.42, 4.7, 20]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#EAE3D5" roughness={0.88} />
      </instancedMesh>
      <mesh geometry={extEntablatureGeo} position={[0, 5.35, 0]}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#EFEAE0" roughness={0.88} />
      </mesh>
      <mesh geometry={extVerandaGeo} position={[0, 0.42, 0]}>
        <meshStandardMaterial map={pbr.travertineAlbedo} color="#E5DDD0" roughness={0.9} />
      </mesh>
      {/* 64/64 two-tier stepped recessed coffers */}
      <instancedMesh ref={instCoffersRef} args={[cofferFrameGeo, undefined, 64]} receiveShadow>
        <meshStandardMaterial normalMap={pbr.plasterNormal} normalScale={new THREE.Vector2(0.18, 0.18)} color="#FFFFFF" vertexColors roughness={0.9} />
      </instancedMesh>
      {/* Diagonal volumetric daylight shafts */}
      <group position={[0.45, 5.4, 0.35]} rotation={[0.12, 0, -0.14]}>
        <mesh>
          <cylinderGeometry args={[2.1, 3.3, 8.4, 36, 1, true]} />
          <primitive object={coneMatOuter} attach="material" />
        </mesh>
        <mesh>
          <cylinderGeometry args={[1.1, 1.95, 8.4, 28, 1, true]} />
          <primitive object={coneMatInner} attach="material" />
        </mesh>
      </group>
      {/* 27 closed archival codices seated flush on dome's 27 sculpted travertine pedestals */}
      <instancedMesh ref={instCodexCoverRef} args={[instCodexCoverGeo, undefined, 27]}>
        <meshStandardMaterial roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={instCodexPagesRef} args={[instCodexPagesGeo, undefined, 27]}>
        <meshStandardMaterial color="#F3EDE0" roughness={0.88} />
      </instancedMesh>
    </CulledFloor>
  );
};

/**
 * Root exterior literary worlds composition for all 20 floors (`1F..20F`).
 * Strictly distance-culled (`visible = Math.abs(floorIdx - currentFloorIndex) <= 1`).
 */
export const LiteraryBiomesGroup: React.FC = () => {
  return (
    <group name="literary-biomes-20f">
      <Floor01HomericSeabed />
      <Floor02GreekTerrace />
      <Floor03InkWashMountains />
      <Floor04MedievalCloister />

      <Floor05EdoUkiyoe />
      <Floor06ShakespeareGlobe />
      <Floor07ImpressionistGarden />
      <Floor08RomanticStormCoast />

      <Floor09VictorianFogCity />
      <Floor10RussianWinter />
      <Floor11MagicalCloudCity />
      <Floor12ArtDecoSkyline />

      <Floor13ArabianAstrolabe />
      <Floor14VerneLunar />
      <Floor15SolarOrrery />
      <Floor16MilkyWay />

      <Floor17KafkaLabyrinth />
      <Floor18ExistentialVoid />
      <Floor19Singularity />
      <Floor20BabelSanctuary />
    </group>
  );
};
