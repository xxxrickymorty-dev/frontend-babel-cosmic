import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { pilgrimTelemetry } from '../../world/contracts';
import { getProceduralPBRSuite } from '../pbrTextures';
import {
  createCumulusCloudMaterial,
  createPaperButterflyMaterial,
  createVolumetricBeamMaterial,
} from '../CosmicShaders';
import {
  BRUSHED_BRASS_HEX,
  CulledFloor,
  createClockFaceTexture,
  getCurtainWallTextures,
} from './shared';

/** 9F · 狄更斯 · 雾都钟楼 (Victorian fog skyline + Gothic Big Ben clock tower + cast-iron bridges) */
export const Floor09DickensLondon: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const curtain = useMemo(() => getCurtainWallTextures(), []);
  const clockTex = useMemo(() => createClockFaceTexture(), []);
  const towersRef = useRef<THREE.InstancedMesh>(null);
  const count = 30;

  useEffect(() => {
    if (!towersRef.current) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 2) * 0.05;
      const r = 21 + (i % 3) * 5.2;
      const h = 22 + (i % 5) * 4.5;
      dummy.position.set(Math.cos(a) * r, h * 0.5 - 16, Math.sin(a) * r);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(2.8 + (i % 3) * 0.9, h, 2.8 + ((i + 1) % 3) * 0.8);
      dummy.updateMatrix();
      towersRef.current.setMatrixAt(i, dummy.matrix);
    }
    towersRef.current.instanceMatrix.needsUpdate = true;
  }, []);

  const benA = 2.62;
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
      {/* Hero Gothic Westminster / Big Ben Clock Tower framed dead-center over credenza */}
      <group position={[Math.cos(benA) * 20.5, -13.2, Math.sin(benA) * 20.5]} rotation={[0, -benA - Math.PI * 0.5, 0]}>
        <mesh position={[0, 10, 0]}>
          <boxGeometry args={[3.6, 20, 3.6]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#B8A992" roughness={0.9} />
        </mesh>
        {/* Clock belfry block */}
        <mesh position={[0, 21.8, 0]}>
          <boxGeometry args={[4.2, 4.2, 4.2]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} color="#C4B49A" roughness={0.88} />
        </mesh>
        {/* 4 glowing opal clock dials */}
        {[
          { pos: [0, 21.8, 2.13] as [number, number, number], rot: [0, 0, 0] as [number, number, number] },
          { pos: [0, 21.8, -2.13] as [number, number, number], rot: [0, Math.PI, 0] as [number, number, number] },
          { pos: [2.13, 21.8, 0] as [number, number, number], rot: [0, Math.PI * 0.5, 0] as [number, number, number] },
          { pos: [-2.13, 21.8, 0] as [number, number, number], rot: [0, -Math.PI * 0.5, 0] as [number, number, number] },
        ].map((f, idx) => (
          <mesh key={idx} position={f.pos} rotation={f.rot}>
            <circleGeometry args={[1.55, 28]} />
            <meshStandardMaterial map={clockTex} emissiveMap={clockTex} emissive="#FFD68A" emissiveIntensity={1.25} />
          </mesh>
        ))}
        {/* Pointed gothic pyramid spire */}
        <mesh position={[0, 26.8, 0]} rotation={[0, Math.PI / 4, 0]}>
          <coneGeometry args={[2.95, 6.4, 4]} />
          <meshStandardMaterial color="#384048" roughness={0.78} metalness={0.35} />
        </mesh>
        <mesh position={[0, 30.8, 0]}>
          <cylinderGeometry args={[0.04, 0.14, 2.2, 8]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.28} metalness={0.9} />
        </mesh>
      </group>
      {/* Dense Victorian fog shelf */}
      <mesh position={[0, -1.2, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 76, 64]} />
        <meshBasicMaterial color="#9BA6B2" transparent opacity={0.44} depthWrite={false} side={THREE.DoubleSide} />
      </mesh>
      {/* Cast-iron arched river bridge spans */}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * 14.5, -0.4, Math.sin(a) * 14.5]} rotation={[0, -a + Math.PI * 0.5, 0]}>
            <mesh position={[0, 1.8, 0]}>
              <cylinderGeometry args={[0.06, 0.1, 3.8, 8]} />
              <meshStandardMaterial color="#34383C" roughness={0.6} metalness={0.65} />
            </mesh>
            <mesh position={[0, 3.85, 0]}>
              <sphereGeometry args={[0.28, 12, 10]} />
              <meshStandardMaterial color="#FFD79A" emissive="#FFA942" emissiveIntensity={1.35} roughnessMap={pbr.brassRoughness} />
            </mesh>
            <mesh position={[3.6, -0.35, 0]}>
              <torusGeometry args={[3.4, 0.16, 6, 20, Math.PI]} />
              <meshStandardMaterial color="#2D3238" metalness={0.65} roughness={0.5} />
            </mesh>
          </group>
        );
      })}
    </CulledFloor>
  );
};

/** 10F · 托尔斯泰 · 冬铁道 (Viaduct + moving illuminated steam train + birch trunks + snow) */
export const Floor10TolstoyWinter: React.FC = () => {
  const snowRef = useRef<THREE.InstancedMesh>(null);
  const pinesRef = useRef<THREE.InstancedMesh>(null);
  const trainRef = useRef<THREE.Group>(null);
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
      const r = 14.5 + (i % 3) * 2.6;
      const s = 0.9 + (i % 4) * 0.35;
      dummy.position.set(Math.cos(a) * r, -1.2 + s * 2.2, Math.sin(a) * r);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(s, s * 1.45, s);
      dummy.updateMatrix();
      pinesRef.current.setMatrixAt(i, dummy.matrix);
    }
    pinesRef.current.instanceMatrix.needsUpdate = true;
  }, [dummy]);

  useFrame((state, delta) => {
    if (Math.abs(9 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    const dt = Math.min(delta, 0.05);
    if (trainRef.current) {
      trainRef.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.22) * 0.18 - 2.95;
    }
    if (snowRef.current) {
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
    }
  });

  return (
    <CulledFloor floorIdx={9}>
      <mesh position={[0, -1.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 68, 56]} />
        <meshStandardMaterial color="#CFD9E5" roughness={0.94} />
      </mesh>
      {/* Arched stone railway viaduct spans */}
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * 19.2, -1.4, Math.sin(a) * 19.2]} rotation={[0, -a + Math.PI * 0.5, 0]}>
            <mesh position={[-4.2, 3.2, 0]}>
              <boxGeometry args={[1.4, 6.4, 1.8]} />
              <meshStandardMaterial color="#586170" roughness={0.9} />
            </mesh>
            <mesh position={[0, 6.2, 0]}>
              <boxGeometry args={[10.4, 0.85, 2.1]} />
              <meshStandardMaterial color="#677282" roughness={0.88} />
            </mesh>
            <mesh position={[0, 3.6, 0]}>
              <torusGeometry args={[3.4, 0.48, 6, 18, Math.PI]} />
              <meshStandardMaterial color="#5A6474" roughness={0.92} />
            </mesh>
            <mesh position={[0, 5.4, -1.0]}>
              <sphereGeometry args={[0.24, 10, 8]} />
              <meshStandardMaterial color="#FFE2B0" emissive="#FFAE4A" emissiveIntensity={1.25} />
            </mesh>
          </group>
        );
      })}
      {/* Illuminated Russian steam train resting flush on circular viaduct */}
      <group ref={trainRef} position={[0, 4.86, 0]}>
        {[0, 1, 2, 3, 4].map((idx) => {
          const ang = -idx * 0.22;
          const r = 19.2;
          const isLoco = idx === 0;
          return (
            <group key={idx} position={[Math.cos(ang) * r, 0, Math.sin(ang) * r]} rotation={[0, -ang, 0]}>
              <mesh position={[0, isLoco ? 0.85 : 0.78, 0]}>
                <boxGeometry args={[1.35, isLoco ? 1.45 : 1.35, isLoco ? 3.8 : 3.4]} />
                <meshStandardMaterial color={isLoco ? '#1C222A' : '#2C3A48'} roughness={0.62} metalness={0.42} />
              </mesh>
              {isLoco ? (
                <>
                  <mesh position={[0, 1.8, -1.0]}>
                    <cylinderGeometry args={[0.22, 0.28, 0.9, 10]} />
                    <meshStandardMaterial color="#16181C" roughness={0.5} metalness={0.6} />
                  </mesh>
                  <mesh position={[0, 0.95, 1.95]}>
                    <sphereGeometry args={[0.26, 10, 8]} />
                    <meshStandardMaterial color="#FFF4D2" emissive="#FFD070" emissiveIntensity={1.7} />
                  </mesh>
                </>
              ) : (
                [-1.0, -0.35, 0.35, 1.0].map((wz) => (
                  <mesh key={wz} position={[-0.7, 0.92, wz]}>
                    <boxGeometry args={[0.04, 0.42, 0.46]} />
                    <meshStandardMaterial color="#FFE2A2" emissive="#FFA83E" emissiveIntensity={1.35} />
                  </mesh>
                ))
              )}
            </group>
          );
        })}
      </group>
      {/* White-bark birch trunks scattered beneath snow */}
      {[1.5, 2.1, 2.75, 3.4, 4.15, 4.9].map((a, i) => (
        <mesh key={`birch-${i}`} position={[Math.cos(a) * 12.6, 1.4, Math.sin(a) * 12.6]}>
          <cylinderGeometry args={[0.1, 0.16, 6.2, 8]} />
          <meshStandardMaterial color="#E6E2D8" roughness={0.92} />
        </mesh>
      ))}
      <instancedMesh ref={pinesRef} args={[undefined, undefined, pineCount]}>
        <coneGeometry args={[1.5, 4.4, 9]} />
        <meshStandardMaterial color="#253440" roughness={0.94} />
      </instancedMesh>
      <instancedMesh ref={snowRef} args={[undefined, undefined, snowCount]}>
        <sphereGeometry args={[1, 6, 6]} />
        <meshBasicMaterial color="#F2F6FA" transparent opacity={0.82} />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 11F · 马尔克斯 · 马孔多 (Macondo clouds, terracotta gables, airship, floating ice prisms & yellow butterflies) */
export const Floor11MarquezMacondo: React.FC = () => {
  const cloudMat = useMemo(() => createCumulusCloudMaterial('#FFE0B8', '#B892B0'), []);
  const butterflyMat = useMemo(() => createPaperButterflyMaterial(), []);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);

  const cloudsRef = useRef<THREE.InstancedMesh>(null);
  const butterfliesRef = useRef<THREE.InstancedMesh>(null);
  const airshipRef = useRef<THREE.Group>(null);

  const cloudCount = 160;
  const butterflyCount = 120;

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
      {/* Floating translucent Macondo ice-crystal hexagonal prisms */}
      {[1.65, 2.25, 3.05, 4.75].map((a, idx) => (
        <mesh key={`ice-${idx}`} position={[Math.cos(a) * 12.8, 2.4 + (idx % 2) * 1.2, Math.sin(a) * 12.8]} rotation={[0.35, idx * 0.8, 0.25]}>
          <cylinderGeometry args={[0.55, 0.55, 1.45, 6]} />
          <meshStandardMaterial color="#D8F2FF" emissive="#88D2FA" emissiveIntensity={0.35} transparent opacity={0.62} roughness={0.08} metalness={0.18} />
        </mesh>
      ))}
      {/* Terracotta Macondo village gables peeking above clouds */}
      {[2.1, 3.45, 4.35, 1.55].map((a, idx) => (
        <group key={idx} position={[Math.cos(a) * 14.8, -0.6 + idx * 0.4, Math.sin(a) * 14.8]} rotation={[0, -a + Math.PI * 0.5, 0]}>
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
      </group>
      <instancedMesh ref={butterfliesRef} args={[undefined, undefined, butterflyCount]}>
        <planeGeometry args={[1, 0.65, 2, 1]} />
        <primitive object={butterflyMat} attach="material" />
      </instancedMesh>
    </CulledFloor>
  );
};

/** 12F · 菲茨杰拉德 · 绿光 (Stepped Art Deco ziggurat towers + Gatsby dock pulsing Emerald Green Light) */
export const Floor12FitzgeraldDeco: React.FC = () => {
  const curtain = useMemo(() => getCurtainWallTextures(), []);
  const beamMat = useMemo(() => createVolumetricBeamMaterial('#F7D894', 0.075, 2.2), []);
  const searchRef = useRef<THREE.Group>(null);
  const greenOrbRef = useRef<THREE.Mesh>(null);
  const greenHaloRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    if (Math.abs(11 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    const t = state.clock.elapsedTime;
    if (searchRef.current) {
      searchRef.current.rotation.y = Math.sin(t * 0.35) * 0.25;
    }
    if (greenOrbRef.current) {
      const pulse = 1.0 + Math.sin(t * 2.2) * 0.14;
      greenOrbRef.current.scale.setScalar(pulse);
    }
    if (greenHaloRef.current) {
      const halo = 1.0 + Math.sin(t * 2.2) * 0.24;
      greenHaloRef.current.scale.setScalar(halo);
    }
  });

  const towers = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => {
        const a = (i / 18) * Math.PI * 2;
        const r = 21 + (i % 3) * 4.5;
        return { x: Math.cos(a) * r, z: Math.sin(a) * r, a, h: 22 + (i % 4) * 5.0, w: 3.4 + (i % 3) * 0.8 };
      }),
    []
  );

  const dockA = 2.08;
  return (
    <CulledFloor floorIdx={11}>
      {/* Dark Gatsby Bay water plane */}
      <mesh position={[0, -5.0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[8.5, 76, 64]} />
        <meshStandardMaterial color="#0A1424" roughness={0.28} metalness={0.45} />
      </mesh>
      {/* True multi-tiered stepped Art Deco skyscrapers with golden sunburst crowns */}
      {towers.map((t, i) => (
        <group key={i} position={[t.x, -16, t.z]} rotation={[0, -t.a, 0]}>
          <mesh position={[0, t.h * 0.5, 0]}>
            <boxGeometry args={[t.w, t.h, t.w]} />
            <meshStandardMaterial map={curtain.map} emissiveMap={curtain.emissiveMap} emissive="#FFCF7C" emissiveIntensity={0.68} color="#242E3C" roughness={0.6} metalness={0.45} />
          </mesh>
          <mesh position={[0, t.h + 1.5, 0]}>
            <boxGeometry args={[t.w * 0.72, 3.0, t.w * 0.72]} />
            <meshStandardMaterial color="#2D3846" roughness={0.55} metalness={0.52} />
          </mesh>
          <mesh position={[0, t.h + 3.8, 0]}>
            <boxGeometry args={[t.w * 0.44, 2.2, t.w * 0.44]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.34} metalness={0.86} />
          </mesh>
          <mesh position={[0, t.h + 5.4, 0]}>
            <coneGeometry args={[t.w * 0.24, 1.8, 4]} />
            <meshStandardMaterial color="#E0C072" roughness={0.28} metalness={0.9} />
          </mesh>
          <mesh position={[0, t.h + 7.2, 0]}>
            <cylinderGeometry args={[0.04, 0.14, 2.6, 8]} />
            <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.24} metalness={0.92} />
          </mesh>
        </group>
      ))}
      {/* Iconic Gatsby Dock & Pulsing Emerald Green Light across the Bay */}
      <group position={[Math.cos(dockA) * 14.8, -0.4, Math.sin(dockA) * 14.8]} rotation={[0, -dockA + Math.PI * 0.5, 0]}>
        <mesh position={[0, -1.2, 0]}>
          <boxGeometry args={[0.28, 3.4, 0.28]} />
          <meshStandardMaterial color="#382B20" roughness={0.92} />
        </mesh>
        <mesh ref={greenOrbRef} position={[0, 0.85, 0]}>
          <sphereGeometry args={[0.42, 20, 20]} />
          <meshStandardMaterial color="#7BFFBD" emissive="#18E082" emissiveIntensity={1.65} roughness={0.18} />
        </mesh>
        <mesh ref={greenHaloRef} position={[0, 0.85, 0]}>
          <sphereGeometry args={[1.15, 16, 16]} />
          <meshBasicMaterial color="#1EE688" transparent opacity={0.18} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
      </group>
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
