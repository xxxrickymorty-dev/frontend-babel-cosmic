import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { pilgrimTelemetry } from '../../world/contracts';
import { FORMA_MODEL_PATHS, useEnhancedGLTF } from '../FormaAssets';
import { getProceduralPBRSuite } from '../pbrTextures';
import {
  createGalacticDustLaneMaterial,
  createGalaxyPointsMaterial,
  createMilkyWayNebulaMaterial,
  createSolarCoronaMaterial,
  createSolarPhotosphereMaterial,
} from '../CosmicShaders';
import { BRUSHED_BRASS_HEX, CulledFloor, createSoftGlowTexture, getLunarHeight } from './shared';

/** 13F · 圣埃克苏佩里 · 玫瑰 (Planet B-612 + 3 volcanoes + crimson Rose inside crystal bell jar) */
export const Floor13LittlePrinceB612: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const obsModel = useEnhancedGLTF(FORMA_MODEL_PATHS.observatory);
  const ringsRef = useRef<THREE.Group>(null);
  const b612Ref = useRef<THREE.Group>(null);
  const companionRef = useRef<THREE.Group>(null);

  useFrame((state, delta) => {
    if (Math.abs(12 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    if (ringsRef.current) ringsRef.current.rotation.y += dt * 0.05;
    if (b612Ref.current) b612Ref.current.rotation.y = t * 0.08 + 0.4;
    if (companionRef.current) companionRef.current.rotation.y = t * 0.14;
  });

  // Hero B-612 placed dead-center in open sky vista above credenza (2.64 rad + companion 2.18 rad)
  const b612A = 2.64;
  return (
    <CulledFloor floorIdx={12}>
      <group ref={ringsRef} position={[0, 4.6, 0]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[15.5, 0.1, 12, 96]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} normalMap={pbr.brassNormal} roughnessMap={pbr.brassRoughness} roughness={0.3} metalness={0.9} />
        </mesh>
        <mesh rotation={[0.38, 0.4, 0.18]}>
          <torusGeometry args={[17.8, 0.065, 10, 96]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughnessMap={pbr.brassRoughness} roughness={0.32} metalness={0.88} />
        </mesh>
      </group>

      {/* Hero Asteroid B-612 with 3 tiny volcanoes & Rose inside gleaming crystal bell jar */}
      <group ref={b612Ref} position={[Math.cos(b612A) * 15.2, 4.35, Math.sin(b612A) * 15.2]} scale={0.96}>
        <mesh receiveShadow>
          <sphereGeometry args={[3.2, 36, 28]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#C9A878" roughness={0.94} />
        </mesh>
        {/* 3 miniature conical volcanoes */}
        {[
          { pos: [-1.7, 2.4, 0.8] as [number, number, number], rot: [0.35, 0.1, 0.58] as [number, number, number], s: 0.72 },
          { pos: [1.5, 2.3, -1.1] as [number, number, number], rot: [-0.38, 0, -0.52] as [number, number, number], s: 0.65 },
          { pos: [0.9, 2.6, 1.4] as [number, number, number], rot: [0.46, 0, -0.32] as [number, number, number], s: 0.54 },
        ].map((v, i) => (
          <mesh key={i} position={v.pos} rotation={v.rot}>
            <coneGeometry args={[0.72 * v.s, 1.15 * v.s, 14]} />
            <meshStandardMaterial color="#8A6C4C" roughness={0.92} />
          </mesh>
        ))}
        {/* Sculpted Crimson Rose atop B-612 inside crystal bell jar */}
        <group position={[0, 3.18, 0]}>
          {/* Emerald stem & leaves */}
          <mesh position={[0, 0.56, 0]}>
            <cylinderGeometry args={[0.045, 0.055, 1.15, 8]} />
            <meshStandardMaterial color="#2D7844" roughness={0.78} />
          </mesh>
          <mesh position={[0.24, 0.42, 0]} rotation={[0, 0, -0.7]}>
            <sphereGeometry args={[0.18, 10, 8]} />
            <meshStandardMaterial color="#348A4E" roughness={0.76} />
          </mesh>
          <mesh position={[-0.22, 0.6, 0.08]} rotation={[0, 0.2, 0.75]}>
            <sphereGeometry args={[0.15, 10, 8]} />
            <meshStandardMaterial color="#348A4E" roughness={0.76} />
          </mesh>
          {/* Layered crimson velvet rose petals */}
          <mesh position={[0, 1.18, 0]}>
            <dodecahedronGeometry args={[0.28, 1]} />
            <meshStandardMaterial color="#CC1E38" emissive="#8A0E24" emissiveIntensity={0.48} roughness={0.52} />
          </mesh>
          {[0, 1, 2, 3, 4].map((p) => {
            const pa = (p / 5) * Math.PI * 2;
            return (
              <mesh key={p} position={[Math.cos(pa) * 0.24, 1.18, Math.sin(pa) * 0.24]} rotation={[0.45, -pa, 0.25]}>
                <sphereGeometry args={[0.22, 10, 8]} />
                <meshStandardMaterial color="#E02844" emissive="#901228" emissiveIntensity={0.42} roughness={0.46} />
              </mesh>
            );
          })}
          {/* Crystal glass bell jar dome */}
          <mesh position={[0, 0.88, 0]}>
            <cylinderGeometry args={[0.88, 0.96, 1.75, 28, 1, true]} />
            <meshStandardMaterial color="#F2FAFF" transparent opacity={0.22} roughness={0.05} metalness={0.2} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <mesh position={[0, 1.75, 0]}>
            <sphereGeometry args={[0.88, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.5]} />
            <meshStandardMaterial color="#F2FAFF" transparent opacity={0.24} roughness={0.05} metalness={0.2} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          <mesh position={[0, 2.66, 0]}>
            <sphereGeometry args={[0.12, 12, 12]} />
            <meshStandardMaterial color="#FFFFFF" roughness={0.05} metalness={0.3} />
          </mesh>
          <pointLight position={[0, 1.35, 0]} intensity={2.4} distance={9} color="#FF96A6" />
        </group>
      </group>

      {/* Companion mini-asteroids (Lamplighter asteroid + Observatory terrace) */}
      <group ref={companionRef}>
        <group position={[Math.cos(2.05) * 14.2, 3.6, Math.sin(2.05) * 14.2]}>
          <mesh>
            <sphereGeometry args={[1.35, 20, 16]} />
            <meshStandardMaterial map={pbr.lunarAlbedo} color="#B8A99A" roughness={0.94} />
          </mesh>
          <mesh position={[0, 1.85, 0]}>
            <cylinderGeometry args={[0.045, 0.065, 1.3, 8]} />
            <meshStandardMaterial color="#2D2824" metalness={0.75} roughness={0.4} />
          </mesh>
          <mesh position={[0, 2.6, 0]}>
            <sphereGeometry args={[0.24, 12, 10]} />
            <meshStandardMaterial color="#FFE29E" emissive="#FFB042" emissiveIntensity={1.6} />
          </mesh>
        </group>
      </group>

      <group position={[Math.cos(4.75) * 19.2, -1.2, Math.sin(4.75) * 19.2]} rotation={[0, -4.75 + Math.PI * 0.5, 0]}>
        <mesh position={[0, 1.8, 0]} receiveShadow>
          <cylinderGeometry args={[2.8, 3.6, 3.8, 24]} />
          <meshStandardMaterial map={pbr.travertineAlbedo} normalMap={pbr.travertineNormal} color="#D8CEBA" roughness={0.92} />
        </mesh>
        <group position={[0, 3.7, 0]} scale={1.35}>
          <primitive object={obsModel.clone(true)} />
        </group>
      </group>
    </CulledFloor>
  );
};

/** 14F · 凡尔纳 · 飞向月球 (Lunar Mare + Verne's brass Columbiad bullet projectile + Earthrise) */
export const Floor14VerneLunar: React.FC = () => {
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
      const r = 10.6 + (i % 7) * 3.1;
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

  const projA = 2.08;
  const projX = Math.cos(projA) * 14.5;
  const projZ = Math.sin(projA) * 14.5;
  const projY = getLunarHeight(projX, projZ);

  return (
    <CulledFloor floorIdx={13}>
      <mesh geometry={lunarTerrainGeo} position={[0, -0.75, 0]} receiveShadow>
        <meshStandardMaterial map={pbr.lunarAlbedo} normalMap={pbr.basaltNormal} normalScale={new THREE.Vector2(0.68, 0.68)} color="#D2CEC6" roughness={0.96} />
      </mesh>
      <instancedMesh ref={rocksRef} args={[boulderGeo, undefined, rockCount]} position={[0, -0.75, 0]}>
        <meshStandardMaterial map={pbr.lunarAlbedo} color="#9A9B9E" roughness={0.95} />
      </instancedMesh>
      {/* Verne's iconic Victorian brass-and-copper Columbiad Lunar Projectile */}
      <group position={[projX, projY - 0.5, projZ]} rotation={[0.18, -projA, -0.22]}>
        <mesh position={[0, 2.2, 0]}>
          <cylinderGeometry args={[1.15, 1.35, 3.6, 24]} />
          <meshStandardMaterial color="#B87A48" normalMap={pbr.brassNormal} roughness={0.38} metalness={0.86} />
        </mesh>
        <mesh position={[0, 4.95, 0]}>
          <coneGeometry args={[1.15, 2.0, 24]} />
          <meshStandardMaterial color={BRUSHED_BRASS_HEX} roughness={0.32} metalness={0.88} />
        </mesh>
        {[1.0, 2.2, 3.4].map((ry) => (
          <mesh key={ry} position={[0, ry, 0]} rotation={[Math.PI * 0.5, 0, 0]}>
            <torusGeometry args={[1.28, 0.06, 8, 24]} />
            <meshStandardMaterial color="#E0BE74" roughness={0.28} metalness={0.92} />
          </mesh>
        ))}
        {/* Glowing warm amber porthole */}
        <mesh position={[0, 2.7, 1.24]}>
          <circleGeometry args={[0.38, 16]} />
          <meshStandardMaterial color="#FFE6A8" emissive="#FFA842" emissiveIntensity={1.45} />
        </mesh>
        {[0, 1, 2].map((f) => {
          const fa = (f / 3) * Math.PI * 2;
          return (
            <mesh key={f} position={[Math.cos(fa) * 1.45, 0.85, Math.sin(fa) * 1.45]} rotation={[0, -fa, 0]}>
              <boxGeometry args={[0.85, 1.4, 0.14]} />
              <meshStandardMaterial color="#7C5636" roughness={0.44} metalness={0.82} />
            </mesh>
          );
        })}
      </group>
      <group position={[obsX, obsY - 0.85, obsZ]} rotation={[0, -obsA + Math.PI * 0.65, 0]}>
        <mesh position={[0, 3.0, 0]} receiveShadow>
          <cylinderGeometry args={[2.55, 3.45, 6.2, 24]} />
          <meshStandardMaterial map={pbr.basaltAlbedo} normalMap={pbr.basaltNormal} color="#A9A69E" roughness={0.94} />
        </mesh>
        <group position={[0, 6.25, 0]} scale={1.65}>
          <primitive object={observatoryModel} />
        </group>
      </group>
      <group position={[Math.cos(3.55) * 24, getLunarHeight(Math.cos(3.55) * 24, Math.sin(3.55) * 24) - 0.85, Math.sin(3.55) * 24]} rotation={[0, -3.55 + 0.5, 0]}>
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
      <mesh position={[Math.cos(1.75) * 48, 14.5, Math.sin(1.75) * 48]} rotation={[0.25, 1.9, -0.22]}>
        <sphereGeometry args={[5.4, 36, 28]} />
        <meshStandardMaterial map={pbr.earthAlbedo} roughness={0.84} metalness={0.04} />
      </mesh>
    </CulledFloor>
  );
};

/** 15F · 阿西莫夫 · 银河基地 (Foundation Prime Radiant + Trantor orbital rings + Saturn) */
export const Floor15AsimovFoundation: React.FC = () => {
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

  const radiantEdgesGeo = useMemo(
    () => new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.65, 1)),
    []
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
  const radiantRef = useRef<THREE.Group>(null);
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
    if (radiantRef.current) {
      radiantRef.current.rotation.y += dt * 0.25;
      radiantRef.current.rotation.x += dt * 0.14;
    }
    if (innerArmRef.current) innerArmRef.current.rotation.y = t * 0.24 + 2.55;
    if (outerArmRef.current) outerArmRef.current.rotation.y = -t * 0.16 + 0.35;
  });

  const satA = 3.56;
  const radA = 2.62;
  return (
    <CulledFloor floorIdx={14}>
      {/* Central Trantor Imperial Sun + Brass Orrery */}
      <group position={[0, 2.75, 0]}>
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

      {/* Luminous Golden "Prime Radiant" (心理史学光仪) hovering cleanly above credenza */}
      <group ref={radiantRef} position={[Math.cos(radA) * 13.8, 6.25, Math.sin(radA) * 13.8]} scale={1.12}>
        <lineSegments geometry={radiantEdgesGeo}>
          <lineBasicMaterial color="#FFE394" transparent opacity={0.95} />
        </lineSegments>
        <mesh scale={0.42}>
          <sphereGeometry args={[1.45, 28, 24]} />
          <meshStandardMaterial color="#FFF6D6" emissive="#FFD070" emissiveIntensity={1.85} transparent opacity={0.92} />
        </mesh>
        <mesh scale={0.78}>
          <octahedronGeometry args={[1.4, 0]} />
          <meshBasicMaterial color="#FFBA52" transparent opacity={0.14} depthWrite={false} blending={THREE.AdditiveBlending} />
        </mesh>
        <mesh rotation={[Math.PI * 0.5, 0, 0]}>
          <torusGeometry args={[2.35, 0.048, 10, 64]} />
          <primitive object={sharedBrassMat} attach="material" />
        </mesh>
        <mesh rotation={[0.42, 0.35, Math.PI * 0.28]}>
          <torusGeometry args={[2.75, 0.032, 10, 64]} />
          <primitive object={sharedBrassMat} attach="material" />
        </mesh>
        <pointLight intensity={3.2} distance={14} color="#FFD280" />
      </group>

      {/* Hero Hollow Cassini-division Saturn */}
      <group ref={saturnGroupRef} position={[Math.cos(satA) * 22.0, 1.85, Math.sin(satA) * 22.0]} scale={0.68}>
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

/** 16F · 刘慈欣 · 三体水滴 (Three Suns + mirror-silver Droplet probe + Sophon cosmic lattice + Milky Way) */
export const Floor16LiuCixinThreeBody: React.FC = () => {
  const galaxyGroupRef = useRef<THREE.Group>(null);
  const dropletRef = useRef<THREE.Group>(null);
  const sophonRef = useRef<THREE.Group>(null);
  const galaxyMat = useMemo(() => createGalaxyPointsMaterial(), []);
  const nebulaMat = useMemo(() => createMilkyWayNebulaMaterial(), []);
  const dustLaneMat = useMemo(() => createGalacticDustLaneMaterial(), []);
  const amberGlow = useMemo(() => createSoftGlowTexture('#FFF4CC', '#FF9436'), []);
  const cyanGlow = useMemo(() => createSoftGlowTexture('#F2FAFF', '#4EB8FF'), []);
  const crimsonGlow = useMemo(() => createSoftGlowTexture('#FFD4CC', '#E03428'), []);

  // Precision strong-interaction teardrop geometry (`水滴`)
  const dropletGeo = useMemo(() => {
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 28; i++) {
      const t = i / 28; // 0 = rounded nose, 1 = tapered tail tip
      const y = (t - 0.35) * 2.6;
      const r = Math.sin(t * Math.PI) * Math.pow(1 - t, 0.58) * 0.72;
      pts.push(new THREE.Vector2(Math.max(0.001, r), y));
    }
    const g = new THREE.LatheGeometry(pts, 36);
    g.rotateX(Math.PI * 0.5);
    return g;
  }, []);

  const { positions, colors, sizes } = useMemo(() => {
    const count = 9000;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const sz = new Float32Array(count);
    const cCore = new THREE.Color('#DCEBFF');
    const cMid = new THREE.Color('#9EC4F0');
    const cArm = new THREE.Color('#708EB8');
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
      tmp.copy(frac < 0.25 ? cCore : cMid).lerp(frac < 0.25 ? cMid : cArm, frac < 0.25 ? frac / 0.25 : (frac - 0.25) / 0.75);
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;
      sz[i] = 0.26 + (i % 7) * 0.08;
    }
    return { positions: pos, colors: col, sizes: sz };
  }, []);

  useFrame((state, delta) => {
    if (Math.abs(15 - pilgrimTelemetry.currentFloorIndex) > 1) return;
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    if (galaxyGroupRef.current) galaxyGroupRef.current.rotation.y += dt * 0.02;
    if (sophonRef.current) {
      sophonRef.current.rotation.y += dt * 0.05;
      sophonRef.current.rotation.z -= dt * 0.025;
    }
    if (dropletRef.current) {
      const a = 2.40 + Math.sin(t * 0.35) * 0.04;
      dropletRef.current.position.set(Math.cos(a) * 10.6, 6.75 + Math.sin(t * 0.7) * 0.14, Math.sin(a) * 10.6);
      dropletRef.current.rotation.set(0.12, -a + Math.PI * 0.18, 0.16);
    }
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

      {/* THREE SUNS (三日凌空): Soft radial additive astronomical glow sprites (zero hard bullseyes!) */}
      <group position={[Math.cos(2.18) * 28, 8.2, Math.sin(2.18) * 28]}>
        <sprite scale={[12.5, 12.5, 1]}>
          <spriteMaterial map={amberGlow} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </sprite>
        <mesh>
          <sphereGeometry args={[1.65, 28, 24]} />
          <meshBasicMaterial color="#FFEAB8" fog={false} />
        </mesh>
      </group>
      <group position={[Math.cos(2.74) * 32, 10.6, Math.sin(2.74) * 32]}>
        <sprite scale={[9.8, 9.8, 1]}>
          <spriteMaterial map={cyanGlow} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </sprite>
        <mesh>
          <sphereGeometry args={[1.05, 24, 20]} />
          <meshBasicMaterial color="#ECF8FF" fog={false} />
        </mesh>
      </group>
      <group position={[Math.cos(3.04) * 30, 7.6, Math.sin(3.04) * 30]}>
        <sprite scale={[11.2, 11.2, 1]}>
          <spriteMaterial map={crimsonGlow} transparent blending={THREE.AdditiveBlending} depthWrite={false} fog={false} />
        </sprite>
        <mesh>
          <sphereGeometry args={[1.38, 24, 20]} />
          <meshBasicMaterial color="#FF9E82" fog={false} />
        </mesh>
      </group>

      {/* Hero Mirror-Silver Strong-Interaction "Droplet" Probe (水滴) + Electric Blue Wake */}
      <group ref={dropletRef} position={[Math.cos(2.40) * 10.6, 6.75, Math.sin(2.40) * 10.6]}>
        <mesh geometry={dropletGeo} scale={1.28}>
          <meshStandardMaterial color="#F2F8FF" emissive="#9EC4F0" emissiveIntensity={0.28} metalness={0.96} roughness={0.04} envMapIntensity={3.4} />
        </mesh>
        <mesh position={[0, 0, 2.05]}>
          <torusGeometry args={[0.45, 0.042, 10, 32]} />
          <meshBasicMaterial color="#66CFFF" transparent opacity={0.82} blending={THREE.AdditiveBlending} />
        </mesh>
        <mesh position={[0, 0, 2.85]}>
          <torusGeometry args={[0.78, 0.028, 8, 32]} />
          <meshBasicMaterial color="#4AA8FF" transparent opacity={0.48} blending={THREE.AdditiveBlending} />
        </mesh>
        <pointLight position={[0, 0, 1.9]} intensity={3.8} distance={16} color="#7AD4FF" />
      </group>

      {/* Sophon Cosmic Unfolding Lattice (智子展开) */}
      <group ref={sophonRef} position={[0, 4.2, 0]}>
        <mesh rotation={[0.32, 0.25, 0.14]}>
          <icosahedronGeometry args={[19.5, 1]} />
          <meshBasicMaterial color="#7BC4FF" wireframe transparent opacity={0.14} />
        </mesh>
        <mesh rotation={[Math.PI * 0.44, 0, 0.22]}>
          <torusGeometry args={[16.8, 0.04, 8, 96]} />
          <meshBasicMaterial color="#D8BA74" transparent opacity={0.5} />
        </mesh>
      </group>
    </CulledFloor>
  );
};
