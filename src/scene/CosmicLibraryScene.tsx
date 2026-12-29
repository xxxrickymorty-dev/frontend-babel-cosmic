import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, useProgress } from '@react-three/drei';
import { XR } from '@react-three/xr';
import { xrStore } from '../xr/xrStore';
import { XRExperienceRig } from '../xr/XRExperienceRig';
import {
  Bloom,
  EffectComposer,
  N8AO,
  SMAA,
  ToneMapping,
  Vignette,
} from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import {
  SPIRAL_CONFIG,
  evaluateWorldBlend,
  getHelixPosition,
  pilgrimTelemetry,
} from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';
import { AtmosphericSkyDome } from './CosmicShaders';
import { preloadUpperFormaModels } from './FormaAssets';
import { getProceduralPBRSuite } from './pbrTextures';
import { LiteraryStyleEffect } from './LiteraryStyleEffect';
import { LiteraryBiomesGroup } from './biomes/LiteraryBiomes';
import { ModularSpiralSpine } from './ModularSpiralSpine';
import { ThresholdArches } from './ThresholdArch';
import { LanternPilgrim } from './LanternPilgrim';
import { PilgrimCameraRig } from './PilgrimCameraRig';

const SANCTUARY_Y = SPIRAL_CONFIG.sanctuaryY;

/** True for night/deep-space realms (strictly excludes 1F underwater daylight, 18F noon, and all light floors including 3F & 20F). */
function isNocturnalFloor(floorIdx: number, isLightBg: boolean): boolean {
  return !isLightBg && floorIdx !== 0 && floorIdx !== 17;
}

/**
 * Continuous 20-Realm Atmosphere & Lighting Controller (zero React setState inside useFrame).
 */
const AltitudeAtmosphere: React.FC<{
  hemiRef: React.RefObject<THREE.HemisphereLight>;
  dirRef: React.RefObject<THREE.DirectionalLight>;
  dirTarget: THREE.Object3D;
  rimRef: React.RefObject<THREE.DirectionalLight>;
  pilgrimWarmLightRef: React.RefObject<THREE.PointLight>;
  starMatRef: React.RefObject<THREE.PointsMaterial>;
  dustMatRef: React.RefObject<THREE.PointsMaterial>;
}> = ({ hemiRef, dirRef, dirTarget, rimRef, pilgrimWarmLightRef, starMatRef, dustMatRef }) => {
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
  const cLanA = useMemo(() => new THREE.Color(), []);
  const cLanB = useMemo(() => new THREE.Color(), []);
  const expFog = useMemo(() => new THREE.FogExp2('#13253D', 0.014), []);
  const linearFog = useMemo(() => new THREE.Fog('#101A2C', 12, 58), []);

  useFrame(({ scene, clock }) => {
    const store = useWorldStore.getState();
    const floors = store.worldPack.floors;
    const { lowIdx, highIdx, alpha } = evaluateWorldBlend(pilgrimTelemetry.altitudeY);
    const fA = floors[lowIdx].atmosphere;
    const fB = floors[highIdx].atmosphere;
    const d = store.debugSettings;

    const nightA = isNocturnalFloor(lowIdx, fA.isLightBg) ? 1 : 0;
    const nightB = isNocturnalFloor(highIdx, fB.isLightBg) ? 1 : 0;
    const nightBlend = THREE.MathUtils.lerp(nightA, nightB, alpha);

    if (scene.background instanceof THREE.Color) {
      cBgA.set(fA.bg);
      cBgB.set(fB.bg);
      scene.background.copy(cBgA).lerp(cBgB, alpha);
    }

    // Layered fog: nocturnal floors keep 0–12m crisp & blend >12m biomes smoothly into theme fog;
    // 1F / 3F / 18F / 20F & daylight floors keep original FogExp2 unchanged.
    cFogA.set(fA.fog);
    cFogB.set(fB.fog);
    const blendedDensity = THREE.MathUtils.lerp(fA.fogDensity, fB.fogDensity, alpha);
    if (nightBlend > 0.5) {
      linearFog.color.copy(cFogA).lerp(cFogB, alpha);
      const baseFar = THREE.MathUtils.clamp(0.46 / Math.max(0.003, blendedDensity), 48, 86);
      const farScale = THREE.MathUtils.clamp(d.linearFogFar, 12, 200) / 58;
      linearFog.near = THREE.MathUtils.clamp(d.linearFogNear, 0, 120);
      linearFog.far = Math.max(linearFog.near + 4, baseFar * farScale);
      if (scene.fog !== linearFog) scene.fog = linearFog;
    } else {
      expFog.color.copy(cFogA).lerp(cFogB, alpha);
      expFog.density = blendedDensity;
      if (scene.fog !== expFog) scene.fog = expFog;
    }

    const envTarget = THREE.MathUtils.lerp(fA.envIntensity, fB.envIntensity, alpha);
    const envMultiplier = THREE.MathUtils.clamp(d.envIntensity / 0.78, 0.25, 2.0);
    const nonNightScaleA = fA.isLightBg ? 1.0 : nightA ? 1.0 : 0.72;
    const nonNightScaleB = fB.isLightBg ? 1.0 : nightB ? 1.0 : 0.72;
    const envScale = THREE.MathUtils.lerp(nonNightScaleA, nonNightScaleB, alpha);
    scene.environmentIntensity = envTarget * envMultiplier * envScale;

    if (hemiRef.current) {
      cSkyA.set(fA.hemiSky);
      cSkyB.set(fB.hemiSky);
      hemiRef.current.color.copy(cSkyA).lerp(cSkyB, alpha);

      cGndA.set(fA.hemiGround);
      cGndB.set(fB.hemiGround);
      hemiRef.current.groundColor.copy(cGndA).lerp(cGndB, alpha);

      const hemiA = fA.isLightBg ? 1.12 : nightA ? 0.34 : 0.46;
      const hemiB = fB.isLightBg ? 1.12 : nightB ? 0.34 : 0.46;
      hemiRef.current.intensity = THREE.MathUtils.lerp(hemiA, hemiB, alpha);
    }

    if (dirRef.current) {
      const idx = pilgrimTelemetry.currentFloorIndex;
      cDirA.set(fA.dirColor);
      cDirB.set(fB.dirColor);
      dirRef.current.color.copy(cDirA).lerp(cDirB, alpha);
      const moonMul = THREE.MathUtils.lerp(1.0, THREE.MathUtils.clamp(d.moonlightIntensity, 0, 3), nightBlend);
      dirRef.current.intensity = THREE.MathUtils.lerp(fA.dirIntensity, fB.dirIntensity, alpha) * moonMul;
      // Let 20F Sanctuary oculus spotlight own shadows cleanly inside the dome
      dirRef.current.castShadow = idx !== SPIRAL_CONFIG.totalFloors - 1;

      const altY = pilgrimTelemetry.altitudeY;
      const shadowCenterY = Math.round(Math.max(0, altY - 0.8) * 4) * 0.25;
      const px = pilgrimTelemetry.pilgrimPos[0] * 0.38;
      const pz = pilgrimTelemetry.pilgrimPos[2] * 0.38;
      dirTarget.position.set(px, shadowCenterY, pz);
      dirTarget.updateMatrixWorld();
      // Day/1F/3F/20F keep overhead key [14, 20, 12]; nocturnal floors use low-angle ~15.2° moonlight side-key [22, 6.8, -12]
      const ox = THREE.MathUtils.lerp(14, 22, nightBlend);
      const oy = THREE.MathUtils.lerp(20, 6.8, nightBlend);
      const oz = THREE.MathUtils.lerp(12, -12, nightBlend);
      dirRef.current.position.set(px + ox, shadowCenterY + oy, pz + oz);
    }

    // Close-range warm lantern pool illuminating 2–3 treads & adjacent ~1.5m book spines on nocturnal floors only
    if (pilgrimWarmLightRef.current) {
      const active = nightBlend > 0.01;
      pilgrimWarmLightRef.current.visible = active;
      if (active) {
        const [ppx, ppy, ppz] = pilgrimTelemetry.pilgrimPos;
        const yaw = pilgrimTelemetry.pilgrimYaw;
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        const lx = -0.24;
        const ly = 1.18;
        const lz = 0.48;
        pilgrimWarmLightRef.current.position.set(
          ppx + (lx * cosY + lz * sinY),
          ppy + ly,
          ppz + (-lx * sinY + lz * cosY)
        );
        cLanA.set(fA.lanternColor);
        cLanB.set(fB.lanternColor);
        pilgrimWarmLightRef.current.color.copy(cLanA).lerp(cLanB, alpha);
        const t = clock.elapsedTime;
        const flicker = 1.0 + Math.sin(t * 7.3) * 0.035 + Math.cos(t * 13.1) * 0.02;
        pilgrimWarmLightRef.current.intensity = nightBlend * Math.max(0, d.lanternIntensity) * flicker;
      } else {
        pilgrimWarmLightRef.current.intensity = 0;
      }
    }

    if (rimRef.current) {
      cRimA.set(fA.rimColor);
      cRimB.set(fB.rimColor);
      rimRef.current.color.copy(cRimA).lerp(cRimB, alpha);
      rimRef.current.intensity = THREE.MathUtils.lerp(fA.rimIntensity, fB.rimIntensity, alpha);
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
  });

  return null;
};

/** Far Stars & Warm Champagne Stardust across the 20F ascent */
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
      sArr[i * 3 + 1] = SANCTUARY_Y * 0.5 + r * Math.cos(phi) * 1.1;
      sArr[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }

    const dCount = 1100;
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
          <bufferAttribute attach="attributes-position" count={starPos.length / 3} array={starPos} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial
          ref={starMatRef}
          map={pbr.softGlowSprite}
          color="#F4F4F5"
          size={0.58}
          transparent
          opacity={0}
          depthWrite={false}
          sizeAttenuation
        />
      </points>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" count={dustPos.length / 3} array={dustPos} itemSize={3} />
        </bufferGeometry>
        <pointsMaterial
          ref={dustMatRef}
          map={pbr.softGlowSprite}
          color="#E8D5B5"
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

const SceneSettingsBridge: React.FC<{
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
    <Lightformer form="ring" intensity={2.1} color="#FFF8EB" scale={[14, 14, 1]} position={[0, 14, 0]} rotation={[Math.PI / 2, 0, 0]} />
    <Lightformer form="rect" intensity={1.1} color="#F5F4F0" scale={[18, 8, 1]} position={[14, 4, 10]} target={[0, 0, 0]} />
    <Lightformer form="rect" intensity={0.85} color="#DCE6F2" scale={[16, 8, 1]} position={[-14, -4, -10]} target={[0, 0, 0]} />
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
    if (!triggeredRef.current && pilgrimTelemetry.currentFloorIndex >= 2) {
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
            BABEL · 20F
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
  const debug = useWorldStore((s) => s.debugSettings);
  const initialAtmo = useWorldStore((s) => s.worldPack.floors[0].atmosphere);

  const hemiRef = useRef<THREE.HemisphereLight>(null);
  const dirRef = useRef<THREE.DirectionalLight>(null);
  const dirTarget = useMemo(() => new THREE.Object3D(), []);
  const rimRef = useRef<THREE.DirectionalLight>(null);
  const pilgrimWarmLightRef = useRef<THREE.PointLight>(null);
  const starMatRef = useRef<THREE.PointsMaterial>(null);
  const dustMatRef = useRef<THREE.PointsMaterial>(null);

  useEffect(() => {
    if (dirRef.current) {
      dirRef.current.target = dirTarget;
    }
  }, [dirTarget]);

  const xrSessionActive = useWorldStore((s) => s.xrSessionActive);
  const hasComposer =
    !xrSessionActive &&
    !debug.wireframeMode &&
    (debug.n8aoEnabled || debug.styleEnabled || debug.bloomEnabled);

  return (
    <>
      <color attach="background" args={[initialAtmo.bg]} />
      <fogExp2 attach="fog" args={[initialAtmo.fog, initialAtmo.fogDensity]} />

      <AtmosphericSkyDome />

      <AltitudeAtmosphere
        hemiRef={hemiRef}
        dirRef={dirRef}
        dirTarget={dirTarget}
        rimRef={rimRef}
        pilgrimWarmLightRef={pilgrimWarmLightRef}
        starMatRef={starMatRef}
        dustMatRef={dustMatRef}
      />

      <SceneSettingsBridge
        cameraFov={debug.cameraFov}
        wireframeMode={debug.wireframeMode}
        hasComposer={hasComposer}
      />

      <Suspense fallback={<FallbackLightformerEnv intensity={debug.envIntensity} />}>
        <Environment files="/hdri/studio_skylight.hdr" environmentIntensity={debug.envIntensity} />
      </Suspense>

      <hemisphereLight
        ref={hemiRef}
        args={[initialAtmo.hemiSky, initialAtmo.hemiGround, 0.72]}
      />
      <primitive object={dirTarget} />
      <directionalLight
        ref={dirRef}
        target={dirTarget}
        castShadow
        position={[16, 22, 14]}
        intensity={initialAtmo.dirIntensity}
        color={initialAtmo.dirColor}
        shadow-mapSize={[1024, 1024]}
        shadow-radius={2.4}
        shadow-bias={-0.0003}
        shadow-normalBias={0.018}
        shadow-camera-left={-11.5}
        shadow-camera-right={11.5}
        shadow-camera-top={11.5}
        shadow-camera-bottom={-11.5}
        shadow-camera-near={2}
        shadow-camera-far={62}
      />
      <directionalLight
        ref={rimRef}
        position={[-16, 18, -14]}
        intensity={initialAtmo.rimIntensity}
        color={initialAtmo.rimColor}
      />
      <pointLight
        ref={pilgrimWarmLightRef}
        visible={false}
        intensity={0}
        distance={3.9}
        decay={2.1}
        color="#FFB85C"
      />

      <CosmicStarfield starMatRef={starMatRef} dustMatRef={dustMatRef} />

      {/* 20 Distance-Culled Exterior Literary Worlds + Borges Babel Sanctuary Dome */}
      <LiteraryBiomesGroup />

      {/* 4-Floor Sliding-Window Modular Helical Library Spine */}
      <ModularSpiralSpine />

      {/* Sculptural Floor Boundaries & 4 Ornate Act Transition Portals */}
      <ThresholdArches />

      {/* 1.72m Articulated Cloaked Lantern Pilgrim (hidden in first-person VR to avoid clipping inside hood) */}
      {!xrSessionActive && <LanternPilgrim />}

      <XRExperienceRig />
      <PilgrimCameraRig />
      <UpperModelPreloader />

      {hasComposer && (() => {
        const postPasses: React.ReactElement[] = [];
        if (debug.n8aoEnabled) {
          postPasses.push(
            <N8AO
              key="n8ao"
              halfRes
              aoSamples={6}
              denoiseSamples={3}
              aoRadius={0.85}
              distanceFalloff={0.85}
              intensity={1.35}
              quality="performance"
              color="#101218"
            />
          );
        }
        if (debug.styleEnabled) {
          postPasses.push(<LiteraryStyleEffect key="literary-style" />);
        }
        if (debug.bloomEnabled) {
          postPasses.push(
            <Bloom
              key="bloom"
              luminanceThreshold={1.35}
              mipmapBlur
              intensity={0.16}
              radius={0.58}
            />
          );
        }
        postPasses.push(
          <SMAA key="smaa" />,
          <Vignette key="vignette" eskil={false} offset={0.3} darkness={0.28} />,
          <ToneMapping key="tonemapping" mode={ToneMappingMode.ACES_FILMIC} />
        );

        return (
          <EffectComposer
            key={`${debug.n8aoEnabled}-${debug.styleEnabled}-${debug.bloomEnabled}`}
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
  const initialCamPos = useMemo(
    () => getHelixPosition(0.08, SPIRAL_CONFIG.stairRadius + 2.4, 2.2),
    []
  );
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
        dpr={[1, 1.5]}
        gl={{
          antialias: true,
          powerPreference: 'high-performance',
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.0,
        }}
        camera={{ fov: 46, near: 0.1, far: 460, position: initialCamPos }}
        onCreated={handleCreated}
      >
        <XR store={xrStore}>
          <Suspense fallback={null}>
            <CosmicLibrarySceneContent />
          </Suspense>
        </XR>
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
