import React, { useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Float } from '@react-three/drei';
import type { BaySchema } from '../data/types';
import { floorIdToIndex, getBayPosition } from '../data/floors';
import { cameraTelemetry, useLibraryStore } from '../store/useLibraryStore';
import { FORMA_MODEL_PATHS, useEnhancedGLTF } from './FormaAssets';
import { VISUAL_TOKENS } from './visualTokens';

const SPECIMEN_PATHS = [
  FORMA_MODEL_PATHS.specimenA,
  FORMA_MODEL_PATHS.specimenB,
  FORMA_MODEL_PATHS.specimenC,
] as const;

const ROD_FLANGE_COORDS: Record<number, Array<[number, number, number]>> = {
  0: [
    [-0.38, 0.452, 0],
    [0.38, 0.452, 0],
  ],
  1: [
    [-0.21, 0.634, 0],
    [0.21, 0.634, 0],
  ],
  2: [
    [-0.625, 0.112, 0],
    [0.625, 0.112, 0],
  ],
};

const FormaSpecimenCore: React.FC<{ variant: number }> = ({ variant }) => {
  const vIdx = variant % SPECIMEN_PATHS.length;
  const path = SPECIMEN_PATHS[vIdx];
  const model = useEnhancedGLTF(path);
  const flanges = ROD_FLANGE_COORDS[vIdx] ?? ROD_FLANGE_COORDS[2];
  useMemo(() => {
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        const isRing = (obj.name || '').toLowerCase().includes('armillary_brass_rings');
        obj.castShadow = !isRing;
        obj.receiveShadow = true;
      }
    });
  }, [model]);
  return (
    <group scale={0.96}>
      <primitive object={model} />
      {/* Precision brushed-brass meridian reticle ring + anchored polar spindle inside central optical crystal orb */}
      <group position={[0, 1.35, 0]} rotation={[0.38, 0.32, 0]}>
        <mesh>
          <torusGeometry args={[0.148, 0.008, 8, 32]} />
          <meshStandardMaterial color={VISUAL_TOKENS.colors.brushedBrass} roughness={0.22} metalness={0.9} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.006, 0.006, 0.32, 8]} />
          <meshStandardMaterial color={VISUAL_TOKENS.colors.brushedBrass} roughness={0.24} metalness={0.88} />
        </mesh>
      </group>
      {flanges.map((pos, idx) => (
        <group key={idx}>
          <mesh position={pos} castShadow receiveShadow>
            <cylinderGeometry args={[0.056, 0.076, 0.056, 24]} />
            <meshStandardMaterial
              color={VISUAL_TOKENS.colors.brushedBrass}
              roughness={0.28}
              metalness={0.88}
            />
          </mesh>
          <mesh position={[pos[0], pos[1] - 0.024, pos[2]]} receiveShadow>
            <cylinderGeometry args={[0.076, 0.078, 0.012, 24]} />
            <meshStandardMaterial color="#3F3322" roughness={0.45} metalness={0.82} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

/**
 * Museum-grade Forma CAD armillary specimen with 3 distinct watertight .glb sculptural cores
 * grounded flush on the cantilevered bridge's specimen plinth (bridgeY + 0.85m),
 * precision red/green calibration reticle, and strictly isolated AI slop glass glitch shards
 * that collapse smoothly to zero upon calibration.
 */
export const CosmicSpecimenNode: React.FC<{
  bay: BaySchema;
  isCalibrated: boolean;
  isSelected: boolean;
  onSelect: () => void;
}> = ({ bay, isCalibrated, isSelected, onSelect }) => {
  const floorIdx = floorIdToIndex(bay.floor);
  const pos = useMemo(() => getBayPosition(bay), [bay]);
  const variant = parseInt(bay.codeIndex, 10) % 3;
  const isCleanMode = useMemo(
    () =>
      typeof window !== 'undefined' &&
      new URLSearchParams(window.location.search).get('clean') === '1',
    []
  );
  const [isHovered, setIsHovered] = useState(false);

  const groupRef = useRef<THREE.Group>(null);
  const slopRef = useRef<THREE.Group>(null);
  const coreRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    const curFloor = cameraTelemetry.currentFloorIndex;
    let isVisible =
      curFloor <= 1
        ? floorIdx === curFloor
        : floorIdx >= curFloor && Math.abs(floorIdx - curFloor) <= 1;
    if (floorIdx === 8 && curFloor === 9) {
      isVisible = false;
    }
    if (groupRef.current) {
      groupRef.current.visible = isVisible;
    }
    if (!isVisible) {
      return;
    }
    const dt = Math.min(delta, 0.05);
    const step = Math.min(dt * VISUAL_TOKENS.spiral.lerpSpeed, 1);

    if (!isCleanMode && slopRef.current) {
      const targetScale = isCalibrated ? 0.0001 : 1;
      const next = THREE.MathUtils.lerp(slopRef.current.scale.x, targetScale, step);
      slopRef.current.scale.setScalar(next);
      slopRef.current.visible = next > 0.01;
      if (!isCalibrated) {
        slopRef.current.rotation.y += dt * 0.42;
        slopRef.current.rotation.x += dt * 0.18;
      }
    }

    if (coreRef.current) {
      if (isCalibrated) {
        coreRef.current.rotation.y += dt * 0.16;
      } else {
        coreRef.current.rotation.y = THREE.MathUtils.lerp(
          coreRef.current.rotation.y,
          0.45,
          step
        );
      }
    }
  });

  const showActiveAccent = !isCleanMode && (isSelected || isHovered);
  const accentColor = showActiveAccent
    ? isCalibrated
      ? VISUAL_TOKENS.colors.forestGreen
      : VISUAL_TOKENS.colors.draftingRed
    : '#7A6340';

  return (
    <group ref={groupRef} position={pos}>
      <group
        onClick={(e) => {
          e.stopPropagation();
          onSelect();
        }}
        onPointerOver={(e) => {
          e.stopPropagation();
          setIsHovered(true);
          document.body.style.cursor = 'pointer';
          useLibraryStore.getState().setHoveredSpecimen({
            id: bay.id,
            codeIndex: bay.codeIndex,
            title: bay.title,
            floor: bay.floor,
            calibrated: isCalibrated,
            x: e.nativeEvent.clientX,
            y: e.nativeEvent.clientY,
          });
        }}
        onPointerMove={(e) => {
          e.stopPropagation();
          useLibraryStore.getState().setHoveredSpecimen({
            id: bay.id,
            codeIndex: bay.codeIndex,
            title: bay.title,
            floor: bay.floor,
            calibrated: isCalibrated,
            x: e.nativeEvent.clientX,
            y: e.nativeEvent.clientY,
          });
        }}
        onPointerOut={() => {
          setIsHovered(false);
          document.body.style.cursor = 'default';
          useLibraryStore.getState().setHoveredSpecimen(null);
        }}
      >
        {/* Forma Watertight CAD Armillary Core seated flush on plinth top (bridgeY + 0.85m = pos.y - 1.20m) */}
        <group ref={coreRef} position={[0, -1.20, 0]}>
          <FormaSpecimenCore variant={variant} />
        </group>

        {/* Uncalibrated Calibration Interference Wire Markers (hidden in ?clean=1 architectural photography mode) */}
        {!isCleanMode && (
          <Float speed={1.2} rotationIntensity={0.03} floatIntensity={0.02}>
            <group ref={slopRef} position={[0, 0.08, 0]}>
              <mesh rotation={[0.62, 0.35, 0.18]}>
                <torusGeometry args={[0.35, 0.004, 6, 48]} />
                <meshStandardMaterial
                  color="#475569"
                  wireframe
                  roughness={0.55}
                  metalness={0.35}
                  transparent
                  opacity={0.35}
                />
              </mesh>
              <mesh rotation={[-0.48, 0.78, 0.32]}>
                <torusGeometry args={[0.29, 0.004, 6, 48]} />
                <meshStandardMaterial
                  color="#475569"
                  wireframe
                  roughness={0.55}
                  metalness={0.35}
                  transparent
                  opacity={0.35}
                />
              </mesh>
              <mesh rotation={[1.05, -0.44, 0.24]}>
                <octahedronGeometry args={[0.34, 0]} />
                <meshStandardMaterial
                  color="#475569"
                  wireframe
                  roughness={0.55}
                  metalness={0.35}
                  transparent
                  opacity={0.28}
                />
              </mesh>
            </group>
          </Float>
        )}

        {/* Subtle Hairline Architectural Reticle Seated Flush on Plinth Base (dark bronze when unselected; active status only on hover/select) */}
        <mesh position={[0, -1.19, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <ringGeometry
            args={[showActiveAccent ? 0.686 : 0.689, showActiveAccent ? 0.698 : 0.695, 64]}
          />
          <meshBasicMaterial
            color={accentColor}
            side={THREE.DoubleSide}
            transparent
            opacity={showActiveAccent ? 0.75 : 0.35}
          />
        </mesh>
      </group>
    </group>
  );
};
