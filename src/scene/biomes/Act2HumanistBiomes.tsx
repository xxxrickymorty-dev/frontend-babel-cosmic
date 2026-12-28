import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { pilgrimTelemetry } from '../../world/contracts';
import { getProceduralPBRSuite } from '../pbrTextures';
import {
  createHokusaiWaveMaterial,
  createPainterlyFoliageMaterial,
  createVolumetricBeamMaterial,
} from '../CosmicShaders';
import {
  BRUSHED_BRASS_HEX,
  CulledFloor,
  InstancedFormaPavilions,
  PavilionTransform,
  SOFT_CURB_NORMAL_SCALE,
  buildCleanRingSlabGeometry,
} from './shared';

/** 5F · 松尾芭蕉 · 浮世道 (Torii, Hokusai waves, Mt. Fuji, drum bridge, Toro lanterns & sakura) */
export const Floor05BashoUkiyoe: React.FC = () => {
  const waveMat = useMemo(() => createHokusaiWaveMaterial(), []);
  const sakuraRef = useRef<THREE.InstancedMesh>(null);
  const petalCount = 140;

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

  const toriiAngles = [2.45, 3.55, 4.18, 5.45];

  return (
    <CulledFloor floorIdx={4}>
      {[15.2, 22.0, 30.5].map((r, idx) => (
        <mesh key={`wave-${idx}`} position={[0, -1.6 + idx * 0.48, 0]}>
          <cylinderGeometry args={[r, r + 1.4, 3.8 + idx * 1.1, 72, 1, true]} />
          <primitive object={waveMat} attach="material" />
        </mesh>
      ))}
      <mesh position={[0, -2.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 78, 64]} />
        <meshStandardMaterial color="#183656" roughness={0.96} metalness={0.0} />
      </mesh>
      {/* Iconic snow-capped Mt. Fuji lifted slightly taller for wide open-sky horizon */}
      <group position={[Math.cos(3.72) * 38, -1.8, Math.sin(3.72) * 38]}>
        <mesh position={[0, 14.5, 0]}>
          <coneGeometry args={[24, 29.0, 40]} />
          <meshStandardMaterial color="#2D4663" roughness={0.96} metalness={0.0} />
        </mesh>
        <mesh position={[0, 24.4, 0]}>
          <coneGeometry args={[8.4, 9.4, 40]} />
          <meshStandardMaterial color="#F7F0E4" roughness={0.94} metalness={0.0} />
        </mesh>
      </group>
      {/* Arched vermilion wooden drum bridge (太鼓桥) */}
      <group position={[Math.cos(2.0) * 14.2, -0.4, Math.sin(2.0) * 14.2]} rotation={[0, -2.0 + Math.PI * 0.5, 0]}>
        <mesh rotation={[0, 0, 0]}>
          <torusGeometry args={[4.4, 0.42, 8, 28, Math.PI]} />
          <meshStandardMaterial color="#B83226" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.65, 0.4]}>
          <torusGeometry args={[4.4, 0.08, 6, 28, Math.PI]} />
          <meshStandardMaterial color="#C83E30" roughness={0.5} />
        </mesh>
        <mesh position={[0, 0.65, -0.4]}>
          <torusGeometry args={[4.4, 0.08, 6, 28, Math.PI]} />
          <meshStandardMaterial color="#C83E30" roughness={0.5} />
        </mesh>
      </group>
      {/* Carved stone Toro lanterns glowing softly */}
      {[1.65, 2.85, 3.85, 4.75].map((a, idx) => (
        <group key={`toro-${idx}`} position={[Math.cos(a) * 12.2, -1.2, Math.sin(a) * 12.2]}>
          <mesh position={[0, 1.4, 0]}>
            <cylinderGeometry args={[0.24, 0.34, 2.6, 6]} />
            <meshStandardMaterial color="#9A968D" roughness={0.94} />
          </mesh>
          <mesh position={[0, 2.95, 0]}>
            <boxGeometry args={[0.68, 0.62, 0.68]} />
            <meshStandardMaterial color="#FFE2B0" emissive="#FFB058" emissiveIntensity={1.15} />
          </mesh>
          <mesh position={[0, 3.45, 0]}>
            <coneGeometry args={[0.78, 0.52, 6]} />
            <meshStandardMaterial color="#7E7A72" roughness={0.94} />
          </mesh>
        </group>
      ))}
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
      <instancedMesh ref={sakuraRef} args={[undefined, undefined, petalCount]}>
        <circleGeometry args={[0.5, 6]} />
        <meshBasicMaterial color="#F8D2DC" side={THREE.DoubleSide} transparent opacity={0.78} depthWrite={false} />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 6F · 莎士比亚 · 环球幕 (Rich 3-tier Elizabethan Globe Theater, crimson banners & chandeliers) */
export const Floor06ShakespeareGlobe: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const tiers = [0.2, 3.4, 6.6];
  const segments = 16;

  return (
    <CulledFloor floorIdx={5}>
      {tiers.map((ty, ti) => (
        <group key={`tier-${ti}`} position={[0, ty, 0]}>
          {Array.from({ length: segments }, (_, i) => {
            const a = (i / segments) * Math.PI * 2;
            const r = 17.5;
            return (
              <group key={i} position={[Math.cos(a) * r, 0, Math.sin(a) * r]} rotation={[0, -a - Math.PI * 0.5, 0]}>
                <mesh position={[0, 1.5, 0]}>
                  <boxGeometry args={[6.9, 2.9, 0.48]} />
                  <meshStandardMaterial color="#DFCBB0" normalMap={pbr.plasterNormal} roughness={0.94} />
                </mesh>
                {/* Warm candlelit oak gallery arches facing inward */}
                {[-1.7, 1.7].map((bx) => (
                  <mesh key={bx} position={[bx, 1.48, 0.28]}>
                    <boxGeometry args={[2.1, 1.75, 0.14]} />
                    <meshStandardMaterial color="#4A2D1C" emissive="#6B3C1A" emissiveIntensity={0.38} roughness={0.9} />
                  </mesh>
                ))}
                {/* Warm candlelit sill strip inside galleries */}
                <mesh position={[0, 0.85, 0.34]}>
                  <boxGeometry args={[5.8, 0.16, 0.12]} />
                  <meshStandardMaterial color="#6D4B30" roughness={0.82} />
                </mesh>
                {/* Tudor half-timber oak beams & vertical posts */}
                <mesh position={[0, 0.08, 0.36]}>
                  <boxGeometry args={[7.1, 0.34, 0.3]} />
                  <meshStandardMaterial map={pbr.oakAlbedo} color="#4A311F" roughness={0.86} />
                </mesh>
                <mesh position={[0, 2.92, 0.36]}>
                  <boxGeometry args={[7.1, 0.34, 0.3]} />
                  <meshStandardMaterial map={pbr.oakAlbedo} color="#4A311F" roughness={0.86} />
                </mesh>
                {[-3.32, 0, 3.32].map((px) => (
                  <mesh key={px} position={[px, 1.5, 0.38]}>
                    <boxGeometry args={[0.32, 3.05, 0.32]} />
                    <meshStandardMaterial map={pbr.oakAlbedo} color="#3B2516" roughness={0.86} />
                  </mesh>
                ))}
                {/* Diagonal Tudor brace timbers */}
                <mesh position={[-1.7, 2.55, 0.37]} rotation={[0, 0, 0.48]}>
                  <boxGeometry args={[0.16, 1.15, 0.16]} />
                  <meshStandardMaterial map={pbr.oakAlbedo} color="#4A311F" roughness={0.86} />
                </mesh>
                <mesh position={[1.7, 2.55, 0.37]} rotation={[0, 0, -0.48]}>
                  <boxGeometry args={[0.16, 1.15, 0.16]} />
                  <meshStandardMaterial map={pbr.oakAlbedo} color="#4A311F" roughness={0.86} />
                </mesh>
                {/* Crimson velvet stage banners hanging from mid-tier galleries */}
                {ti === 1 && i % 2 === 0 && (
                  <group position={[0, 0.35, 0.54]}>
                    <mesh>
                      <boxGeometry args={[1.6, 3.8, 0.08]} />
                      <meshStandardMaterial color="#8A1E2E" emissive="#2B080D" emissiveIntensity={0.28} roughness={0.88} />
                    </mesh>
                    <mesh position={[0, -1.9, 0.05]}>
                      <boxGeometry args={[1.72, 0.18, 0.12]} />
                      <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.34} metalness={0.86} />
                    </mesh>
                    <mesh position={[0, 0.55, 0.06]}>
                      <octahedronGeometry args={[0.28, 0]} />
                      <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.9} />
                    </mesh>
                  </group>
                )}
              </group>
            );
          })}
        </group>
      ))}
      {/* Warm circular wooden pit stage glow */}
      <mesh position={[0, -0.5, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 17.8, 48]} />
        <meshStandardMaterial map={pbr.oakAlbedo} color="#5A3F2B" roughness={0.88} />
      </mesh>
      {/* 8 suspended multi-candle brass theatrical chandeliers */}
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2 + 0.18;
        return (
          <group key={`globe-chand-${i}`} position={[Math.cos(a) * 13.8, 5.1, Math.sin(a) * 13.8]}>
            <mesh position={[0, 2.1, 0]}>
              <cylinderGeometry args={[0.03, 0.03, 4.2, 6]} />
              <meshStandardMaterial color="#58462A" metalness={0.8} roughness={0.4} />
            </mesh>
            <mesh rotation={[Math.PI * 0.5, 0, 0]}>
              <torusGeometry args={[0.92, 0.055, 8, 22]} />
              <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.32} metalness={0.88} />
            </mesh>
            {[0, 1, 2, 3, 4, 5].map((c) => {
              const ca = (c / 6) * Math.PI * 2;
              return (
                <mesh key={c} position={[Math.cos(ca) * 0.92, 0.16, Math.sin(ca) * 0.92]}>
                  <sphereGeometry args={[0.12, 8, 8]} />
                  <meshStandardMaterial color="#FFE5A6" emissive="#FFB042" emissiveIntensity={1.55} />
                </mesh>
              );
            })}
          </group>
        );
      })}
    </CulledFloor>
  );
};

/** 7F · 普鲁斯特 · 花园 (Impressionist Monet garden + curved rose pergolas) */
export const Floor07ProustGarden: React.FC = () => {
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
      <mesh position={[0, -0.25, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[8.5, 30, 56]} />
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} normalScale={SOFT_CURB_NORMAL_SCALE} color="#EAE1CE" roughness={0.94} />
      </mesh>
      <mesh position={[0, -0.18, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[10.2, 13.1, 56]} />
        <meshStandardMaterial color="#4C7A8A" roughness={0.22} metalness={0.25} />
      </mesh>
      <mesh geometry={planterCurbGeo} position={[0, 0.24, 0]} receiveShadow>
        <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#E4DBCA" roughness={0.92} />
      </mesh>
      {/* Curved wrought-iron rose pergola arches rising cleanly over the garden */}
      {[1.5, 2.35, 3.25, 4.15, 5.1].map((a, idx) => (
        <group key={`pergola-${idx}`} position={[Math.cos(a) * 14.0, 0.2, Math.sin(a) * 14.0]} rotation={[0, -a + Math.PI * 0.5, 0]}>
          <mesh position={[0, 3.6, 0]}>
            <torusGeometry args={[2.1, 0.08, 8, 28, Math.PI]} />
            <meshStandardMaterial color="#34463C" roughness={0.62} metalness={0.55} />
          </mesh>
          <mesh position={[-2.1, 1.8, 0]}>
            <cylinderGeometry args={[0.08, 0.09, 3.6, 8]} />
            <meshStandardMaterial color="#34463C" roughness={0.62} metalness={0.55} />
          </mesh>
          <mesh position={[2.1, 1.8, 0]}>
            <cylinderGeometry args={[0.08, 0.09, 3.6, 8]} />
            <meshStandardMaterial color="#34463C" roughness={0.62} metalness={0.55} />
          </mesh>
          <mesh position={[0, 5.7, 0]}>
            <dodecahedronGeometry args={[0.52, 0]} />
            <meshStandardMaterial color="#C8758E" roughness={0.86} />
          </mesh>
        </group>
      ))}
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

/** 8F · 雨果 · 暴风海岬 (Normandy cliff lighthouse with rotating beam + basalt sea stacks) */
export const Floor08HugoStorm: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const moonBeamMat = useMemo(() => createVolumetricBeamMaterial('#B8D0F0', 0.095, 2.5), []);
  const lightSweepMat = useMemo(() => createVolumetricBeamMaterial('#FFE4A0', 0.24, 1.8), []);
  const sweepRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    if (Math.abs(7 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    if (sweepRef.current) {
      sweepRef.current.rotation.y += Math.min(delta, 0.05) * 0.42;
    }
  });

  const stacks = useMemo(
    () =>
      [0.4, 1.35, 1.72, 3.25, 4.75, 5.55].map((a, i) => ({
        x: Math.cos(a) * (19.5 + (i % 3) * 3.8),
        z: Math.sin(a) * (19.5 + (i % 3) * 3.8),
        r: 2.0 + (i % 3) * 0.75,
        h: 9.5 + (i % 4) * 3.0,
        rot: i * 0.65,
      })),
    []
  );

  const lhA = 2.66;
  return (
    <CulledFloor floorIdx={7}>
      <mesh position={[0, -1.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 76, 64]} />
        <meshStandardMaterial color="#182736" roughness={0.34} metalness={0.38} />
      </mesh>
      {/* Hero Normandy Coastal Stone Lighthouse centered in open sea vista */}
      <group position={[Math.cos(lhA) * 21.5, -1.2, Math.sin(lhA) * 21.5]}>
        <mesh position={[0, 1.4, 0]}>
          <cylinderGeometry args={[3.4, 4.4, 3.2, 12]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.basaltNormal} color="#343D48" roughness={0.94} />
        </mesh>
        <mesh position={[0, 5.4, 0]}>
          <cylinderGeometry args={[1.45, 2.05, 6.2, 20]} />
          <meshStandardMaterial map={pbr.plasterAlbedo} color="#E6E1D8" roughness={0.9} />
        </mesh>
        <mesh position={[0, 6.2, 0]}>
          <cylinderGeometry args={[1.66, 1.78, 1.8, 20]} />
          <meshStandardMaterial color="#9E2B2B" roughness={0.78} />
        </mesh>
        <mesh position={[0, 8.7, 0]}>
          <cylinderGeometry args={[1.85, 1.5, 0.35, 20]} />
          <meshStandardMaterial color="#25282C" metalness={0.7} roughness={0.4} />
        </mesh>
        <mesh position={[0, 9.55, 0]}>
          <cylinderGeometry args={[1.05, 1.05, 1.4, 14]} />
          <meshStandardMaterial color="#FFF0B8" emissive="#FFC968" emissiveIntensity={1.6} roughness={0.18} />
        </mesh>
        <mesh position={[0, 10.6, 0]}>
          <coneGeometry args={[1.38, 1.1, 14]} />
          <meshStandardMaterial color="#22252A" metalness={0.72} roughness={0.38} />
        </mesh>
        <group ref={sweepRef} position={[0, 9.55, 0]}>
          <mesh position={[8.5, 0, 0]} rotation={[0, 0, Math.PI * 0.5]}>
            <cylinderGeometry args={[0.6, 2.8, 17, 16, 1, true]} />
            <primitive object={lightSweepMat} attach="material" />
          </mesh>
          <mesh position={[-8.5, 0, 0]} rotation={[0, 0, -Math.PI * 0.5]}>
            <cylinderGeometry args={[0.6, 2.8, 17, 16, 1, true]} />
            <primitive object={lightSweepMat} attach="material" />
          </mesh>
        </group>
      </group>
      {stacks.map((s, i) => (
        <mesh key={i} position={[s.x, s.h * 0.35 - 2.0, s.z]} rotation={[0.04 * (i % 2 === 0 ? 1 : -1), s.rot, 0.06]}>
          <cylinderGeometry args={[s.r * 0.42, s.r, s.h, 8]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.basaltNormal} color="#353E4A" roughness={0.92} />
        </mesh>
      ))}
      <mesh position={[0, -0.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[12.5, 48, 56]} />
        <meshBasicMaterial color="#9BB0C4" transparent opacity={0.22} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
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
