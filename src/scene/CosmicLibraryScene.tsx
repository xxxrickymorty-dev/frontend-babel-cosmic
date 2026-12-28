import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, Line, useProgress } from '@react-three/drei';
import {
  Bloom,
  DepthOfField,
  EffectComposer,
  GodRays,
  N8AO,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { BlendFunction, KernelSize, ToneMappingMode } from 'postprocessing';
import type { GodRaysEffect } from 'postprocessing';
import { acoustics } from '../audio/acoustics';
import { AUDITORIUMS } from '../data/auditoriums';
import { BAYS } from '../data/bays';
import { BOOKS } from '../data/books';
import {
  evaluateBiomeBlend,
  FLOORS,
  getAuditoriumPosition,
  getBookPlacement,
  getFloorCameraPose,
} from '../data/floors';
import type { BookSchema } from '../data/types';
import { useDirectorStore } from '../store/useDirectorStore';
import { cameraTelemetry, useLibraryStore } from '../store/useLibraryStore';
import { BiomePropsGroup } from './BiomeProps';
import { AtmosphericSkyDome } from './CosmicShaders';
import { CosmicSpecimenNode } from './CosmicSpecimen';
import { FORMA_MODEL_PATHS, preloadUpperFormaModels, useEnhancedGLTF } from './FormaAssets';
import { getProceduralPBRSuite } from './pbrTextures';
import { SpiralCameraRig } from './SpiralCameraRig';
import { SpiralLibrarySpine } from './SpiralLibrarySpine';
import { VISUAL_TOKENS } from './visualTokens';

const FH = VISUAL_TOKENS.spiral.floorHeight;
const TOTAL_FLOORS = VISUAL_TOKENS.spiral.totalFloors;
const SANCTUARY_Y = (TOTAL_FLOORS - 1) * FH;

/**
 * Shared chamfered hardcover book geometry & recessed cream paper page block
 * so all 72 PullOutBookNodes share 2 geometries with zero per-node allocation.
 */
function createBookGeometries(): {
  coverGeo: THREE.ExtrudeGeometry;
  pagesGeo: THREE.BoxGeometry;
  bandGeo: THREE.BoxGeometry;
} {
  const w = 0.104;
  const h = 0.51;
  const hw = w * 0.5;
  const hh = h * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const coverGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.007,
    bevelSegments: 2,
    curveSegments: 2,
  });
  coverGeo.center();

  // Recessed cream paper edge tucked neatly inside overhanging hardcover lips (never protruding front/back)
  const pagesGeo = new THREE.BoxGeometry(0.082, 0.486, 0.335);
  const bandGeo = new THREE.BoxGeometry(0.112, 0.018, 0.022);
  return { coverGeo, pagesGeo, bandGeo };
}

const SHARED_BOOK_GEOS = createBookGeometries();

function getGodRaysFloorScale(floorIdx: number): number {
  if (floorIdx === 0) return 0.22; // Let 3D Tyndall sunbeams carry 1F abyssal rays without chalky screen bloom
  if (floorIdx === 1 || floorIdx === 2) return 0.12; // 2F/3F bright daylight: muted
  if (floorIdx === 3) return 0.52; // 4F clouds
  if (floorIdx === 9) return 0.72; // 10F sanctuary oculus
  return 0.85;
}

function getGodRaysWeight(floorIdx: number, baseWeight: number): number {
  if (floorIdx === 1 || floorIdx === 2) return Math.min(baseWeight, 0.02);
  return baseWeight * getGodRaysFloorScale(floorIdx);
}

function getGodRaysExposure(floorIdx: number, baseExposure: number): number {
  if (floorIdx === 1 || floorIdx === 2) return Math.min(baseExposure, 0.05);
  return baseExposure * getGodRaysFloorScale(floorIdx);
}

function getEnvFloorTarget(floorIdx: number): number {
  // DESIGN.md §2.2: daylight tiers 0.65–0.90, deep sea / deep space tiers 0.25–0.45
  if (floorIdx === 9) return 0.72; // 10F Heaven Sanctuary luminous alabaster dome with coffer relief
  if (floorIdx === 1 || floorIdx === 2) return 0.78; // 2F/3F daylight travertine & skyline
  if (floorIdx === 3) return 0.72; // 4F clouds
  if (floorIdx === 0) return 0.16; // 1F deep abyssal seabed (minimal warm studio floor bounce)
  if (floorIdx === 4) return 0.36; // 5F stratosphere
  return 0.32; // 6F–9F lunar / deep space
}

function getHemiFloorScale(floorIdx: number): number {
  // Lift overhead/ground sky bounce selectively on 10F dome interior & bright daylight tiers
  if (floorIdx === 9) return 2.05; // keeps sanctuary alabaster bright while preserving coffered shadow depth
  if (floorIdx === 1 || floorIdx === 2) return 1.50;
  if (floorIdx === 3) return 1.60;
  if (floorIdx === 0) return 0.88; // moody deep-sea teal bounce
  return 0.95;
}

/**
 * Continuous 10-Biome Atmosphere & Cinema Lighting Controller (zero React setState inside useFrame).
 */
const AltitudeAtmosphere: React.FC<{
  hemiRef: React.RefObject<THREE.HemisphereLight>;
  dirRef: React.RefObject<THREE.DirectionalLight>;
  dirTarget: THREE.Object3D;
  rimRef: React.RefObject<THREE.DirectionalLight>;
  starMatRef: React.RefObject<THREE.PointsMaterial>;
  dustMatRef: React.RefObject<THREE.PointsMaterial>;
  sunMesh: THREE.Mesh | null;
  sunMatRef: React.RefObject<THREE.MeshBasicMaterial>;
  godRaysRef: React.RefObject<GodRaysEffect>;
  brassOrbitsRef: React.RefObject<THREE.Group>;
}> = ({
  hemiRef,
  dirRef,
  dirTarget,
  rimRef,
  starMatRef,
  dustMatRef,
  sunMesh,
  sunMatRef,
  godRaysRef,
  brassOrbitsRef,
}) => {
  const cBgA = useMemo(() => new THREE.Color(), []);
  const cBgB = useMemo(() => new THREE.Color(), []);
  const cFogA = useMemo(() => new THREE.Color(), []);
  const cFogB = useMemo(() => new THREE.Color(), []);
  const cSkyA = useMemo(() => new THREE.Color(), []);
  const cSkyB = useMemo(() => new THREE.Color(), []);
  const cGndA = useMemo(() => new THREE.Color(), []);
  const cGndB = useMemo(() => new THREE.Color(), []);
  const cDirA = useMemo(() => new THREE.Color(), []);
  const cDirB = useMemo(() => new THREE.Color(), []);
  const cRimA = useMemo(() => new THREE.Color(), []);
  const cRimB = useMemo(() => new THREE.Color(), []);
  const targetSunPos = useMemo(() => new THREE.Vector3(), []);
  const targetSunColor = useMemo(() => new THREE.Color(), []);

  useFrame(({ scene }, delta) => {
    const { lowIdx, highIdx, alpha } = evaluateBiomeBlend(cameraTelemetry.altitudeY);
    const fA = FLOORS[lowIdx];
    const fB = FLOORS[highIdx];
    const d = useDirectorStore.getState().settings;

    if (scene.background instanceof THREE.Color) {
      cBgA.set(fA.bg);
      cBgB.set(fB.bg);
      scene.background.copy(cBgA).lerp(cBgB, alpha);
    }

    if (scene.fog instanceof THREE.FogExp2) {
      cFogA.set(fA.fog);
      cFogB.set(fB.fog);
      scene.fog.color.copy(cFogA).lerp(cFogB, alpha);
      scene.fog.density =
        THREE.MathUtils.lerp(fA.fogDensity, fB.fogDensity, alpha) * d.fogDensityScale;
    }

    // Dynamic HDRI environment modulation per daylight / nocturnal biome (DESIGN.md §2.2)
    // Uses direct env target range (daylight 0.72–0.88, deep sea/space 0.32–0.42),
    // gracefully scaled when user drags ?debug=1 away from default (0.44 or 0.78).
    const envTarget = THREE.MathUtils.lerp(getEnvFloorTarget(lowIdx), getEnvFloorTarget(highIdx), alpha);
    const baseline = Math.abs(d.envIntensity - 0.78) < 0.08 ? 0.78 : 0.44;
    const envMultiplier = THREE.MathUtils.clamp(d.envIntensity / baseline, 0.25, 2.0);
    scene.environmentIntensity = envTarget * envMultiplier;

    if (hemiRef.current) {
      cSkyA.set(fA.hemiSky);
      cSkyB.set(fB.hemiSky);
      hemiRef.current.color.copy(cSkyA).lerp(cSkyB, alpha);

      cGndA.set(fA.hemiGround);
      cGndB.set(fB.hemiGround);
      hemiRef.current.groundColor.copy(cGndA).lerp(cGndB, alpha);
      const hemiScale = THREE.MathUtils.lerp(getHemiFloorScale(lowIdx), getHemiFloorScale(highIdx), alpha);
      hemiRef.current.intensity = d.hemiIntensity * hemiScale;
    }

    if (dirRef.current) {
      const idx = cameraTelemetry.currentFloorIndex;
      const dirFloorScale = THREE.MathUtils.lerp(
        lowIdx === 9 ? 0.55 : 1.0,
        highIdx === 9 ? 0.55 : 1.0,
        alpha
      );
      cDirA.set(fA.dirColor);
      cDirB.set(fB.dirColor);
      dirRef.current.color.copy(cDirA).lerp(cDirB, alpha);
      dirRef.current.intensity =
        THREE.MathUtils.lerp(fA.dirIntensity, fB.dirIntensity, alpha) *
        d.dirIntensityScale *
        dirFloorScale;
      // Disable global directional shadow map on 10F so only the high-res 2048px oculus spotlight casts clean smooth shadows
      dirRef.current.castShadow = idx !== 9;

      const az = (d.dirAzimuthDeg * Math.PI) / 180;
      const el = (d.dirElevationDeg * Math.PI) / 180;
      const r = 26;
      const rHoriz = Math.cos(el) * r;
      const altY = cameraTelemetry.altitudeY;
      // Snap shadow camera center to a 0.25m vertical step to prevent swimming shadows while following camera altitude
      const shadowCenterY = Math.round(Math.max(0, altY - 1.2) * 4) * 0.25;
      dirTarget.position.set(0, shadowCenterY, 0);
      dirTarget.updateMatrixWorld();
      dirRef.current.position.set(
        dirTarget.position.x + Math.cos(az) * rHoriz,
        dirTarget.position.y + Math.sin(el) * r,
        dirTarget.position.z + Math.sin(az) * rHoriz
      );
    }

    if (rimRef.current) {
      cRimA.set(fA.rimColor);
      cRimB.set(fB.rimColor);
      rimRef.current.color.copy(cRimA).lerp(cRimB, alpha);
      rimRef.current.intensity =
        THREE.MathUtils.lerp(fA.rimIntensity, fB.rimIntensity, alpha) * d.rimIntensityScale;
    }

    if (starMatRef.current) {
      const sOp = THREE.MathUtils.lerp(fA.starOpacity, fB.starOpacity, alpha);
      starMatRef.current.opacity = sOp;
      starMatRef.current.visible = sOp > 0.01;
    }

    if (dustMatRef.current) {
      const dOp = THREE.MathUtils.lerp(fA.stardustOpacity, fB.stardustOpacity, alpha);
      dustMatRef.current.opacity = dOp;
      dustMatRef.current.visible = dOp > 0.01;
    }

    // Hide astrolabe orbital wires on daylight floors (1F-4F) and 10F sanctuary
    if (brassOrbitsRef.current) {
      const idx = cameraTelemetry.currentFloorIndex;
      brassOrbitsRef.current.visible = idx >= 4 && idx < 9;
    }

    if (godRaysRef.current) {
      godRaysRef.current.godRaysMaterial.weight = THREE.MathUtils.lerp(
        getGodRaysWeight(lowIdx, d.godRaysWeight),
        getGodRaysWeight(highIdx, d.godRaysWeight),
        alpha
      );
      godRaysRef.current.godRaysMaterial.exposure = THREE.MathUtils.lerp(
        getGodRaysExposure(lowIdx, d.godRaysExposure),
        getGodRaysExposure(highIdx, d.godRaysExposure),
        alpha
      );
    }

    // Altitude-tracking hero sun emitter for screen-space GodRays
    if (sunMesh && sunMatRef.current) {
      const idx = cameraTelemetry.currentFloorIndex;
      const isDaylightMute = idx === 1 || idx === 2 || idx === 6; // Also hide duplicate white sphere on 7F orrery sun
      sunMatRef.current.visible = !isDaylightMute;

      let targetScale = 1.0;
      if (idx === 0) {
        targetSunPos.set(0, FH + 3.2, 0);
        targetSunColor.set('#9EF3F8');
        targetScale = 1.0;
      } else if (isDaylightMute) {
        targetSunPos.set(28, idx * FH + 24, -36);
        targetSunColor.set('#FFF4D6');
        targetScale = 0.85;
      } else if (idx === 3) {
        targetSunPos.set(20, idx * FH + 18, -30);
        targetSunColor.set('#FFF4D6');
        targetScale = 1.0;
      } else if (idx <= 5) {
        targetSunPos.set(14, idx * FH + 11.0, -32);
        targetSunColor.set('#CFEAFF');
        targetScale = 0.85;
      } else if (idx === 6) {
        targetSunPos.set(0, 6 * FH + 5.0, 0);
        targetSunColor.set('#FFF3CE');
        targetScale = 0.82;
      } else if (idx <= 8) {
        targetSunPos.set(0, idx * FH + 7.4, -15);
        targetSunColor.set('#FFF4DC');
        targetScale = 1.0;
      } else {
        targetSunPos.set(0, SANCTUARY_Y + 13.8, 0);
        targetSunColor.set('#FFFDF7');
        targetScale = 1.0;
      }
      const step = Math.min(delta * 5.0, 1);
      sunMesh.position.lerp(targetSunPos, step);
      const nextScale = THREE.MathUtils.lerp(sunMesh.scale.x, targetScale, step);
      sunMesh.scale.setScalar(nextScale);
      sunMatRef.current.color.lerp(targetSunColor, step);
    }
  });

  return null;
};

/**
 * Forma CAD Celestial Observatory Balcony + Equatorial Brass Telescope
 */
const FormaObservatoryPlatform: React.FC<{
  position: [number, number, number];
  passed: boolean;
  onSelect: () => void;
}> = ({ position, passed, onSelect }) => {
  const model = useEnhancedGLTF(FORMA_MODEL_PATHS.observatory);

  return (
    <group
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        onSelect();
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'default';
      }}
    >
      <primitive object={model} />
      <mesh position={[0, 0.14, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <ringGeometry args={[1.9, 2.02, 48]} />
        <meshBasicMaterial
          color={
            passed
              ? VISUAL_TOKENS.colors.forestGreen
              : VISUAL_TOKENS.colors.brushedBrass
          }
          side={THREE.DoubleSide}
          transparent
          opacity={0.92}
        />
      </mesh>
    </group>
  );
};

/**
 * Interactive Dictionary Book Node: chamfered cloth binding + crisp paper page block,
 * smooth pull-out lerp via ref in useFrame (distance-culled).
 */
const PullOutBookNode: React.FC<{
  book: BookSchema;
  spineColor: string;
}> = ({ book, spineColor }) => {
  const placement = useMemo(() => getBookPlacement(book), [book]);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);
  const groupRef = useRef<THREE.Group>(null);
  const dotRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<THREE.MeshStandardMaterial>(null);
  const lastHoverPosRef = useRef<{ x: number; y: number }>({ x: -999, y: -999 });

  const baseColor = useMemo(() => new THREE.Color(spineColor), [spineColor]);
  const hoverColor = useMemo(() => new THREE.Color('#FFFFFF'), []);

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const curFloor = cameraTelemetry.currentFloorIndex;
    const inRange =
      curFloor === 0
        ? placement.floorIdx === 0
        : curFloor === 1
        ? placement.floorIdx === 1
        : curFloor >= 9
        ? false
        : placement.floorIdx >= curFloor && placement.floorIdx <= curFloor + 1;
    g.visible = inRange;
    if (!inRange) {
      return;
    }

    const hoveredId = useLibraryStore.getState().hoveredBook?.id;
    const isHovered = hoveredId === book.id;
    const targetPull = isHovered ? VISUAL_TOKENS.spiral.bookPullDistance : 0;
    const targetX = placement.x - Math.cos(placement.angleRad) * targetPull;
    const targetZ = placement.z - Math.sin(placement.angleRad) * targetPull;
    const step = Math.min(delta * 10, 1);

    g.position.x = THREE.MathUtils.lerp(g.position.x, targetX, step);
    g.position.z = THREE.MathUtils.lerp(g.position.z, targetZ, step);

    if (dotRef.current) {
      dotRef.current.visible = isHovered;
    }
    if (matRef.current) {
      matRef.current.color.lerp(isHovered ? hoverColor : baseColor, step);
    }
  });

  return (
    <group
      ref={groupRef}
      position={[placement.x, placement.y, placement.z]}
      rotation={[0, placement.rotY, 0]}
      visible={Math.abs(placement.floorIdx - cameraTelemetry.currentFloorIndex) <= 1}
      onPointerOver={(e) => {
        e.stopPropagation();
        document.body.style.cursor = 'pointer';
        acoustics.playBookSlide();
        lastHoverPosRef.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
        useLibraryStore.getState().setHoveredBook({
          id: book.id,
          term: book.term,
          primitive: book.primitive,
          floor: book.floor,
          x: e.nativeEvent.clientX,
          y: e.nativeEvent.clientY,
        });
      }}
      onPointerMove={(e) => {
        e.stopPropagation();
        const prev = lastHoverPosRef.current;
        const cur = useLibraryStore.getState().hoveredBook;
        if (
          cur?.id === book.id &&
          Math.hypot(e.nativeEvent.clientX - prev.x, e.nativeEvent.clientY - prev.y) < 8
        ) {
          return;
        }
        lastHoverPosRef.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
        useLibraryStore.getState().setHoveredBook({
          id: book.id,
          term: book.term,
          primitive: book.primitive,
          floor: book.floor,
          x: e.nativeEvent.clientX,
          y: e.nativeEvent.clientY,
        });
      }}
      onPointerOut={() => {
        document.body.style.cursor = 'default';
        useLibraryStore.getState().setHoveredBook(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        useLibraryStore.getState().openBookDrawer(book.id);
      }}
    >
      {/* Chamfered matte cloth/linen hardcover book */}
      <mesh geometry={SHARED_BOOK_GEOS.coverGeo} receiveShadow>
        <meshStandardMaterial
          ref={matRef}
          color={spineColor}
          roughnessMap={pbr.plasterRoughness}
          roughness={1.0}
          metalness={0.02}
        />
      </mesh>
      {/* Recessed cream paper edge block */}
      <mesh geometry={SHARED_BOOK_GEOS.pagesGeo} position={[0, 0, -0.018]} receiveShadow>
        <meshStandardMaterial
          color="#EFE8DA"
          roughness={0.92}
          metalness={0.0}
        />
      </mesh>
      {/* Subtle brushed-brass spine headband */}
      <mesh geometry={SHARED_BOOK_GEOS.bandGeo} position={[0, 0.125, 0.184]}>
        <meshStandardMaterial
          color={VISUAL_TOKENS.colors.brushedBrass}
          roughness={0.32}
          metalness={0.84}
        />
      </mesh>
      <mesh ref={dotRef} position={[0, 0.2, 0.22]} visible={false}>
        <sphereGeometry args={[0.032, 12, 12]} />
        <meshBasicMaterial color={VISUAL_TOKENS.colors.draftingRed} />
      </mesh>
    </group>
  );
};

/**
 * Far Stars & Warm Champagne Stardust with smooth Gaussian sprite (zero blocky pixels).
 */
const CosmicStarfield: React.FC<{
  starMatRef: React.RefObject<THREE.PointsMaterial>;
  dustMatRef: React.RefObject<THREE.PointsMaterial>;
}> = ({ starMatRef, dustMatRef }) => {
  const pbr = useMemo(() => getProceduralPBRSuite(), []);

  const { starPos, dustPos } = useMemo(() => {
    const sCount = 2800;
    const sArr = new Float32Array(sCount * 3);
    for (let i = 0; i < sCount; i++) {
      const r = 95 + ((i * 53) % 95);
      const theta = i * 2.39996;
      const phi = Math.acos(1 - (2 * (i + 0.5)) / sCount);
      sArr[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      sArr[i * 3 + 1] = SANCTUARY_Y * 0.52 + r * Math.cos(phi) * 0.82;
      sArr[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }

    const dCount = 860;
    const dArr = new Float32Array(dCount * 3);
    for (let i = 0; i < dCount; i++) {
      const r = 3.5 + ((i * 31) % 110) * 0.2;
      const theta = i * 1.91;
      dArr[i * 3] = Math.cos(theta) * r;
      dArr[i * 3 + 1] = ((i * 11.73) % (SANCTUARY_Y + 12)) - 2;
      dArr[i * 3 + 2] = Math.sin(theta) * r;
    }

    return { starPos: sArr, dustPos: dArr };
  }, []);

  return (
    <>
      <points>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={starPos.length / 3}
            array={starPos}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          ref={starMatRef}
          map={pbr.softGlowSprite}
          color={VISUAL_TOKENS.colors.starWhite}
          size={0.55}
          transparent
          opacity={0}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
      <points>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            count={dustPos.length / 3}
            array={dustPos}
            itemSize={3}
          />
        </bufferGeometry>
        <pointsMaterial
          ref={dustMatRef}
          map={pbr.softGlowSprite}
          color={VISUAL_TOKENS.colors.stardustChampagne}
          size={0.34}
          transparent
          opacity={0.14}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
    </>
  );
};

const DirectorSceneBridge: React.FC<{
  cameraFov: number;
  wireframeMode: boolean;
  hasComposer: boolean;
}> = ({ cameraFov, wireframeMode, hasComposer }) => {
  const { camera, scene, gl } = useThree();

  useEffect(() => {
    gl.toneMapping = hasComposer ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    gl.toneMappingExposure = 1.0;
  }, [gl, hasComposer]);

  useEffect(() => {
    if (camera instanceof THREE.PerspectiveCamera && Math.abs(camera.fov - cameraFov) > 0.01) {
      camera.fov = cameraFov;
      camera.updateProjectionMatrix();
    }
  }, [camera, cameraFov]);

  useEffect(() => {
    const modified = new Set<THREE.Material>();
    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        for (const m of mats) {
          if (m instanceof THREE.ShaderMaterial) continue;
          if ('wireframe' in m && typeof m.wireframe === 'boolean') {
            m.wireframe = wireframeMode;
            modified.add(m);
          }
        }
      }
    });
    return () => {
      if (wireframeMode) {
        for (const m of modified) {
          if ('wireframe' in m && typeof m.wireframe === 'boolean') {
            m.wireframe = false;
          }
        }
      }
    };
  }, [scene, wireframeMode]);

  return null;
};

const FallbackLightformerEnv: React.FC<{ intensity: number }> = ({ intensity }) => (
  <Environment resolution={128} environmentIntensity={intensity}>
    <Lightformer
      form="ring"
      intensity={2.1}
      color="#FFF8EB"
      scale={[14, 14, 1]}
      position={[0, 14, 0]}
      rotation={[Math.PI / 2, 0, 0]}
    />
    <Lightformer
      form="rect"
      intensity={1.1}
      color="#F5F4F0"
      scale={[18, 8, 1]}
      position={[14, 4, 10]}
      target={[0, 0, 0]}
    />
    <Lightformer
      form="rect"
      intensity={0.85}
      color="#DCE6F2"
      scale={[16, 8, 1]}
      position={[-14, -4, -10]}
      target={[0, 0, 0]}
    />
  </Environment>
);

const UpperModelPreloader: React.FC = () => {
  const triggeredRef = useRef(false);

  useEffect(() => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    const trigger = () => {
      if (triggeredRef.current) return;
      triggeredRef.current = true;
      preloadUpperFormaModels();
    };
    if (typeof win.requestIdleCallback === 'function') {
      const id = win.requestIdleCallback(trigger, { timeout: 4000 });
      return () => {
        if (typeof win.cancelIdleCallback === 'function') win.cancelIdleCallback(id);
      };
    }
    const timer = window.setTimeout(trigger, 3000);
    return () => window.clearTimeout(timer);
  }, []);

  useFrame(() => {
    if (!triggeredRef.current && cameraTelemetry.currentFloorIndex >= 2) {
      triggeredRef.current = true;
      preloadUpperFormaModels();
    }
  });

  return null;
};

const SceneLoadingOverlay: React.FC = () => {
  const { active, progress, loaded, total } = useProgress();
  const [hasStarted, setHasStarted] = useState(false);
  const [shouldUnmount, setShouldUnmount] = useState(false);

  useEffect(() => {
    if (active || total > 0 || loaded > 0) {
      setHasStarted(true);
    }
  }, [active, total, loaded]);

  const isLoaded = hasStarted && !active && (progress >= 100 || total === 0 || loaded >= total);

  useEffect(() => {
    if (!isLoaded) return;
    const timer = window.setTimeout(() => setShouldUnmount(true), 520);
    return () => window.clearTimeout(timer);
  }, [isLoaded]);

  if (shouldUnmount) return null;

  const pct = Math.max(0, Math.min(100, Math.round(isLoaded ? 100 : progress)));

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Loading 3D library"
      className={`pointer-events-none fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#F5F4F0] font-sans text-[#18181B] transition-opacity duration-500 ${
        isLoaded ? 'opacity-0' : 'opacity-100'
      }`}
    >
      <div className="w-56">
        <div className="mb-3 flex items-baseline justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#18181B]">
            Babel Library
          </span>
          <span className="text-sm font-semibold tabular-nums text-[#18181B]">
            {pct}%
          </span>
        </div>
        <div className="h-[2px] w-full overflow-hidden bg-[#18181B]/12">
          <div
            className="h-full bg-[#18181B] transition-[width] duration-200 ease-out"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>
    </div>
  );
};

const CosmicLibrarySceneContent: React.FC = () => {
  const d = useDirectorStore((s) => s.settings);
  const calibrated = useLibraryStore((s) => s.calibrated);
  const activeBayId = useLibraryStore((s) => s.activeBayId);
  const audPassed = useLibraryStore((s) => s.audPassed);
  const openBayModal = useLibraryStore((s) => s.openBayModal);
  const openAudModal = useLibraryStore((s) => s.openAudModal);
  const openCodexModal = useLibraryStore((s) => s.openCodexModal);

  const calibratedBayIds = useMemo(
    () => new Set(Object.keys(calibrated).filter((id) => calibrated[id])),
    [calibrated]
  );

  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const dirTarget = useMemo(() => new THREE.Object3D(), []);
  const rimRef = useRef<THREE.DirectionalLight>(null);
  const starMatRef = useRef<THREE.PointsMaterial>(null);
  const dustMatRef = useRef<THREE.PointsMaterial>(null);
  const sunMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const godRaysRef = useRef<GodRaysEffect>(null);
  const brassOrbitsRef = useRef<THREE.Group>(null);
  const [sunMesh, setSunMesh] = useState<THREE.Mesh | null>(null);

  useEffect(() => {
    if (dirRef.current) {
      dirRef.current.target = dirTarget;
    }
  }, [dirTarget]);

  const brassOrbitPoints = useMemo(() => {
    const orbits: THREE.Vector3[][] = [];
    for (let k = 0; k < 4; k++) {
      const pts: THREE.Vector3[] = [];
      const orbitR = 11.4 + k * 0.85;
      const centerY = Math.min((1.2 + k * 1.85) * FH, 7.45 * FH);
      const tiltX = (k - 1.5) * 0.24;
      const tiltZ = (k % 2 === 0 ? 1 : -1) * 0.18;
      const euler = new THREE.Euler(tiltX, k * 0.75, tiltZ);
      for (let i = 0; i <= 96; i++) {
        const a = (i / 96) * Math.PI * 2;
        const v = new THREE.Vector3(Math.cos(a) * orbitR, 0, Math.sin(a) * orbitR)
          .applyEuler(euler)
          .add(new THREE.Vector3(0, centerY, 0));
        pts.push(v);
      }
      orbits.push(pts);
    }
    return orbits;
  }, []);

  const hasComposer =
    !d.wireframeMode && (d.n8aoEnabled || d.godRaysEnabled || d.dofEnabled || d.bloomEnabled);

  return (
    <>
      <color attach="background" args={[FLOORS[0].bg]} />
      <fogExp2 attach="fog" args={[FLOORS[0].fog, FLOORS[0].fogDensity]} />

      <AtmosphericSkyDome />

      {/* Dedicated Hero Sun Emitter for Screen-Space GodRays */}
      <mesh ref={setSunMesh} position={[0, FH + 3.2, 0]}>
        <sphereGeometry args={[0.95, 24, 24]} />
        <meshBasicMaterial
          ref={sunMatRef}
          color="#9EF3F8"
          fog={false}
          toneMapped={false}
          transparent
          depthWrite={false}
        />
      </mesh>

      <AltitudeAtmosphere
        hemiRef={hemiRef}
        dirRef={dirRef}
        dirTarget={dirTarget}
        rimRef={rimRef}
        starMatRef={starMatRef}
        dustMatRef={dustMatRef}
        sunMesh={sunMesh}
        sunMatRef={sunMatRef}
        godRaysRef={godRaysRef}
        brassOrbitsRef={brassOrbitsRef}
      />

      <DirectorSceneBridge
        cameraFov={d.cameraFov}
        wireframeMode={d.wireframeMode}
        hasComposer={hasComposer}
      />

      <Suspense fallback={<FallbackLightformerEnv intensity={d.envIntensity} />}>
        <Environment files="/hdri/studio_skylight.hdr" environmentIntensity={d.envIntensity} />
      </Suspense>

      <hemisphereLight
        ref={hemiRef}
        args={[FLOORS[0].hemiSky, FLOORS[0].hemiGround, 0.58]}
      />
      <primitive object={dirTarget} />
      <directionalLight
        ref={dirRef}
        target={dirTarget}
        castShadow
        position={[10, 22, 10]}
        intensity={FLOORS[0].dirIntensity}
        color={FLOORS[0].dirColor}
        shadow-mapSize={[2048, 2048]}
        shadow-radius={2.8}
        shadow-bias={-0.00025}
        shadow-normalBias={0.018}
        shadow-camera-left={-16}
        shadow-camera-right={16}
        shadow-camera-top={16}
        shadow-camera-bottom={-16}
        shadow-camera-near={2}
        shadow-camera-far={82}
      />
      <directionalLight
        ref={rimRef}
        position={[-16, 18, -14]}
        intensity={FLOORS[0].rimIntensity}
        color={FLOORS[0].rimColor}
      />

      <CosmicStarfield starMatRef={starMatRef} dustMatRef={dustMatRef} />

      {/* Cinema-Grade 10-Biome Environments + Forma 10F Heaven Sanctuary */}
      <BiomePropsGroup
        sanctuaryY={SANCTUARY_Y}
        calibratedBayIds={calibratedBayIds}
        onOpenSanctuary={openCodexModal}
      />

      {/* Monumental Unified Oak Bookcase + Ivory Staircase + Brass Handrail + Curved Printed Pages */}
      <SpiralLibrarySpine />

      {/* Brushed-Brass Astrolabe Orbital Trajectories (5F-9F nocturnal floors only) */}
      <group ref={brassOrbitsRef} visible={false}>
        {brassOrbitPoints.map((pts, i) => (
          <Line
            key={`orbit-${i}`}
            points={pts}
            color={VISUAL_TOKENS.colors.brushedBrass}
            lineWidth={1.25}
            transparent
            opacity={VISUAL_TOKENS.linework.brassOrbitOpacity}
          />
        ))}
      </group>

      {/* 27 Forma CAD Armillary Specimens (1F..9F) */}
      {BAYS.map((bay) => (
        <CosmicSpecimenNode
          key={bay.id}
          bay={bay}
          isCalibrated={calibratedBayIds.has(bay.id)}
          isSelected={activeBayId === bay.id}
          onSelect={() => openBayModal(bay.id)}
        />
      ))}

      {/* 72 Interactive Pull-Out Dictionary Books */}
      {BOOKS.map((book) => {
        const boundColors = ['#7D5B3E', '#4C6255', '#3F4E5F', '#6B3438', '#C8BCA8', '#8B6A4A'];
        const spineColor = boundColors[parseInt(book.index, 10) % boundColors.length];
        return <PullOutBookNode key={book.id} book={book} spineColor={spineColor} />;
      })}

      {/* 9 Forma CAD Celestial Observatory Balconies (-125 deg) */}
      {AUDITORIUMS.map((aud) => {
        const pos = getAuditoriumPosition(aud.floor, aud.angleDeg);
        const passed = Boolean(audPassed[aud.floor]);
        return (
          <FormaObservatoryPlatform
            key={aud.id}
            position={pos}
            passed={passed}
            onSelect={() => openAudModal(aud.floor)}
          />
        );
      })}

      <SpiralCameraRig />
      <UpperModelPreloader />

      {/* Active Postprocessing Pipeline: N8AO + Bloom + Vignette + ACES Filmic ToneMapping by default
          (GodRays & DepthOfField remain opt-in via Director debug settings) */}
      {sunMesh && hasComposer && (() => {
        const postPasses: React.ReactElement[] = [];
        if (d.n8aoEnabled) {
          postPasses.push(
            <N8AO
              key="n8ao"
              halfRes
              aoRadius={Math.min(1.0, Math.max(0.75, d.n8aoRadius))}
              distanceFalloff={0.85}
              intensity={Math.min(1.5, Math.max(1.2, d.n8aoIntensity))}
              quality="performance"
              color="#101218"
            />
          );
        }
        if (d.godRaysEnabled) {
          postPasses.push(
            <GodRays
              ref={godRaysRef}
              key="godrays"
              sun={sunMesh}
              blendFunction={BlendFunction.SCREEN}
              samples={12}
              density={0.92}
              decay={0.91}
              weight={d.godRaysWeight}
              exposure={d.godRaysExposure}
              clampMax={0.92}
              kernelSize={KernelSize.SMALL}
              blur
            />
          );
        }
        if (d.dofEnabled) {
          postPasses.push(
            <DepthOfField
              key="dof"
              worldFocusDistance={d.dofFocusDistance}
              worldFocusRange={d.dofFocusRange}
              bokehScale={d.dofBokehScale}
              height={360}
            />
          );
        }
        if (d.bloomEnabled) {
          postPasses.push(
            <Bloom
              key="bloom"
              luminanceThreshold={Math.max(1.65, d.bloomThreshold)}
              mipmapBlur
              intensity={Math.min(0.24, d.bloomIntensity)}
              radius={0.62}
            />
          );
        }
        postPasses.push(
          <Vignette key="vignette" eskil={false} offset={0.28} darkness={d.vignetteDarkness} />,
          <ToneMapping key="tonemapping" mode={ToneMappingMode.ACES_FILMIC} />
        );

        return (
          <EffectComposer
            key={`${d.n8aoEnabled}-${d.godRaysEnabled}-${d.dofEnabled}-${d.bloomEnabled}`}
            multisampling={0}
          >
            {postPasses}
          </EffectComposer>
        );
      })()}
    </>
  );
};

export const CosmicLibraryCanvas: React.FC = () => {
  const initialPose = useMemo(() => getFloorCameraPose(0), []);
  const isCleanMode = useMemo(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('clean') === '1',
    []
  );
  const [contextLost, setContextLost] = useState(false);
  const cleanupContextListenersRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    return () => {
      cleanupContextListenersRef.current?.();
      cleanupContextListenersRef.current = null;
    };
  }, []);

  const handleCreated = useCallback(({ gl }: { gl: THREE.WebGLRenderer }) => {
    cleanupContextListenersRef.current?.();
    const canvas = gl.domElement;
    const onLost = (event: Event) => {
      event.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => {
      setContextLost(false);
    };
    canvas.addEventListener('webglcontextlost', onLost, false);
    canvas.addEventListener('webglcontextrestored', onRestored, false);
    cleanupContextListenersRef.current = () => {
      canvas.removeEventListener('webglcontextlost', onLost, false);
      canvas.removeEventListener('webglcontextrestored', onRestored, false);
    };
  }, []);

  return (
    <div className="fixed inset-0 z-0">
      <Canvas
        shadows="soft"
        dpr={[1, 1.25]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0,
        }}
        camera={{ fov: 46, near: 0.1, far: 460, position: initialPose.camPos }}
        onCreated={handleCreated}
      >
        <Suspense fallback={null}>
          <CosmicLibrarySceneContent />
        </Suspense>
      </Canvas>
      {!isCleanMode && <SceneLoadingOverlay />}
      {contextLost && (
        <div
          role="alert"
          className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 border-l-2 border-[#B91C1C] bg-[#F5F4F0] px-4 py-3 font-sans text-xs text-[#18181B] shadow-[0_6px_18px_rgba(24,24,27,0.14),0_2px_4px_rgba(24,24,27,0.06)]"
        >
          <span className="font-medium tracking-[0.02em]">WebGL context lost</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="bg-[#18181B] px-2.5 py-1 text-[11px] font-medium text-[#F5F4F0] transition-opacity hover:opacity-85"
          >
            Reload
          </button>
        </div>
      )}
    </div>
  );
};
