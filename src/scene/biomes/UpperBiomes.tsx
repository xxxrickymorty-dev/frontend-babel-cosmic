import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { BAYS, BAYS_BY_FLOOR } from '../../data/bays';
import { getBayPosition } from '../../data/floors';
import { cameraTelemetry } from '../../store/useLibraryStore';
import {
  createGalaxyPointsMaterial,
  createGalacticDustLaneMaterial,
  createMilkyWayNebulaMaterial,
  createSingularityLensMaterial,
  createSolarCoronaMaterial,
  createSolarPhotosphereMaterial,
  createVolumetricBeamMaterial,
} from '../CosmicShaders';
import { FORMA_MODEL_PATHS, useEnhancedGLTF } from '../FormaAssets';
import { getProceduralPBRSuite } from '../pbrTextures';
import { VISUAL_TOKENS } from '../visualTokens';
import {
  ExtendedPBRSuite,
  FH,
  STONE_NORMAL_SCALE,
  buildCleanRingSlabGeometry,
  getLunarHeight,
} from './shared';

/**
 * 6F · Lunar Observatory (y = 5 * FH):
 * Sculpted multi-crater Lunar Mare regolith terrain directly below/around 6F,
 * basalt ejecta boulders, hero Forma Celestial Observatory dome & parabolic radio dish
 * framed cleanly in 6f_hero (+X,+Z), plus a distant sunlit crescent Earthrise.
 */
export const LunarObservatoryProps: React.FC = () => {
  const lunarGroupRef = useRef<THREE.Group>(null);
  const rocksRef = useRef<THREE.InstancedMesh>(null);
  const pbr = useMemo(() => getProceduralPBRSuite() as ExtendedPBRSuite, []);
  const lunarNormalScale = useMemo(() => new THREE.Vector2(0.68, 0.68), []);
  const observatoryModel = useEnhancedGLTF(FORMA_MODEL_PATHS.observatory);
  const rockCount = 54;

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
      const r = u * 2.6;
      const y = u * u * 1.15;
      dishPts.push(new THREE.Vector2(r, y));
    }
    const dGeo = new THREE.LatheGeometry(dishPts, 32);

    return { lunarTerrainGeo: tGeo, boulderGeo: bGeo, dishGeo: dGeo };
  }, []);

  useEffect(() => {
    const mesh = rocksRef.current;
    if (!mesh) return;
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
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame(() => {
    if (lunarGroupRef.current) {
      lunarGroupRef.current.visible =
        cameraTelemetry.altitudeY >= FH * 4.72 && cameraTelemetry.altitudeY < FH * 5.92;
    }
  });

  // Hero 1 (Observatory) & Hero 2 (Radio Dish) both framed clearly against open black lunar sky
  const obsA = 0.76;
  const obsX = Math.cos(obsA) * 23.0;
  const obsZ = Math.sin(obsA) * 23.0;
  const obsY = getLunarHeight(obsX, obsZ);

  const dishA = 0.44;
  const dishX = Math.cos(dishA) * 25.5;
  const dishZ = Math.sin(dishA) * 25.5;
  const dishY = getLunarHeight(dishX, dishZ);

  return (
    <group ref={lunarGroupRef} position={[0, FH * 5, 0]} visible={false}>
      {/* Sculpted Multi-Crater Lunar Regolith Horizon (dropped cleanly below 6F bookcase start) */}
      <mesh geometry={lunarTerrainGeo} position={[0, -0.75, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.lunarAlbedo}
          normalMap={pbr.basaltNormal ?? undefined}
          normalScale={lunarNormalScale}
          color="#D2CEC6"
          roughness={0.96}
          metalness={0.0}
        />
      </mesh>

      {/* Scattered Lunar Regolith Boulders Half-Buried Flush in Dust */}
      <instancedMesh ref={rocksRef} args={[boulderGeo, undefined, rockCount]} position={[0, -0.75, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.lunarAlbedo}
          normalMap={pbr.basaltNormal ?? undefined}
          normalScale={new THREE.Vector2(0.42, 0.42)}
          color="#9A9B9E"
          roughness={0.95}
          metalness={0.0}
        />
      </instancedMesh>

      {/* Hero 1: Forma Celestial Observatory Mounted on Raised Stepped Basalt Crater Plinth */}
      <group position={[obsX, obsY - 0.85, obsZ]} rotation={[0, -obsA + Math.PI * 0.65, 0]}>
        <mesh position={[0, 3.0, 0]} receiveShadow>
          <cylinderGeometry args={[2.55, 3.45, 6.2, 24]} />
          <meshStandardMaterial
            map={pbr.basaltAlbedo ?? pbr.lunarAlbedo}
            normalMap={pbr.basaltNormal ?? undefined}
            normalScale={lunarNormalScale}
            color="#A9A69E"
            roughness={0.94}
          />
        </mesh>
        <mesh position={[0, 6.1, 0]} receiveShadow>
          <cylinderGeometry args={[2.82, 2.6, 0.34, 24]} />
          <meshStandardMaterial
            color={VISUAL_TOKENS.colors.brushedBrass}
            roughnessMap={pbr.brassRoughness}
            roughness={0.32}
            metalness={0.85}
          />
        </mesh>
        <group position={[0, 6.27, 0]} scale={1.65}>
          <primitive object={observatoryModel} />
        </group>
      </group>

      {/* Hero 2: Precision Parabolic Deep-Space Radio Dish Monument */}
      <group position={[dishX, dishY - 0.85, dishZ]} rotation={[0, -dishA + 0.5, 0]}>
        <mesh position={[0, 2.9, 0]} receiveShadow>
          <cylinderGeometry args={[0.98, 1.48, 6.0, 20]} />
          <meshStandardMaterial
            map={pbr.travertineAlbedo}
            normalMap={pbr.travertineNormal ?? undefined}
            normalScale={STONE_NORMAL_SCALE}
            color="#CCC8BF"
            roughness={0.92}
          />
        </mesh>
        <mesh position={[0, 6.05, 0]}>
          <boxGeometry args={[0.78, 0.72, 0.78]} />
          <meshStandardMaterial
            color={VISUAL_TOKENS.colors.brushedBrass}
            roughnessMap={pbr.brassRoughness}
            roughness={0.3}
            metalness={0.86}
          />
        </mesh>
        <group position={[0, 6.55, 0]} rotation={[0.62, -0.45, 0]}>
          <mesh geometry={dishGeo}>
            <meshStandardMaterial
              color="#EAE6DD"
              roughness={0.58}
              metalness={0.38}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0, 1.15, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[2.6, 0.055, 10, 48]} />
            <meshStandardMaterial
              color={VISUAL_TOKENS.colors.brushedBrass}
              roughnessMap={pbr.brassRoughness}
              roughness={0.3}
              metalness={0.88}
            />
          </mesh>
          <mesh position={[0, 1.85, 0]}>
            <cylinderGeometry args={[0.04, 0.08, 1.65, 10]} />
            <meshStandardMaterial color="#3A3630" roughness={0.45} metalness={0.82} />
          </mesh>
          <mesh position={[0, 2.7, 0]}>
            <octahedronGeometry args={[0.2, 0]} />
            <meshStandardMaterial
              color={VISUAL_TOKENS.colors.brushedBrass}
              roughness={0.28}
              metalness={0.9}
            />
          </mesh>
        </group>
      </group>

      {/* Distant Sunlit Crescent Earthrise Hanging Above Lunar Horizon */}
      <group position={[Math.cos(0.95) * 48, 14.5, Math.sin(0.95) * 48]}>
        <mesh rotation={[0.25, 1.9, -0.22]}>
          <sphereGeometry args={[5.4, 40, 32]} />
          <meshStandardMaterial
            map={pbr.earthAlbedo}
            roughness={0.84}
            metalness={0.04}
          />
        </mesh>
      </group>
    </group>
  );
};

/**
 * 7F · Solar System Orrery (y = 6 * FH):
 * Granulated Golden-Amber Sun (sized to clear staircase/sightlines) + Corona halo,
 * Mechanical Brushed-Brass Orrery Gimbal Frame with degree ticks & articulated planet arms,
 * Framed Ringed Saturn with Cassini Division & Titan Moon off to the right vista.
 */
export const SolarOrreryProps: React.FC = () => {
  const pbr = useMemo(() => getProceduralPBRSuite() as ExtendedPBRSuite, []);
  const solarMat = useMemo(() => createSolarPhotosphereMaterial(), []);
  const coronaMat = useMemo(() => createSolarCoronaMaterial(), []);
  const brassNormalScale = useMemo(() => new THREE.Vector2(0.45, 0.45), []);
  const sharedBrassMat = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: VISUAL_TOKENS.colors.brushedBrass,
        normalMap: pbr.brassNormal,
        normalScale: brassNormalScale,
        roughnessMap: pbr.brassRoughness,
        roughness: 0.31,
        metalness: 0.88,
      }),
    [pbr, brassNormalScale]
  );
  const saturnRingGeo = useMemo(() => {
    const innerR = 5.6;
    const outerR = 12.2;
    const geo = new THREE.RingGeometry(innerR, outerR, 72, 1);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    // Match pbr.saturnRingMap centered circular bands (r=108..252 px on 512x512 canvas)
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
  const orreryGroupRef = useRef<THREE.Group>(null);
  const saturnGroupRef = useRef<THREE.Group>(null);
  const armillaryRef = useRef<THREE.Group>(null);
  const ticksRef = useRef<THREE.InstancedMesh>(null);
  const coronaRef = useRef<THREE.Mesh>(null);
  const innerArmRef = useRef<THREE.Group>(null);
  const outerArmRef = useRef<THREE.Group>(null);

  useEffect(() => {
    const mesh = ticksRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const count = 48;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      const major = i % 4 === 0;
      dummy.position.set(Math.cos(a) * 3.45, 0, Math.sin(a) * 3.45);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(major ? 0.24 : 0.12, major ? 0.08 : 0.04, 0.025);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((state, delta) => {
    const active =
      cameraTelemetry.altitudeY >= FH * 5.72 && cameraTelemetry.altitudeY < FH * 6.92;
    if (orreryGroupRef.current) {
      orreryGroupRef.current.visible = active;
    }
    if (!active) return;
    const t = state.clock.elapsedTime;
    const dt = Math.min(delta, 0.05);
    solarMat.uniforms.uTime.value = t;
    if (armillaryRef.current) {
      armillaryRef.current.rotation.y += dt * 0.08;
    }
    if (saturnGroupRef.current) {
      saturnGroupRef.current.rotation.y += dt * 0.08;
    }
    if (coronaRef.current) {
      coronaRef.current.lookAt(state.camera.position);
    }
    if (innerArmRef.current) {
      innerArmRef.current.rotation.y = t * 0.24 + 2.55;
    }
    if (outerArmRef.current) {
      outerArmRef.current.rotation.y = -t * 0.16 + 0.35;
    }
  });

  // Saturn framed cleanly to the upper-left/forward of 7f_hero without colliding behind Sun
  const satA = 0.62;
  const satPos: [number, number, number] = [Math.cos(satA) * 26.5, 8.6, Math.sin(satA) * 26.5];

  return (
    <group ref={orreryGroupRef} position={[0, FH * 6, 0]} visible={false}>
      {/* Compact Granulated Golden Sun + Restrained Soft Corona (does not blind central spiral) */}
      <group position={[0, 4.4, 0]}>
        <mesh>
          <sphereGeometry args={[1.08, 40, 36]} />
          <primitive object={solarMat} attach="material" />
        </mesh>
        <mesh ref={coronaRef}>
          <planeGeometry args={[5.8, 5.8]} />
          <primitive object={coronaMat} attach="material" />
        </mesh>

        {/* Precision Central Polar Spindle Axle */}
        <mesh>
          <cylinderGeometry args={[0.045, 0.045, 8.8, 12]} />
          <primitive object={sharedBrassMat} attach="material" />
        </mesh>

        {/* Graduated Mechanical Brass Equatorial Ring & Degree Ticks */}
        <group rotation={[0.08, 0, -0.05]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[3.45, 0.055, 12, 96]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <instancedMesh ref={ticksRef} args={[undefined, undefined, 48]}>
            <boxGeometry args={[1, 1, 1]} />
            <primitive object={sharedBrassMat} attach="material" />
          </instancedMesh>
        </group>

        {/* Rotating Brushed-Brass Gimbal Meridian Rings */}
        <group ref={armillaryRef}>
          <mesh rotation={[0.38, 0.25, 0.14]}>
            <torusGeometry args={[2.55, 0.042, 12, 72]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <mesh rotation={[-0.48, 0.72, 0.28]}>
            <torusGeometry args={[3.85, 0.028, 12, 72]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
        </group>

        {/* Articulated Inner Planet Cantilever Arm (stays strictly inside r=4.8m stairs!) */}
        <group ref={innerArmRef}>
          <mesh position={[1.45, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.022, 0.022, 2.9, 8]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <mesh position={[2.9, 0.18, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.36, 8]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <mesh position={[2.9, 0.42, 0]}>
            <sphereGeometry args={[0.34, 24, 24]} />
            <meshStandardMaterial
              map={pbr.travertineAlbedo}
              normalMap={pbr.travertineNormal ?? undefined}
              normalScale={STONE_NORMAL_SCALE}
              color="#D9C39E"
              roughness={0.86}
            />
          </mesh>
        </group>

        {/* Articulated Outer Planet Cantilever Arm (clears stair & bridge at r=3.95m) */}
        <group ref={outerArmRef}>
          <mesh position={[1.95, -0.35, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.022, 0.022, 3.9, 8]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <mesh position={[3.9, -0.05, 0]}>
            <cylinderGeometry args={[0.02, 0.02, 0.62, 8]} />
            <primitive object={sharedBrassMat} attach="material" />
          </mesh>
          <mesh position={[3.9, 0.32, 0]}>
            <sphereGeometry args={[0.48, 24, 24]} />
            <meshStandardMaterial
              map={pbr.lunarAlbedo}
              normalMap={pbr.basaltNormal ?? undefined}
              normalScale={new THREE.Vector2(0.28, 0.28)}
              color="#9BA8B4"
              roughness={0.82}
            />
          </mesh>
        </group>
      </group>

      {/* Hero Ringed Saturn Framed Clearly Beside the Sun + Orbiting Titan Moon */}
      <group ref={saturnGroupRef} position={satPos}>
        <mesh>
          <sphereGeometry args={[5.4, 48, 36]} />
          <meshStandardMaterial map={pbr.saturnAlbedo} roughness={0.84} metalness={0.02} />
        </mesh>
        <mesh geometry={saturnRingGeo} rotation={[Math.PI * 0.41, 0.28, 0.14]}>
          <meshStandardMaterial
            map={pbr.saturnRingMap}
            transparent
            roughness={0.85}
            side={THREE.DoubleSide}
            depthWrite={false}
          />
        </mesh>
        <mesh position={[9.4, 1.4, 2.2]}>
          <sphereGeometry args={[0.62, 20, 20]} />
          <meshStandardMaterial color="#D4BE98" roughness={0.88} />
        </mesh>
      </group>
    </group>
  );
};

/**
 * 8F · Milky Way Galaxy (y = 7 * FH):
 * Balanced 11,000-star logarithmic spiral galaxy + restrained champagne nebula ribbon +
 * Dark Cosmic Dust Lanes + Brushed-Brass Galactic Meridian Astrolabe in forward vista.
 */
export const MilkyWayGalaxyProps: React.FC = () => {
  const galaxyOuterRef = useRef<THREE.Group>(null);
  const galaxyGroupRef = useRef<THREE.Group>(null);
  const astrolabeRef = useRef<THREE.Group>(null);
  const pbr = useMemo(() => getProceduralPBRSuite() as ExtendedPBRSuite, []);
  const galaxyMat = useMemo(() => createGalaxyPointsMaterial(), []);
  const nebulaMat = useMemo(() => createMilkyWayNebulaMaterial(), []);
  const dustLaneMat = useMemo(() => createGalacticDustLaneMaterial(), []);

  const { positions, colors, sizes } = useMemo(() => {
    const count = 11000;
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
      const scatterX = Math.cos(i * 4.3) * Math.sin(i * 1.7) * spread;
      const scatterZ = Math.sin(i * 3.1) * Math.cos(i * 2.3) * spread;
      const vertical = Math.sin(i * 7.7) * (1.4 - frac * 0.8) * 0.85;

      pos[i * 3] = Math.cos(angle) * r + scatterX;
      pos[i * 3 + 1] = vertical;
      pos[i * 3 + 2] = Math.sin(angle) * r + scatterZ;

      if (frac < 0.25) {
        tmp.copy(cCore).lerp(cGold, frac / 0.25);
      } else {
        tmp.copy(cGold).lerp(cArm, (frac - 0.25) / 0.75);
      }
      col[i * 3] = tmp.r;
      col[i * 3 + 1] = tmp.g;
      col[i * 3 + 2] = tmp.b;

      // Drastically tighten star sizes to eliminate blown-out bokeh pancake glare
      sz[i] = 0.26 + (i % 7) * 0.085;
    }
    return { positions: pos, colors: col, sizes: sz };
  }, []);

  const constellationPts = useMemo(() => {
    const bays8F = BAYS_BY_FLOOR['8F'] ?? [];
    const pts = bays8F.map((b) => new THREE.Vector3(...getBayPosition(b)));
    if (pts.length >= 3) {
      return [pts[0], pts[1], pts[2], pts[0]];
    }
    return [];
  }, []);

  useFrame((_, delta) => {
    const active =
      cameraTelemetry.altitudeY >= FH * 6.72 && cameraTelemetry.altitudeY < FH * 7.92;
    if (galaxyOuterRef.current) {
      galaxyOuterRef.current.visible = active;
    }
    if (!active) return;
    const dt = Math.min(delta, 0.05);
    if (galaxyGroupRef.current) {
      galaxyGroupRef.current.rotation.y += dt * 0.024;
    }
    if (astrolabeRef.current) {
      astrolabeRef.current.rotation.z += dt * 0.035;
    }
  });

  // Position galactic eclipse astrolabe hero cleanly forward along 8f_hero (+X, +Z)
  const astroA = 1.18;
  const astroPos: [number, number, number] = [Math.cos(astroA) * 21.5, FH * 7 + 7.2, Math.sin(astroA) * 21.5];

  return (
    <group ref={galaxyOuterRef} visible={false}>
      <group
        ref={galaxyGroupRef}
        position={[0, FH * 7 + 5.0, 0]}
        rotation={[0.22, 0, -0.14]}
      >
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

        <mesh rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[2.2, 36]} />
          <meshBasicMaterial color="#F2DFBA" transparent opacity={0.14} depthWrite={false} blending={THREE.AdditiveBlending} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* Hero Galactic Eclipse Astrolabe Sculpture Framed Ahead of Spiral */}
      <group ref={astrolabeRef} position={astroPos} rotation={[0.12, -astroA + Math.PI * 0.5, 0]}>
        <mesh>
          <torusGeometry args={[3.4, 0.09, 16, 96]} />
          <meshStandardMaterial
            color="#F5EBDA"
            emissive="#E8C994"
            emissiveIntensity={1.15}
            roughness={0.32}
            metalness={0.45}
          />
        </mesh>
        <mesh rotation={[0, Math.PI * 0.25, 0]}>
          <torusGeometry args={[4.2, 0.036, 12, 96]} />
          <meshStandardMaterial
            color={VISUAL_TOKENS.colors.brushedBrass}
            roughnessMap={pbr.brassRoughness}
            roughness={0.3}
            metalness={0.88}
          />
        </mesh>
        <mesh rotation={[Math.PI * 0.35, -Math.PI * 0.18, 0]}>
          <torusGeometry args={[4.9, 0.022, 12, 96]} />
          <meshStandardMaterial
            color="#C9B38A"
            roughness={0.36}
            metalness={0.82}
          />
        </mesh>
        {/* Obsidian eclipse disk inside astrolabe rings */}
        <mesh>
          <circleGeometry args={[2.75, 48]} />
          <meshStandardMaterial color="#050609" roughness={0.95} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {constellationPts.length >= 2 && (
        <>
          <Line
            points={constellationPts}
            color="#EFE8D8"
            lineWidth={1.15}
            dashed
            dashSize={0.45}
            gapSize={0.28}
            transparent
            opacity={0.62}
          />
          {constellationPts.slice(0, 3).map((pt, idx) => (
            <mesh key={idx} position={pt}>
              <sphereGeometry args={[0.11, 12, 12]} />
              <meshBasicMaterial color="#FFF6E5" />
            </mesh>
          ))}
        </>
      )}
    </group>
  );
};

/**
 * 9F · Deep Space Singularity (y = 8 * FH):
 * Obsidian Event Horizon Shadow Core + Einstein Photon Ring + Accretion Lens Plane
 * inside central void, framed by 2 precision outer interferometer truss rings (r = 13.2m & 15.8m)
 * that never intersect specimen plinths or bridges.
 */
export const DeepSpaceSingularityProps: React.FC = () => {
  const singularityGroupRef = useRef<THREE.Group>(null);
  const pylonsRef = useRef<THREE.InstancedMesh>(null);
  const lensMat = useMemo(() => createSingularityLensMaterial(), []);
  const pbr = useMemo(() => getProceduralPBRSuite() as ExtendedPBRSuite, []);
  const brassNormalScale = useMemo(() => new THREE.Vector2(0.45, 0.45), []);

  useEffect(() => {
    const mesh = pylonsRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    const count = 16;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * 13.2, 0.0, Math.sin(a) * 13.2);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(1, i % 4 === 0 ? 1.55 : 0.9, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  useFrame((state) => {
    const showSingularity =
      cameraTelemetry.altitudeY >= FH * 7.72 && cameraTelemetry.altitudeY < FH * 8.88;
    if (singularityGroupRef.current) {
      singularityGroupRef.current.visible = showSingularity;
    }
    if (!showSingularity) return;
    lensMat.uniforms.uTime.value = state.clock.elapsedTime;
  });

  return (
    <group ref={singularityGroupRef} position={[0, FH * 8 + 5.4, 0]} visible={false}>
      {/* Central Event Horizon Void Core & Photon Ring (clears r=4.8m stairs cleanly) */}
      <mesh>
        <sphereGeometry args={[1.65, 36, 36]} />
        <meshStandardMaterial color="#030407" roughness={0.98} metalness={0.0} />
      </mesh>
      // Drop hard white torus ring across event horizon so soft shader accretion disk carries singularity cleanly
      <mesh rotation={[-Math.PI / 2 + 0.14, 0, 0]}>
        <planeGeometry args={[13.8, 13.8]} />
        <primitive object={lensMat} attach="material" />
      </mesh>

      {/* Precision Outer Gravitational Interferometer Truss Rings (r = 13.2m & 15.8m, ZERO plinth clipping) */}
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[13.2, 0.095, 14, 112]} />
        <meshStandardMaterial
          color={VISUAL_TOKENS.colors.brushedBrass}
          normalMap={pbr.brassNormal}
          normalScale={brassNormalScale}
          roughnessMap={pbr.brassRoughness}
          roughness={0.32}
          metalness={0.88}
        />
      </mesh>
      <mesh rotation={[Math.PI / 2 - 0.08, 0.22, 0]}>
        <torusGeometry args={[15.8, 0.055, 12, 112]} />
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E5DED0"
          roughness={0.88}
        />
      </mesh>
      {/* 16 Instanced Travertine & Brass Optical Prism Node Collars */}
      <instancedMesh ref={pylonsRef} args={[undefined, undefined, 16]}>
        <boxGeometry args={[0.38, 0.92, 0.34]} />
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#DFD7C8"
          roughness={0.9}
        />
      </instancedMesh>
    </group>
  );
};

/**
 * 10F · Heaven Sanctuary (y = 9 * FH):
 * Monumental Forma Pantheon Rotunda (.glb) with controlled sunlight & gentle oculus shafts,
 * plus 27 sculpted honed-travertine lecterns bearing dark-stone cradles and codices.
 */
export const HeavenSanctuaryDome: React.FC<{
  sanctuaryY: number;
  calibratedBayIds: Set<string>;
  onOpenSanctuary: () => void;
}> = ({ sanctuaryY, calibratedBayIds, onOpenSanctuary }) => {
  const sanctuaryGroupRef = useRef<THREE.Group>(null);
  const instBaseWedgeRef = useRef<THREE.InstancedMesh>(null);
  const instCradleRef = useRef<THREE.InstancedMesh>(null);
  const instCodexCoverRef = useRef<THREE.InstancedMesh>(null);
  const instCodexPagesRef = useRef<THREE.InstancedMesh>(null);
  const instBrassTrimRef = useRef<THREE.InstancedMesh>(null);
  const instContactAoRef = useRef<THREE.InstancedMesh>(null);
  const instArchRef = useRef<THREE.InstancedMesh>(null);
  const instMullionRef = useRef<THREE.InstancedMesh>(null);
  const instExtColsRef = useRef<THREE.InstancedMesh>(null);
  const instBalShoesRef = useRef<THREE.InstancedMesh>(null);
  const instCoffersRef = useRef<THREE.InstancedMesh>(null);
  const domeModel = useEnhancedGLTF(FORMA_MODEL_PATHS.sanctuaryDome);
  const pbr = useMemo(() => getProceduralPBRSuite() as ExtendedPBRSuite, []);
  const wedgeNormalScale = useMemo(() => new THREE.Vector2(0.42, 0.42), []);
  const coneMatOuter = useMemo(() => createVolumetricBeamMaterial('#FFF9EC', 0.082, 2.5), []);
  const coneMatInner = useMemo(() => createVolumetricBeamMaterial('#FFFFFF', 0.11, 2.2), []);
  const windowSkyShaderArgs = useMemo(
    () => ({
      uniforms: {
        uBottom: { value: new THREE.Color('#FFF8EC') },
        uMid: { value: new THREE.Color('#F5F4F0') },
        uTop: { value: new THREE.Color('#E8EFF6') },
      },
      vertexShader: /* glsl */ `
        varying float vY;
        varying float vU;
        void main() {
          vY = uv.y;
          vU = uv.x;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uBottom;
        uniform vec3 uMid;
        uniform vec3 uTop;
        varying float vY;
        varying float vU;
        float wHash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
        }
        float wNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(wHash(i), wHash(i + vec2(1.0, 0.0)), u.x),
            mix(wHash(i + vec2(0.0, 1.0)), wHash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }
        float fbmSky(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          for (int i = 0; i < 4; i++) {
            v += a * wNoise(p);
            p = p * 2.04 + vec2(3.7, 1.9);
            a *= 0.5;
          }
          return v;
        }
        void main() {
          float az = vU * 6.2831853;
          vec2 cylP = vec2(cos(az) * 3.1, sin(az) * 3.1);

          // Serene vertical zenith sky gradient + warm golden sunlit horizon haze
          vec3 lower = mix(uBottom, uMid, smoothstep(0.02, 0.42, vY));
          vec3 col = mix(lower, uTop, smoothstep(0.42, 0.96, vY));

          float sunGlow = pow(max(0.0, cos(az - 0.72)), 3.0) * (1.0 - smoothstep(0.05, 0.65, vY));
          col = mix(col, vec3(1.0, 0.91, 0.76), sunGlow * 0.48);

          // Multi-layered soft luminous cumulus & high cirrus cloud banks
          float bankA = fbmSky(cylP * 1.15 + vec2(vY * 2.2, vY * 4.5));
          float bankB = fbmSky(cylP * 2.35 + vec2(4.2, vY * 8.0));
          float cloudMask = smoothstep(0.44, 0.78, bankA * 0.7 + bankB * 0.3)
            * smoothstep(0.14, 0.34, vY) * (1.0 - smoothstep(0.72, 0.96, vY));
          float cloudCrest = smoothstep(0.50, 0.85, bankB) * smoothstep(0.24, 0.68, vY);

          vec3 cloudShadow = vec3(0.91, 0.93, 0.95);
          vec3 cloudLit = vec3(1.0, 0.99, 0.97);
          vec3 cloudCol = mix(cloudShadow, cloudLit, clamp(cloudCrest * 0.85 + 0.35, 0.0, 1.0));
          col = mix(col, cloudCol, cloudMask * 0.65);

          // Subtle luminous sanctuary veil
          float horizonHaze = (1.0 - smoothstep(0.0, 0.36, vY));
          col = mix(col, vec3(0.99, 0.97, 0.94), horizonHaze * 0.38);

          gl_FragColor = vec4(col, 1.0);
        }
      `,
      side: THREE.BackSide,
      fog: false,
    }),
    []
  );
  const spotTarget = useMemo(() => new THREE.Object3D(), []);
  const slopeAngle = useMemo(() => Math.atan2(0.15, 0.33), []);

  useFrame(() => {
    if (sanctuaryGroupRef.current) {
      sanctuaryGroupRef.current.visible = cameraTelemetry.altitudeY >= FH * 8.72;
    }
  });

  const {
    coverWingGeo,
    openPagesGeo,
    centralPageStackGeo,
    centralFannedStepGeo,
    bookmarkRibbonGeo,
    floorJointGeo,
    instBaseWedgeGeo,
    instCradleGeo,
    instCodexCoverGeo,
    instCodexPagesGeo,
    instBrassTrimGeo,
    instContactAoGeo,
    archSurroundGeo,
    windowMullionGeo,
    extEntablatureGeo,
    extVerandaGeo,
    cofferFrameGeo,
  } = useMemo(() => {
    const baseShape = new THREE.Shape();
    const bw = 0.195;
    const bd = 0.255;
    baseShape.moveTo(-bw, -bd);
    baseShape.lineTo(bw, -bd);
    baseShape.lineTo(bw, bd);
    baseShape.lineTo(-bw, bd);
    baseShape.closePath();
    const bGeo = new THREE.ExtrudeGeometry(baseShape, {
      depth: 0.02,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    bGeo.rotateX(Math.PI / 2);
    bGeo.translate(0, 0.024, 0);

    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-0.17, 0.026);
    wedgeShape.lineTo(0.13, 0.026);
    wedgeShape.lineTo(0.13, 0.065);
    wedgeShape.lineTo(0.16, 0.065);
    wedgeShape.lineTo(0.16, 0.198);
    wedgeShape.lineTo(-0.17, 0.048);
    wedgeShape.closePath();
    const wGeo = new THREE.ExtrudeGeometry(wedgeShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.004,
      bevelSegments: 2,
    });
    wGeo.translate(0, 0, -0.22);

    const crShape = new THREE.Shape();
    crShape.moveTo(-0.152, -0.214);
    crShape.lineTo(0.152, -0.214);
    crShape.lineTo(0.152, 0.214);
    crShape.lineTo(-0.152, 0.214);
    crShape.closePath();
    const crGeo = new THREE.ExtrudeGeometry(crShape, {
      depth: 0.008,
      bevelEnabled: true,
      bevelThickness: 0.002,
      bevelSize: 0.002,
      bevelSegments: 2,
    });
    crGeo.rotateX(Math.PI / 2);
    crGeo.translate(0, 0.01, 0);

    const wingShape = new THREE.Shape();
    wingShape.moveTo(-0.142, -0.104);
    wingShape.lineTo(0.142, -0.104);
    wingShape.lineTo(0.142, 0.104);
    wingShape.lineTo(-0.142, 0.104);
    wingShape.closePath();
    const cWingGeo = new THREE.ExtrudeGeometry(wingShape, {
      depth: 0.01,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    cWingGeo.rotateX(Math.PI / 2);
    cWingGeo.translate(0, 0.0125, 0);

    const pShape = new THREE.Shape();
    const halfSpread = 0.194;
    pShape.moveTo(-halfSpread, 0.011);
    pShape.lineTo(0, 0.002);
    pShape.lineTo(halfSpread, 0.011);
    pShape.lineTo(halfSpread - 0.005, 0.030);
    const steps = 18;
    for (let s = 1; s < steps; s++) {
      const u = 1 - s / steps;
      const z = u * (halfSpread - 0.005);
      const archY = 0.019 + 0.032 * Math.sin(u * Math.PI * 0.86) + 0.009 * u;
      pShape.lineTo(z, archY);
    }
    pShape.lineTo(0, 0.017);
    for (let s = 1; s < steps; s++) {
      const u = s / steps;
      const z = -u * (halfSpread - 0.005);
      const archY = 0.019 + 0.032 * Math.sin(u * Math.PI * 0.86) + 0.009 * u;
      pShape.lineTo(z, archY);
    }
    pShape.lineTo(-halfSpread + 0.005, 0.030);
    pShape.closePath();

    const pGeo = new THREE.ExtrudeGeometry(pShape, {
      depth: 0.252,
      bevelEnabled: true,
      bevelThickness: 0.0022,
      bevelSize: 0.0022,
      bevelSegments: 2,
    });
    pGeo.rotateY(Math.PI / 2);
    pGeo.translate(-0.126, 0, 0);
    const pPos = pGeo.attributes.position;
    const pUv = pGeo.attributes.uv;
    for (let i = 0; i < pPos.count; i++) {
      const px = pPos.getX(i);
      const pz = pPos.getZ(i);
      pUv.setXY(i, pz / (halfSpread * 2) + 0.5, px / 0.256 + 0.5);
    }
    pUv.needsUpdate = true;
    pGeo.computeVertexNormals();

    // Thick arched beveled page-stack deck + fanned stepped gilt-edge leaf layers for central codex
    const stackShape = new THREE.Shape();
    const stackSpread = 0.198;
    stackShape.moveTo(-stackSpread, 0.008);
    stackShape.lineTo(0, 0.0);
    stackShape.lineTo(stackSpread, 0.008);
    stackShape.lineTo(stackSpread - 0.004, 0.025);
    for (let s = 1; s < steps; s++) {
      const u = 1 - s / steps;
      const z = u * (stackSpread - 0.004);
      const archY = 0.016 + 0.026 * Math.sin(u * Math.PI * 0.86) + 0.007 * u;
      stackShape.lineTo(z, archY);
    }
    stackShape.lineTo(0, 0.013);
    for (let s = 1; s < steps; s++) {
      const u = s / steps;
      const z = -u * (stackSpread - 0.004);
      const archY = 0.016 + 0.026 * Math.sin(u * Math.PI * 0.86) + 0.007 * u;
      stackShape.lineTo(z, archY);
    }
    stackShape.lineTo(-stackSpread + 0.004, 0.025);
    stackShape.closePath();

    const cStackGeo = new THREE.ExtrudeGeometry(stackShape, {
      depth: 0.258,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    cStackGeo.rotateY(Math.PI / 2);
    cStackGeo.translate(-0.129, 0, 0);
    cStackGeo.computeVertexNormals();

    const fannedShape = new THREE.Shape();
    const fanSpread = 0.203;
    fannedShape.moveTo(-fanSpread, 0.005);
    fannedShape.lineTo(0, -0.002);
    fannedShape.lineTo(fanSpread, 0.005);
    fannedShape.lineTo(fanSpread - 0.006, 0.017);
    for (let s = 1; s < 14; s++) {
      const u = 1 - s / 14;
      const z = u * (fanSpread - 0.006);
      const archY = 0.010 + 0.019 * Math.sin(u * Math.PI * 0.88) + 0.004 * u;
      fannedShape.lineTo(z, archY);
    }
    fannedShape.lineTo(0, 0.009);
    for (let s = 1; s < 14; s++) {
      const u = s / 14;
      const z = -u * (fanSpread - 0.006);
      const archY = 0.010 + 0.019 * Math.sin(u * Math.PI * 0.88) + 0.004 * u;
      fannedShape.lineTo(z, archY);
    }
    fannedShape.lineTo(-fanSpread + 0.006, 0.017);
    fannedShape.closePath();

    const cFannedGeo = new THREE.ExtrudeGeometry(fannedShape, {
      depth: 0.264,
      bevelEnabled: true,
      bevelThickness: 0.0018,
      bevelSize: 0.0018,
      bevelSegments: 2,
    });
    cFannedGeo.rotateY(Math.PI / 2);
    cFannedGeo.translate(-0.132, 0, 0);
    cFannedGeo.computeVertexNormals();

    // Draped crimson silk bookmark ribbon curling down the front lip (local -X facing camera)
    const ribbonPts: Array<[number, number]> = [
      [0.055, 0.0345],
      [-0.02, 0.0345],
      [-0.095, 0.0345],
      [-0.134, 0.033],
      [-0.144, 0.020],
      [-0.148, -0.006],
      [-0.144, -0.036],
      [-0.151, -0.066],
      [-0.147, -0.092],
    ];
    const rPos: number[] = [];
    const rIdx: number[] = [];
    const halfW = 0.0105;
    for (let i = 0; i < ribbonPts.length; i++) {
      const [rx, ry] = ribbonPts[i];
      const swayZ = Math.sin(i * 0.55) * 0.0025;
      const w = i === ribbonPts.length - 1 ? halfW * 0.92 : halfW;
      rPos.push(rx, ry, swayZ - w, rx, ry, swayZ + w);
    }
    // Swallowtail V-notch tip
    const lastPt = ribbonPts[ribbonPts.length - 1];
    const tipBase = rPos.length / 3;
    rPos.push(
      lastPt[0] + 0.002, lastPt[1] - 0.011, -halfW * 0.92,
      lastPt[0] + 0.001, lastPt[1] - 0.002, 0,
      lastPt[0] + 0.002, lastPt[1] - 0.011, halfW * 0.92
    );
    for (let i = 0; i < ribbonPts.length - 1; i++) {
      const a = i * 2;
      rIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const lastRow = (ribbonPts.length - 1) * 2;
    rIdx.push(lastRow, tipBase, tipBase + 1, lastRow, tipBase + 1, lastRow + 1, lastRow + 1, tipBase + 1, tipBase + 2);
    const bRibbonGeo = new THREE.BufferGeometry();
    bRibbonGeo.setAttribute('position', new THREE.Float32BufferAttribute(rPos, 3));
    bRibbonGeo.setIndex(rIdx);
    bRibbonGeo.computeVertexNormals();

    const fShape = new THREE.Shape();
    fShape.moveTo(-0.136, -0.17);
    fShape.lineTo(0.136, -0.17);
    fShape.lineTo(0.136, 0.17);
    fShape.lineTo(-0.136, 0.17);
    fShape.closePath();
    const fGeo = new THREE.ExtrudeGeometry(fShape, {
      depth: 0.01,
      bevelEnabled: true,
      bevelThickness: 0.0025,
      bevelSize: 0.0025,
      bevelSegments: 2,
    });
    fGeo.rotateX(Math.PI / 2);
    fGeo.translate(0, 0.0125, 0);

    const lpShape = new THREE.Shape();
    lpShape.moveTo(-0.122, -0.156);
    lpShape.lineTo(0.122, -0.156);
    lpShape.lineTo(0.122, 0.156);
    lpShape.quadraticCurveTo(0.0, 0.144, -0.122, 0.156);
    lpShape.closePath();
    const lpGeo = new THREE.ExtrudeGeometry(lpShape, {
      depth: 0.022,
      bevelEnabled: true,
      bevelThickness: 0.001,
      bevelSize: 0.001,
      bevelSegments: 2,
    });
    lpGeo.rotateX(Math.PI / 2);
    lpGeo.translate(0, 0.024, 0);

    const fjPts: number[] = [];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      fjPts.push(
        Math.cos(a) * 2.26, 0.424, Math.sin(a) * 2.26,
        Math.cos(a) * 10.35, 0.424, Math.sin(a) * 10.35
      );
    }
    const fSegs = 96;
    for (const fr of [3.8, 4.9, 6.8, 8.6]) {
      for (let i = 0; i < fSegs; i++) {
        const a0 = (i / fSegs) * Math.PI * 2;
        const a1 = ((i + 1) / fSegs) * Math.PI * 2;
        fjPts.push(
          Math.cos(a0) * fr, 0.424, Math.sin(a0) * fr,
          Math.cos(a1) * fr, 0.424, Math.sin(a1) * fr
        );
      }
    }
    const fjGeo = new THREE.BufferGeometry();
    fjGeo.setAttribute('position', new THREE.Float32BufferAttribute(fjPts, 3));

    const cleanNonIdx = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);
    const mCradle = new THREE.Matrix4()
      .makeTranslation(-0.005, 0.127, 0)
      .multiply(new THREE.Matrix4().makeRotationZ(slopeAngle));
    const mCodex = new THREE.Matrix4()
      .copy(mCradle)
      .multiply(new THREE.Matrix4().makeTranslation(0.004, 0.012, 0));

    const bwGeo = mergeGeometries([cleanNonIdx(bGeo.clone()), cleanNonIdx(wGeo.clone())])!;
    const crInstGeo = cleanNonIdx(crGeo.clone().translate(0.004, 0, 0).applyMatrix4(mCradle));

    const spineCyl = new THREE.CylinderGeometry(0.027, 0.027, 0.276, 12);
    spineCyl.rotateZ(Math.PI / 2);
    spineCyl.translate(0, 0.027, -0.168);
    const ccBot = cleanNonIdx(fGeo.clone()).applyMatrix4(mCodex);
    const ccTop = cleanNonIdx(fGeo.clone().translate(0, 0.039, 0)).applyMatrix4(mCodex);
    const ccSp = cleanNonIdx(spineCyl).applyMatrix4(mCodex);
    const ccGeo = mergeGeometries([ccBot, ccTop, ccSp])!;

    const lpInstGeo = cleanNonIdx(lpGeo.clone().translate(0, 0.015, 0.002)).applyMatrix4(mCodex);

    const brassParts: THREE.BufferGeometry[] = [];
    brassParts.push(cleanNonIdx(new THREE.BoxGeometry(0.01, 0.014, 0.36).translate(0.167, 0.132, 0)));
    brassParts.push(cleanNonIdx(new THREE.BoxGeometry(0.014, 0.022, 0.44).translate(-0.157, 0.016, 0)).applyMatrix4(mCradle));
    for (const rx of [-0.104, -0.035, 0.035, 0.104]) {
      const hub = new THREE.CylinderGeometry(0.035, 0.035, 0.014, 12);
      hub.rotateZ(Math.PI / 2);
      hub.translate(rx, 0.027, -0.168);
      brassParts.push(cleanNonIdx(hub).applyMatrix4(mCodex));
    }
    for (const cp of [
      [-0.118, 0.058, -0.152],
      [0.118, 0.058, -0.152],
      [-0.118, 0.058, 0.152],
      [0.118, 0.058, 0.152],
    ]) {
      brassParts.push(cleanNonIdx(new THREE.BoxGeometry(0.032, 0.008, 0.032).translate(cp[0], cp[1], cp[2])).applyMatrix4(mCodex));
    }
    for (const cx of [-0.072, 0.072]) {
      brassParts.push(cleanNonIdx(new THREE.BoxGeometry(0.026, 0.058, 0.012).translate(cx, 0.027, 0.174)).applyMatrix4(mCodex));
    }
    brassParts.push(cleanNonIdx(new THREE.CylinderGeometry(0.032, 0.036, 0.008, 14).translate(0, 0.058, 0.004)).applyMatrix4(mCodex));
    const brInstGeo = mergeGeometries(brassParts)!;
    const aoInstGeo = new THREE.CylinderGeometry(0.31, 0.35, 0.005, 24);

    // Smooth 32-segment beveled arch-window casing matching drum window bays (width=1.28m, springline=1.56m, archR=0.64m)
    const archOuter = new THREE.Shape();
    archOuter.moveTo(-0.78, 0.0);
    archOuter.lineTo(0.78, 0.0);
    archOuter.lineTo(0.78, 1.56);
    archOuter.absarc(0, 1.56, 0.78, 0, Math.PI, false);
    archOuter.lineTo(-0.78, 0.0);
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
      curveSegments: 32,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.02,
      bevelSegments: 2,
    });
    aSurroundGeo.translate(0, 0, -0.11);

    // Slender 0.024m dark-bronze window transom & vertical mullion bars inside arched window bays
    const mParts: THREE.BufferGeometry[] = [];
    mParts.push(cleanNonIdx(new THREE.BoxGeometry(0.024, 2.18, 0.026).translate(0, 1.11, 0)));
    const sideH = 1.56 + Math.sqrt(0.64 * 0.64 - 0.32 * 0.32) - 0.02;
    for (const mx of [-0.32, 0.32]) {
      mParts.push(cleanNonIdx(new THREE.BoxGeometry(0.022, sideH, 0.024).translate(mx, 0.02 + sideH * 0.5, 0)));
    }
    mParts.push(cleanNonIdx(new THREE.BoxGeometry(1.28, 0.026, 0.028).translate(0, 1.56, 0)));
    mParts.push(cleanNonIdx(new THREE.BoxGeometry(1.28, 0.022, 0.024).translate(0, 0.80, 0)));
    for (const sgn of [-1, 1]) {
      const spoke = new THREE.BoxGeometry(0.02, 0.63, 0.022);
      spoke.translate(0, 0.315, 0);
      spoke.rotateZ((sgn * Math.PI) / 4);
      spoke.translate(0, 1.56, 0);
      mParts.push(cleanNonIdx(spoke));
    }
    const archRimOuter = new THREE.Shape();
    archRimOuter.absarc(0, 1.56, 0.648, 0, Math.PI, false);
    archRimOuter.absarc(0, 1.56, 0.624, Math.PI, 0, true);
    archRimOuter.closePath();
    const archRimGeo = new THREE.ExtrudeGeometry(archRimOuter, {
      depth: 0.026,
      curveSegments: 24,
      bevelEnabled: false,
    });
    archRimGeo.translate(0, 0, -0.013);
    mParts.push(cleanNonIdx(archRimGeo));
    const wMullionGeo = mergeGeometries(mParts)!;

    const eEntablatureGeo = buildCleanRingSlabGeometry(10.85, 11.75, 0.42, 0.04, 0, Math.PI * 2, 64, 0.14);
    const eVerandaGeo = buildCleanRingSlabGeometry(10.45, 12.15, 0.38, 0.03, 0, Math.PI * 2, 64, 0.12);

    // Two-tier stepped recessed Pantheon coffer frame cassettes with baked vertex-color recess shading (1 draw call, zero dome clipping)
    const paintGeo = (g: THREE.BufferGeometry, hex: string) => {
      const ni = cleanNonIdx(g);
      const col = new THREE.Color(hex);
      const count = ni.attributes.position.count;
      const arr = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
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
    const outerRimGeo = new THREE.ExtrudeGeometry(cofOuter, {
      depth: 0.056,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.016,
      bevelSegments: 2,
    });
    outerRimGeo.translate(0, 0, -0.028);

    const cofInner = new THREE.Shape();
    cofInner.moveTo(-0.67, -0.39);
    cofInner.lineTo(0.67, -0.39);
    cofInner.lineTo(0.67, 0.39);
    cofInner.lineTo(-0.67, 0.39);
    cofInner.closePath();
    const cofInnerHole = new THREE.Path();
    cofInnerHole.moveTo(-0.50, -0.25);
    cofInnerHole.lineTo(-0.50, 0.25);
    cofInnerHole.lineTo(0.50, 0.25);
    cofInnerHole.lineTo(0.50, -0.25);
    cofInnerHole.closePath();
    cofInner.holes.push(cofInnerHole);
    const innerStepGeo = new THREE.ExtrudeGeometry(cofInner, {
      depth: 0.028,
      bevelEnabled: true,
      bevelThickness: 0.008,
      bevelSize: 0.01,
      bevelSegments: 1,
    });
    innerStepGeo.translate(0, 0, -0.024);

    // Subtle shaded inner recess backing plate tucked flush inside z bounds (never clips dome shell)
    const recessBackGeo = new THREE.BoxGeometry(1.06, 0.54, 0.01);
    recessBackGeo.translate(0, 0, -0.02);

    const cFrameGeo = mergeGeometries([
      paintGeo(outerRimGeo, '#F4F0E8'),
      paintGeo(innerStepGeo, '#D3CBBC'),
      paintGeo(recessBackGeo, '#BBB2A1'),
    ])!;
    outerRimGeo.dispose();
    innerStepGeo.dispose();
    recessBackGeo.dispose();

    return {
      coverWingGeo: cWingGeo,
      openPagesGeo: pGeo,
      centralPageStackGeo: cStackGeo,
      centralFannedStepGeo: cFannedGeo,
      bookmarkRibbonGeo: bRibbonGeo,
      floorJointGeo: fjGeo,
      instBaseWedgeGeo: bwGeo,
      instCradleGeo: crInstGeo,
      instCodexCoverGeo: ccGeo,
      instCodexPagesGeo: lpInstGeo,
      instBrassTrimGeo: brInstGeo,
      instContactAoGeo: aoInstGeo,
      archSurroundGeo: aSurroundGeo,
      windowMullionGeo: wMullionGeo,
      extEntablatureGeo: eEntablatureGeo,
      extVerandaGeo: eVerandaGeo,
      cofferFrameGeo: cFrameGeo,
    };
  }, [slopeAngle]);

  useEffect(() => {
    const bw = instBaseWedgeRef.current;
    const cr = instCradleRef.current;
    const cc = instCodexCoverRef.current;
    const cp = instCodexPagesRef.current;
    const bt = instBrassTrimRef.current;
    const ao = instContactAoRef.current;
    if (!bw || !cr || !cc || !cp || !bt || !ao) return;

    const palette = [
      new THREE.Color('#B8AF9E'),
      new THREE.Color('#9A8E7A'),
      new THREE.Color('#7D887E'),
      new THREE.Color('#8B7A6E'),
      new THREE.Color('#C7BBA5'),
    ];
    const dummy = new THREE.Object3D();
    const aoDummy = new THREE.Object3D();
    let idx = 0;
    let aoIdx = 0;

    for (const bay of BAYS) {
      const angle = (bay.sanctuarySlotIndex / 27) * Math.PI * 2;
      const slotR = 5.8;
      const px = Math.cos(angle) * slotR;
      const pz = -Math.sin(angle) * slotR;

      aoDummy.position.set(px, 0.423, pz);
      aoDummy.rotation.set(0, 0, 0);
      aoDummy.updateMatrix();
      ao.setMatrixAt(aoIdx++, aoDummy.matrix);

      if (calibratedBayIds.has(bay.id)) continue;

      dummy.position.set(px, 1.12, pz);
      dummy.rotation.set(0, angle, 0);
      dummy.updateMatrix();

      bw.setMatrixAt(idx, dummy.matrix);
      cr.setMatrixAt(idx, dummy.matrix);
      cc.setMatrixAt(idx, dummy.matrix);
      cc.setColorAt(idx, palette[idx % palette.length]);
      cp.setMatrixAt(idx, dummy.matrix);
      bt.setMatrixAt(idx, dummy.matrix);
      idx++;
    }

    for (const m of [bw, cr, cc, cp, bt]) {
      m.count = idx;
      m.instanceMatrix.needsUpdate = true;
    }
    if (cc.instanceColor) cc.instanceColor.needsUpdate = true;
    ao.count = aoIdx;
    ao.instanceMatrix.needsUpdate = true;

    if (instArchRef.current) {
      const archDummy = new THREE.Object3D();
      for (let i = 0; i < 16; i++) {
        const ang = ((i + 0.5) / 16) * Math.PI * 2;
        const r = 9.86;
        const ax = Math.cos(ang) * r;
        const az = Math.sin(ang) * r;
        archDummy.position.set(ax, 1.63, az);
        archDummy.rotation.set(0, Math.atan2(-ax, -az), 0);
        archDummy.scale.set(1, 1, 1);
        archDummy.updateMatrix();
        instArchRef.current.setMatrixAt(i, archDummy.matrix);
      }
      instArchRef.current.instanceMatrix.needsUpdate = true;
    }

    if (instMullionRef.current) {
      const mDummy = new THREE.Object3D();
      for (let i = 0; i < 16; i++) {
        const ang = ((i + 0.5) / 16) * Math.PI * 2;
        const r = 10.05;
        const mx = Math.cos(ang) * r;
        const mz = Math.sin(ang) * r;
        mDummy.position.set(mx, 1.63, mz);
        mDummy.rotation.set(0, Math.atan2(-mx, -mz), 0);
        mDummy.scale.set(1, 1, 1);
        mDummy.updateMatrix();
        instMullionRef.current.setMatrixAt(i, mDummy.matrix);
      }
      instMullionRef.current.instanceMatrix.needsUpdate = true;
    }

    if (instExtColsRef.current) {
      const colDummy = new THREE.Object3D();
      for (let i = 0; i < 16; i++) {
        const ang = (i / 16) * Math.PI * 2;
        colDummy.position.set(Math.cos(ang) * 11.25, 2.75, Math.sin(ang) * 11.25);
        colDummy.rotation.set(0, -ang, 0);
        colDummy.scale.set(1, 1, 1);
        colDummy.updateMatrix();
        instExtColsRef.current.setMatrixAt(i, colDummy.matrix);
      }
      instExtColsRef.current.instanceMatrix.needsUpdate = true;
    }

    if (instBalShoesRef.current) {
      const shoeDummy = new THREE.Object3D();
      for (let i = 0; i < 32; i++) {
        const ang = (i / 32) * Math.PI * 2;
        shoeDummy.position.set(Math.cos(ang) * 7.05, 0.92, Math.sin(ang) * 7.05);
        shoeDummy.rotation.set(0, -ang, 0);
        shoeDummy.scale.set(1, 1, 1);
        shoeDummy.updateMatrix();
        instBalShoesRef.current.setMatrixAt(i, shoeDummy.matrix);
      }
      instBalShoesRef.current.instanceMatrix.needsUpdate = true;
    }

    if (instCoffersRef.current) {
      const cDummy = new THREE.Object3D();
      // Strictly centered inside all 4 vertical bays: 3 bays between dome_coffer_rings + 4th top row under white-gold oculus
      const tiers = [
        { r: 9.64, y: 6.13, tilt: 0.24, sx: 1.78, sy: 0.52 },
        { r: 9.02, y: 7.05, tilt: 0.44, sx: 1.62, sy: 0.58 },
        { r: 7.95, y: 7.96, tilt: 0.64, sx: 1.40, sy: 0.62 },
        { r: 5.36, y: 8.78, tilt: 0.78, sx: 0.90, sy: 0.50 },
      ];
      let cIdx = 0;
      const bays = 16;
      const up = new THREE.Vector3(0, 1, 0);
      for (const tier of tiers) {
        for (let i = 0; i < bays; i++) {
          const ang = ((i + 0.5) / bays) * Math.PI * 2;
          const cx = Math.cos(ang) * tier.r;
          const cz = Math.sin(ang) * tier.r;
          cDummy.position.set(cx, tier.y, cz);
          const dir = new THREE.Vector3(-Math.cos(ang) * Math.cos(tier.tilt), -Math.sin(tier.tilt), -Math.sin(ang) * Math.cos(tier.tilt)).normalize();
          cDummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
          // Align horizontal edges tangent to circular dome ring
          const tangent = new THREE.Vector3(-Math.sin(ang), 0, Math.cos(ang)).normalize();
          const localUp = new THREE.Vector3().crossVectors(dir, tangent).normalize();
          const m = new THREE.Matrix4().makeBasis(tangent, localUp, dir);
          cDummy.quaternion.setFromRotationMatrix(m);
          if (localUp.y < 0) cDummy.rotateZ(Math.PI);
          void up;
          cDummy.scale.set(tier.sx, tier.sy, 1);
          cDummy.updateMatrix();
          instCoffersRef.current.setMatrixAt(cIdx++, cDummy.matrix);
        }
      }
      instCoffersRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [calibratedBayIds]);

  return (
    <group ref={sanctuaryGroupRef} position={[0, sanctuaryY, 0]} visible={false}>
      {/* Direct Sunlight Streaming Through Open Oculus for Crisp Floor & Pedestal Shadows */}
      <primitive object={spotTarget} position={[0, 0.42, 0]} />
      <spotLight
        position={[0.65, 10.6, 0.50]}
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
        shadow-radius={4.0}
        color="#FFEED6"
      />
      <pointLight position={[0, 2.0, 0]} intensity={4.2} distance={26} decay={1.4} color="#FFF5E4" />
      <pointLight position={[0, 8.2, 0]} intensity={0.55} distance={24} decay={1.6} color="#FFF8EE" />

      <group
        onClick={(e) => {
          e.stopPropagation();
          onOpenSanctuary();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'default';
        }}
      >
        <primitive object={domeModel} />
      </group>

      {/* Single Seamless Vertical Gradient Sky Backdrop Behind 16 Arched Drum Windows */}
      <mesh position={[0, 3.2, 0]}>
        <cylinderGeometry args={[12.5, 12.5, 6.2, 64, 1, true]} />
        <shaderMaterial args={[windowSkyShaderArgs]} />
      </mesh>

      <lineSegments geometry={floorJointGeo}>
        <lineBasicMaterial color="#B4AA98" transparent opacity={0.48} />
      </lineSegments>
      <mesh position={[0, 0.423, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[2.22, 2.38, 64]} />
        <meshStandardMaterial color="#C2B9A8" roughness={0.96} />
      </mesh>

      {/* Central Master Open Codex Resting Flush on Walnut-Oak Lectern */}
      <group position={[0, 1.49, 0.01]} rotation={[0, Math.PI / 2, 0]}>
        <group rotation={[0, 0, 0.27]} scale={1.55}>
          <mesh geometry={coverWingGeo} position={[0, 0.01, -0.108]} rotation={[0.085, 0, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#C9B690" roughness={0.62} />
          </mesh>
          <mesh geometry={coverWingGeo} position={[0, 0.01, 0.108]} rotation={[-0.085, 0, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#C9B690" roughness={0.62} />
          </mesh>
          <mesh position={[0, 0.009, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
            <cylinderGeometry args={[0.015, 0.015, 0.288, 12]} />
            <meshStandardMaterial color="#A89570" roughness={0.65} />
          </mesh>
          {([-0.105, -0.035, 0.035, 0.105] as number[]).map((sx, sIdx) => (
            <mesh key={`central-spine-hub-${sIdx}`} position={[sx, 0.009, 0]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.021, 0.021, 0.012, 12]} />
              <meshStandardMaterial
                color={VISUAL_TOKENS.colors.brushedBrass}
                roughnessMap={pbr.brassRoughness}
                roughness={0.28}
                metalness={0.86}
              />
            </mesh>
          ))}
          <mesh geometry={centralFannedStepGeo} position={[0, 0.011, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#DFCFAF" roughness={0.86} />
          </mesh>
          <mesh geometry={centralPageStackGeo} position={[0, 0.013, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#E4DAC5" roughness={0.9} />
          </mesh>
          <mesh geometry={openPagesGeo} position={[0, 0.015, 0]} castShadow receiveShadow>
            <meshStandardMaterial map={pbr.printedPageAlbedo} color="#DCD0B8" roughness={0.92} />
          </mesh>
          <mesh geometry={bookmarkRibbonGeo} castShadow>
            <meshStandardMaterial
              color="#8E1F2D"
              roughness={0.46}
              metalness={0.08}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh position={[0, 0.026, 0]}>
            <boxGeometry args={[0.252, 0.008, 0.012]} />
            <meshStandardMaterial color="#7A6A52" roughness={0.95} />
          </mesh>
          {([
            [-0.132, 0.036, -0.204],
            [0.132, 0.036, -0.204],
            [-0.132, 0.036, 0.204],
            [0.132, 0.036, 0.204],
          ] as Array<[number, number, number]>).map((cp, cIdx) => (
            <mesh key={`central-clasp-${cIdx}`} position={cp}>
              <boxGeometry args={[0.024, 0.01, 0.016]} />
              <meshStandardMaterial
                color={VISUAL_TOKENS.colors.brushedBrass}
                roughnessMap={pbr.brassRoughness}
                roughness={0.28}
                metalness={0.86}
              />
            </mesh>
          ))}
        </group>
      </group>

      {/* Subtle Luminous Oculus Additive Halo Ring */}
      <mesh position={[0, 9.18, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[2.45, 3.35, 64]} />
        <meshBasicMaterial
          color="#FFF6E5"
          transparent
          opacity={0.22}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Smooth 32-Segment Beveled Travertine Arched Window Surrounds (1 Draw Call) */}
      <instancedMesh ref={instArchRef} args={[archSurroundGeo, undefined, 16]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={wedgeNormalScale}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#EFEAE0"
          roughness={0.88}
        />
      </instancedMesh>

      {/* Refined Warm Champagne-Bronze Window Transom & Mullion Bars Inside 16 Arched Drum Windows */}
      <instancedMesh ref={instMullionRef} args={[windowMullionGeo, undefined, 16]} receiveShadow>
        <meshStandardMaterial color="#7C7060" roughness={0.52} metalness={0.58} />
      </instancedMesh>

      {/* Exterior Peristyle Colonnade & Veranda Entablature Framing View Through Arched Windows */}
      <instancedMesh ref={instExtColsRef} args={[undefined, undefined, 16]} receiveShadow>
        <cylinderGeometry args={[0.34, 0.42, 4.7, 20]} />
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={wedgeNormalScale}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#EAE3D5"
          roughness={0.88}
        />
      </instancedMesh>
      <mesh geometry={extEntablatureGeo} position={[0, 5.35, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={wedgeNormalScale}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#EFEAE0"
          roughness={0.88}
        />
      </mesh>
      <mesh geometry={extVerandaGeo} position={[0, 0.42, 0]} receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={wedgeNormalScale}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#E5DDD0"
          roughness={0.9}
        />
      </mesh>

      {/* Turned Brushed-Brass Stanchion Base Shoes Anchoring 32 Foreground Balustrade Posts */}
      <instancedMesh ref={instBalShoesRef} args={[undefined, undefined, 32]} receiveShadow>
        <cylinderGeometry args={[0.044, 0.068, 0.048, 16]} />
        <meshStandardMaterial
          color={VISUAL_TOKENS.colors.brushedBrass}
          roughnessMap={pbr.brassRoughness}
          roughness={0.3}
          metalness={0.88}
        />
      </instancedMesh>

      {/* 64 Sculpted Alabaster Stepped Pantheon Coffer Frame Cassettes (4 Tiers × 16 Bays, 1 Draw Call) */}
      <instancedMesh ref={instCoffersRef} args={[cofferFrameGeo, undefined, 64]} receiveShadow>
        <meshStandardMaterial
          normalMap={pbr.plasterNormal ?? undefined}
          normalScale={new THREE.Vector2(0.18, 0.18)}
          color="#FFFFFF"
          vertexColors
          roughness={0.90}
          metalness={0.0}
        />
      </instancedMesh>

      {/* Crisp Diagonal Volumetric Daylight Shafts Descending from Triple Oculus */}
      <group position={[0.45, 5.4, 0.35]} rotation={[0.12, 0, -0.14]}>
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[2.1, 3.3, 8.4, 48, 1, true]} />
          <primitive object={coneMatOuter} attach="material" />
        </mesh>
        <mesh position={[0, 0, 0]}>
          <cylinderGeometry args={[1.1, 1.95, 8.4, 36, 1, true]} />
          <primitive object={coneMatInner} attach="material" />
        </mesh>
      </group>

      {/* 6-Draw-Call Instanced 27 Locked Perimeter Pedestals & Varied Archival Codices */}
      <instancedMesh ref={instContactAoRef} args={[instContactAoGeo, undefined, BAYS.length]} receiveShadow>
        <meshStandardMaterial color="#C2B9A8" roughness={0.96} />
      </instancedMesh>
      <instancedMesh ref={instBaseWedgeRef} args={[instBaseWedgeGeo, undefined, BAYS.length]} castShadow receiveShadow>
        <meshStandardMaterial
          map={pbr.travertineAlbedo}
          normalMap={pbr.travertineNormal ?? undefined}
          normalScale={wedgeNormalScale}
          roughnessMap={pbr.travertineRoughness ?? undefined}
          color="#EAE4D7"
          roughness={0.9}
        />
      </instancedMesh>
      <instancedMesh ref={instCradleRef} args={[instCradleGeo, undefined, BAYS.length]} receiveShadow>
        <meshStandardMaterial
          map={pbr.basaltAlbedo ?? pbr.travertineAlbedo}
          normalMap={pbr.basaltNormal ?? pbr.travertineNormal ?? undefined}
          normalScale={STONE_NORMAL_SCALE}
          color="#55514B"
          roughness={0.9}
        />
      </instancedMesh>
      <instancedMesh ref={instCodexCoverRef} args={[instCodexCoverGeo, undefined, BAYS.length]} receiveShadow>
        <meshStandardMaterial
          normalMap={pbr.plasterNormal ?? undefined}
          normalScale={new THREE.Vector2(0.22, 0.22)}
          roughnessMap={pbr.plasterRoughness ?? undefined}
          roughness={0.88}
        />
      </instancedMesh>
      <instancedMesh ref={instCodexPagesRef} args={[instCodexPagesGeo, undefined, BAYS.length]}>
        <meshStandardMaterial color="#F3EDE0" roughness={0.88} />
      </instancedMesh>
      <instancedMesh ref={instBrassTrimRef} args={[instBrassTrimGeo, undefined, BAYS.length]}>
        <meshStandardMaterial
          color={VISUAL_TOKENS.colors.brushedBrass}
          roughnessMap={pbr.brassRoughness}
          roughness={0.28}
          metalness={0.88}
        />
      </instancedMesh>

      {/* Unlocked Open Manuscript Codices */}
      {BAYS.filter((b) => calibratedBayIds.has(b.id)).map((bay) => {
        const angle = (bay.sanctuarySlotIndex / 27) * Math.PI * 2;
        const slotR = 5.8;
        const px = Math.cos(angle) * slotR;
        const pz = -Math.sin(angle) * slotR;
        return (
          <group
            key={`unlocked-slot-${bay.id}`}
            position={[px, 1.12, pz]}
            rotation={[0, angle, 0]}
            onClick={(e) => {
              e.stopPropagation();
              onOpenSanctuary();
            }}
          >
            <mesh geometry={instBaseWedgeGeo} castShadow receiveShadow>
              <meshStandardMaterial
                map={pbr.travertineAlbedo}
                normalMap={pbr.travertineNormal ?? undefined}
                normalScale={wedgeNormalScale}
                roughnessMap={pbr.travertineRoughness ?? undefined}
                color="#EAE4D7"
                roughness={0.9}
              />
            </mesh>
            <mesh geometry={instCradleGeo} receiveShadow>
              <meshStandardMaterial color="#55514B" roughness={0.9} />
            </mesh>
            <group position={[-0.005, 0.127, 0]} rotation={[0, 0, slopeAngle]}>
              <group position={[0.004, 0.012, 0]}>
                <mesh geometry={coverWingGeo} position={[0, 0.01, -0.108]} rotation={[0.085, 0, 0]} receiveShadow>
                  <meshStandardMaterial color={VISUAL_TOKENS.colors.forestGreen} roughness={0.56} />
                </mesh>
                <mesh geometry={coverWingGeo} position={[0, 0.01, 0.108]} rotation={[-0.085, 0, 0]} receiveShadow>
                  <meshStandardMaterial color={VISUAL_TOKENS.colors.forestGreen} roughness={0.56} />
                </mesh>
                <mesh geometry={openPagesGeo} position={[0, 0.014, 0]} receiveShadow>
                  <meshStandardMaterial map={pbr.printedPageAlbedo} color="#DCD0B8" roughness={0.92} />
                </mesh>
              </group>
            </group>
          </group>
        );
      })}
    </group>
  );
};
