import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { SPIRAL_CONFIG, pilgrimTelemetry } from '../../world/contracts';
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
  buildBoulderSkirtGeometry,
  buildChamferedObeliskShaftGeometry,
  buildCleanRingSlabGeometry,
  buildFlutedColumnShaftGeo,
  buildSculptedBookcaseFootingGeo,
  buildTaperedKelpClusterGeo,
  createStainedGlassTexture,
  getSeabedHeight,
} from './shared';

/** 1F · 荷马 · 爱琴深海 (Homeric Abyssal Seabed + sunken Greek trireme prow) */
export const Floor01HomerSea: React.FC = () => {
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
        rotation: [(i % 2 === 0 ? 1 : -1) * 0.075, -a + 0.4 + i * 0.2, (i % 3 === 0 ? -1 : 1) * 0.06],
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
        const r = 10.6 + (i % 6) * 1.85;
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

  // Half-submerged Greek trireme prow position
  const shipA = 2.22;
  const shipX = Math.cos(shipA) * 14.5;
  const shipZ = Math.sin(shipA) * 14.5;
  const shipY = getSeabedHeight(shipX, shipZ);

  return (
    <CulledFloor floorIdx={0}>
      <mesh geometry={seabedGeo} receiveShadow>
        <meshStandardMaterial normalMap={pbr.plasterNormal} normalScale={calmSandNormalScale} color="#328191" roughness={0.92} />
      </mesh>
      <mesh geometry={footingGeo} receiveShadow>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={STONE_NORMAL_SCALE} roughnessMap={pbr.travertineRoughness} color="#B8C4BE" roughness={0.94} />
      </mesh>
      {/* Half-submerged Homeric Greek Trireme prow & weathered timber ribs */}
      <group position={[shipX, shipY + 0.1, shipZ]} rotation={[0.14, -shipA + 0.9, -0.22]}>
        <mesh position={[0, 0.55, 0]} scale={[1.0, 0.65, 2.7]}>
          <cylinderGeometry args={[0.32, 1.35, 2.6, 12, 1, true]} />
          <meshStandardMaterial map={pbr.oakAlbedo} color="#4A3A2D" roughness={0.92} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 1.4, -2.5]} rotation={[-0.45, 0, 0]}>
          <coneGeometry args={[0.34, 2.2, 8]} />
          <meshStandardMaterial color="#8A6D42" roughness={0.55} metalness={0.55} />
        </mesh>
        {[-1.5, -0.6, 0.3, 1.2].map((rz, idx) => (
          <mesh key={idx} position={[0, 0.6, rz]} rotation={[0, 0, Math.PI * 0.5]}>
            <torusGeometry args={[1.15 - idx * 0.08, 0.07, 6, 16, Math.PI]} />
            <meshStandardMaterial color="#3E3024" roughness={0.94} />
          </mesh>
        ))}
        <mesh position={[0, 2.3, 0.4]} rotation={[0.1, 0, 0.08]}>
          <cylinderGeometry args={[0.09, 0.14, 4.6, 10]} />
          <meshStandardMaterial color="#4D3D2F" roughness={0.94} />
        </mesh>
      </group>
      {[120, 152, 232, 264].map((deg, idx) => {
        const a = (deg * Math.PI) / 180;
        const r = 13.8;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        const gy = getSeabedHeight(x, z);
        const h = idx % 2 === 0 ? 4.8 : 3.2;
        return (
          <mesh key={`sunken-col-${idx}`} geometry={flutedColGeo} position={[x, gy - 0.15, z]} scale={[1, h, 1]} rotation={[0.04 * (idx - 1), a, 0.03]} receiveShadow>
            <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={STONE_NORMAL_SCALE} color="#7DA2A6" roughness={0.92} />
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
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={STONE_NORMAL_SCALE} color="#2B5D6B" roughness={0.92} />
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

/** 2F · 索福克勒斯 · 剧场 (Greek Amphitheater tiered seating + gilded mask columns) */
export const Floor02SophoclesTheater: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const { stepRings, mainSlabGeo, obeliskShaftGeo, pavilionTransforms, obelisks, flutedColGeo } = useMemo(() => {
    const tiers = [0, 1, 2, 3, 4].map((tier) => ({
      y: tier * 0.85,
      geo: buildCleanRingSlabGeometry(13.2 + tier * 1.45, 14.8 + tier * 1.45, 0.92, 0.04, 0, Math.PI * 2, 56, 0.14),
    }));
    const mGeo = buildCleanRingSlabGeometry(8.2, 13.6, 0.52, 0.035, 0, Math.PI * 2, 56, 0.12);
    const shaft = buildChamferedObeliskShaftGeometry(0.32, 0.18, 4.1, 0.28);

    const pavDegs = [22, 82, 142, 202, 262, 322];
    const pTransforms: PavilionTransform[] = pavDegs.map((deg) => {
      const a = (deg * Math.PI) / 180;
      return {
        position: [Math.cos(a) * 19.8, 3.4, Math.sin(a) * 19.8],
        rotation: [0, -a + Math.PI * 0.5, 0],
        scale: 1.24,
      };
    });

    const obs = [52, 112, 172, 232, 292, 352].map((deg) => {
      const a = (deg * Math.PI) / 180;
      return { pos: [Math.cos(a) * 12.2, 0, Math.sin(a) * 12.2] as [number, number, number], rotY: -a };
    });

    return { stepRings: tiers, mainSlabGeo: mGeo, obeliskShaftGeo: shaft, pavilionTransforms: pTransforms, obelisks: obs, flutedColGeo: buildFlutedColumnShaftGeo(0.42, 0.34, 16, 12) };
  }, []);

  return (
    <CulledFloor floorIdx={1}>
      <mesh geometry={mainSlabGeo} receiveShadow>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={SOFT_CURB_NORMAL_SCALE} roughnessMap={pbr.travertineRoughness} color="#EAE3D5" roughness={1.0} />
      </mesh>
      {/* 5 stepped Greek amphitheater stone seating tiers encircling the stage */}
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
      <InstancedFormaPavilions transforms={pavilionTransforms} hideStele />
      {/* Gilded bronze mask medallions mounted on amphitheater perimeter columns */}
      {[12, 72, 132, 192, 252, 312].map((deg, idx) => {
        const a = (deg * Math.PI) / 180;
        return (
          <group key={`mask-col-${idx}`} position={[Math.cos(a) * 16.0, 1.65, Math.sin(a) * 16.0]} rotation={[0, -a + Math.PI * 0.5, 0]}>
            <mesh geometry={flutedColGeo} scale={[0.92, 4.4, 0.92]}>
              <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#EDE6D8" roughness={0.9} />
            </mesh>
            <mesh position={[0, 3.2, 0.42]}>
              <torusGeometry args={[0.38, 0.05, 8, 24]} />
              <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.88} />
            </mesh>
            <mesh position={[0, 3.2, 0.36]}>
              <circleGeometry args={[0.36, 20]} />
              <meshStandardMaterial color="#D4B56C" roughness={0.34} metalness={0.82} />
            </mesh>
            {/* Mediterranean olive urn planter beside column */}
            <mesh position={[1.15, 0.45, 0]}>
              <cylinderGeometry args={[0.42, 0.24, 0.9, 12]} />
              <meshStandardMaterial color="#B87654" roughness={0.88} />
            </mesh>
            <mesh position={[1.15, 1.15, 0]}>
              <dodecahedronGeometry args={[0.46, 0]} />
              <meshStandardMaterial color="#4D6E48" roughness={0.92} />
            </mesh>
          </group>
        );
      })}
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

/** 3F · 李白 · 蜀道云山 (Tall ink-wash peaks + cliffside waterfall pavilion + scrolls) */
export const Floor03LiBaiMountains: React.FC = () => {
  const mountainMats = useMemo(
    () => [
      createInkWashMountainMaterial('#243442', '#EFE9DD', 0.94, 0.3),
      createInkWashMountainMaterial('#384C5C', '#F2ECE2', 0.86, 1.8),
      createInkWashMountainMaterial('#526776', '#F4EFE6', 0.74, 3.1),
      createInkWashMountainMaterial('#748694', '#F6F2EA', 0.58, 4.5),
    ],
    []
  );
  const scrollTextures = useMemo(
    () => [createCalligraphyScrollTexture(0), createCalligraphyScrollTexture(1)],
    []
  );
  const waterfallMat = useMemo(() => createVolumetricBeamMaterial('#F7FCFF', 0.42, 1.15), []);
  const pinesRef = useRef<THREE.InstancedMesh>(null);
  const pineCount = 22;

  useEffect(() => {
    if (!pinesRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < pineCount; i++) {
      const a = (i / pineCount) * Math.PI * 2 + 0.12;
      const r = 14.5 + (i % 3) * 2.4;
      dummy.position.set(Math.cos(a) * r, -0.5 + (i % 3) * 0.8, Math.sin(a) * r);
      dummy.rotation.set(0, -a + (i % 4) * 0.45, (i % 2 === 0 ? 1 : -1) * 0.06);
      const s = 0.86 + (i % 4) * 0.22;
      dummy.scale.set(s, s * 0.96, s);
      dummy.updateMatrix();
      pinesRef.current.setMatrixAt(i, dummy.matrix);
    }
    pinesRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  const pineGeo = useMemo(() => {
    const parts: THREE.BufferGeometry[] = [];
    const trunkCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.4, 0),
      new THREE.Vector3(-0.26, 0.85, 0.12),
      new THREE.Vector3(0.22, 1.85, -0.08),
      new THREE.Vector3(-0.18, 2.75, 0.06),
    ]);
    parts.push(new THREE.TubeGeometry(trunkCurve, 12, 0.11, 7, false).toNonIndexed());
    const limbA = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 1.45, 0),
      new THREE.Vector3(0.68, 1.72, 0.18),
      new THREE.Vector3(1.18, 1.85, 0.12),
    ]);
    parts.push(new THREE.TubeGeometry(limbA, 8, 0.055, 6, false).toNonIndexed());
    const pads = [
      { pos: [1.15, 1.98, 0.12], sx: 1.32, sy: 0.28, sz: 0.86 },
      { pos: [-0.18, 2.95, 0.06], sx: 1.42, sy: 0.32, sz: 0.9 },
      { pos: [0.36, 2.86, -0.06], sx: 0.92, sy: 0.24, sz: 0.62 },
    ];
    for (const p of pads) {
      const tuft = new THREE.IcosahedronGeometry(0.84, 1);
      tuft.scale(p.sx, p.sy, p.sz);
      tuft.translate(p.pos[0], p.pos[1], p.pos[2]);
      parts.push(tuft.toNonIndexed());
    }
    return mergeGeometries(parts)!;
  }, []);

  const bannerAngles = [1.55, 2.65, 3.72, 4.45, 5.45];

  return (
    <CulledFloor floorIdx={2}>
      {/* Raised taller Shanshui mountain peaks cresting dramatically across the open sky above the 1.42m credenza */}
      {[16.5, 22.0, 30.0, 41.0].map((r, i) => (
        <mesh key={`ink-ridge-${i}`} position={[0, 1.2 + i * 1.45, 0]}>
          <cylinderGeometry args={[r, r, 17 + i * 3.4, 84, 1, true]} />
          <primitive object={mountainMats[i]} attach="material" />
        </mesh>
      ))}
      {[-0.65, -1.85, -3.2].map((my, i) => (
        <mesh key={`ink-mist-${i}`} position={[0, my, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[8.5, 68, 64]} />
          <meshBasicMaterial color={i === 0 ? '#F2ECE0' : '#E7DFD0'} transparent opacity={0.44 + i * 0.14} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* Hero tiered wooden cliffside pavilion (观瀑亭) + cascading ink waterfall */}
      {[2.18, 3.52].map((ang, pIdx) => (
        <group key={`pavilion-${pIdx}`} position={[Math.cos(ang) * 16.2, 1.2 + pIdx * 0.4, Math.sin(ang) * 16.2]} rotation={[0, -ang + Math.PI * 0.5, 0]}>
          {/* Dark ink crag pillar */}
          <mesh position={[0, -3.6, 0]}>
            <cylinderGeometry args={[2.1, 3.4, 7.6, 10]} />
            <meshStandardMaterial color="#34424D" roughness={0.94} />
          </mesh>
          {/* Red-wood lacquered pavilion deck + columns */}
          <mesh position={[0, 0.35, 0]}>
            <cylinderGeometry args={[2.3, 2.3, 0.25, 8]} />
            <meshStandardMaterial color="#6D4132" roughness={0.86} />
          </mesh>
          {[0, 1, 2, 3, 4, 5].map((c) => {
            const ca = (c / 6) * Math.PI * 2;
            return (
              <mesh key={c} position={[Math.cos(ca) * 1.65, 1.7, Math.sin(ca) * 1.65]}>
                <cylinderGeometry args={[0.1, 0.12, 2.5, 8]} />
                <meshStandardMaterial color="#7C342B" roughness={0.78} />
              </mesh>
            );
          })}
          {/* Sweeping double-eave upturned dark-slate roofs */}
          <mesh position={[0, 3.05, 0]}>
            <coneGeometry args={[3.2, 1.4, 6]} />
            <meshStandardMaterial color="#252E38" roughness={0.9} />
          </mesh>
          <mesh position={[0, 4.15, 0]}>
            <coneGeometry args={[2.1, 1.2, 6]} />
            <meshStandardMaterial color="#2A3440" roughness={0.9} />
          </mesh>
          <mesh position={[0, 4.88, 0]}>
            <sphereGeometry args={[0.2, 10, 8]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.34} metalness={0.82} />
          </mesh>
          {/* Luminous white waterfall ribbon cascading beside cliff pavilion */}
          <mesh position={[2.8, -1.8, -0.4]} rotation={[0.04, 0, -0.05]}>
            <planeGeometry args={[1.35, 10.5]} />
            <primitive object={waterfallMat} attach="material" />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={pinesRef} args={[pineGeo, undefined, pineCount]}>
        <meshStandardMaterial color="#25323E" roughness={0.94} />
      </instancedMesh>
      {bannerAngles.map((a, idx) => (
        <group key={`scroll-banner-${idx}`} position={[Math.cos(a) * 13.4, 2.1 + (idx % 2) * 0.85, Math.sin(a) * 13.4]} rotation={[0, -a + Math.PI * 0.5, 0]}>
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

/** 4F · 但丁 · 九重神曲 (Gothic cathedral stained-glass lancets + 9 golden Paradiso rings + chandeliers) */
export const Floor04DanteParadiso: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const stainedTex = useMemo(() => createStainedGlassTexture(), []);
  const amberShaftMat = useMemo(() => createVolumetricBeamMaterial('#FFBF68', 0.14, 2.1), []);
  const spheresRef = useRef<THREE.Group>(null);
  const archRef = useRef<THREE.InstancedMesh>(null);
  const archCount = 12;

  const gothicArchGeo = useMemo(() => {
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

  const glassPaneGeo = useMemo(() => {
    const shape = new THREE.Shape();
    shape.moveTo(-1.48, -2.5);
    shape.lineTo(1.48, -2.5);
    shape.lineTo(1.48, 5.8);
    shape.quadraticCurveTo(1.24, 8.6, 0, 9.95);
    shape.quadraticCurveTo(-1.24, 8.6, -1.48, 5.8);
    shape.closePath();
    const g = new THREE.ShapeGeometry(shape, 16);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + 1.48) / 2.96, (pos.getY(i) + 2.5) / 12.45);
    }
    uv.needsUpdate = true;
    return g;
  }, []);

  useEffect(() => {
    if (!archRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < archCount; i++) {
      const a = (i / archCount) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 15.8, 0.2, Math.sin(a) * 15.8);
      dummy.rotation.set(0, -a + Math.PI * 0.5, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      archRef.current.setMatrixAt(i, dummy.matrix);
    }
    archRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((_, delta) => {
    if (Math.abs(3 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    if (spheresRef.current) {
      const dt = Math.min(delta, 0.05);
      spheresRef.current.children.forEach((child, idx) => {
        child.rotation.z += dt * (idx % 2 === 0 ? 0.08 : -0.065) * (1 + idx * 0.08);
      });
    }
  });

  return (
    <CulledFloor floorIdx={3}>
      {/* Carved twilight stone cloister floor ring */}
      <mesh position={[0, -0.6, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[8.4, 22, 48]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#4A3F3D" roughness={0.94} />
      </mesh>
      <instancedMesh ref={archRef} args={[gothicArchGeo, undefined, archCount]} receiveShadow>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={STONE_NORMAL_SCALE} color="#5D514B" roughness={0.92} />
      </instancedMesh>
      {/* Glowing stained-glass lancet & rose windows inside all 12 gothic arch openings */}
      {Array.from({ length: archCount }, (_, i) => {
        const a = (i / archCount) * Math.PI * 2;
        return (
          <group key={`glass-${i}`} position={[Math.cos(a) * 16.0, 0.2, Math.sin(a) * 16.0]} rotation={[0, -a + Math.PI * 0.5, 0]}>
            <mesh geometry={glassPaneGeo}>
              <meshStandardMaterial
                map={stainedTex}
                emissiveMap={stainedTex}
                emissive="#FFE1B0"
                emissiveIntensity={1.15}
                roughness={0.22}
                side={THREE.DoubleSide}
              />
            </mesh>
          </group>
        );
      })}
      {/* 9 Concentric Ascending Golden Paradiso Celestial Spheres */}
      <group ref={spheresRef} position={[0, 4.6, 0]}>
        {Array.from({ length: 9 }, (_, i) => (
          <mesh key={`sphere-ring-${i}`} position={[0, i * 0.65, 0]} rotation={[Math.PI * 0.5 + (i - 4) * 0.04, 0, i * 0.28]}>
            <torusGeometry args={[7.4 + i * 0.62, 0.055 + (i % 3) * 0.015, 10, 72]} />
            <meshStandardMaterial
              color={BRUSHED_BRASS_HEX}
              emissive="#FFB954"
              emissiveIntensity={0.45 + i * 0.06}
              roughness={0.28}
              metalness={0.9}
            />
          </mesh>
        ))}
      </group>
      {/* Hanging wrought-iron candle chandeliers around cloister bay */}
      {Array.from({ length: 12 }, (_, i) => {
        const a = ((i + 0.5) / 12) * Math.PI * 2;
        return (
          <group key={`chand-${i}`} position={[Math.cos(a) * 12.2, 4.2, Math.sin(a) * 12.2]}>
            <mesh position={[0, 1.8, 0]}>
              <cylinderGeometry args={[0.025, 0.025, 3.6, 6]} />
              <meshStandardMaterial color="#241F1E" metalness={0.8} roughness={0.45} />
            </mesh>
            <mesh rotation={[Math.PI * 0.5, 0, 0]}>
              <torusGeometry args={[0.68, 0.045, 8, 18]} />
              <meshStandardMaterial color="#3A2D24" metalness={0.82} roughness={0.4} />
            </mesh>
            {[0, 1, 2, 3, 4, 5].map((c) => {
              const ca = (c / 6) * Math.PI * 2;
              return (
                <mesh key={c} position={[Math.cos(ca) * 0.68, 0.16, Math.sin(ca) * 0.68]}>
                  <sphereGeometry args={[0.09, 8, 8]} />
                  <meshStandardMaterial color="#FFE6A8" emissive="#FFA63B" emissiveIntensity={1.6} />
                </mesh>
              );
            })}
          </group>
        );
      })}
      {/* Warm volumetric amber stained-glass light shafts */}
      {[1.1, 2.2, 3.4, 4.7, 5.8].map((a, idx) => (
        <mesh key={idx} position={[Math.cos(a) * 13.0, 4.1, Math.sin(a) * 13.0]} rotation={[0.25, -a, -0.44]}>
          <cylinderGeometry args={[0.95, 2.8, 12.0, 20, 1, true]} />
          <primitive object={amberShaftMat} attach="material" />
        </mesh>
      ))}
    </CulledFloor>
  );
};
