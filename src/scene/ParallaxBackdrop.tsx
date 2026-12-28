import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { pilgrimTelemetry } from '../world/contracts';
import { isFloorNear, useDispose } from './biomes/shared';

export interface ParallaxHorizonBandProps {
  textureUrl: string;
  floorIdx: number;
  radius: number;
  height: number;
  yOffset: number;
  opacity?: number;
  tintHex?: string;
  repeatX?: number;
  /** Vertical parallax amplitude in meters as Pilgrim climbs across the floor. */
  parallaxY?: number;
  /** Angular parallax drift in radians as Pilgrim climbs across the floor. */
  parallaxRot?: number;
  /** Optional partial arc length in radians (defaults to full 2π cylinder). */
  arcLength?: number;
  /** Optional center angle in radians when using a partial arc. */
  centerAngle?: number;
}

/**
 * 2.5D multi-layer parallax panoramic horizon built from alpha-feathered CC0 museum paintings.
 * Mount strictly inside `<CulledFloor floorIdx={...}>` to preserve single-floor isolation.
 */
export const ParallaxHorizonBand: React.FC<ParallaxHorizonBandProps> = ({
  textureUrl,
  floorIdx,
  radius,
  height,
  yOffset,
  opacity = 0.9,
  tintHex = '#FFFFFF',
  repeatX = 2,
  parallaxY = 1.15,
  parallaxRot = 0.045,
  arcLength,
  centerAngle = 0,
}) => {
  const meshRef = useRef<THREE.Mesh>(null);

  const texture = useMemo(() => {
    const tex = new THREE.TextureLoader().load(textureUrl);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.wrapS = repeatX > 1 ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.repeat.set(repeatX, 1);
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    return tex;
  }, [textureUrl, repeatX]);

  useDispose([texture]);

  useFrame(() => {
    if (!meshRef.current || !isFloorNear(floorIdx, 0.85)) return;
    const localProgress = Math.max(-0.5, Math.min(1.2, pilgrimTelemetry.progressFloors - floorIdx));
    meshRef.current.position.y = yOffset - localProgress * parallaxY;
    meshRef.current.rotation.y = localProgress * parallaxRot;
  });

  const thetaLength = arcLength ?? Math.PI * 2;
  const thetaStart = arcLength ? centerAngle - thetaLength * 0.5 : 0;

  return (
    <mesh ref={meshRef} position={[0, yOffset, 0]} frustumCulled={false}>
      <cylinderGeometry args={[radius, radius, height, 48, 1, true, thetaStart, thetaLength]} />
      <meshBasicMaterial
        map={texture}
        color={tintHex}
        transparent
        opacity={opacity}
        depthWrite={false}
        side={THREE.DoubleSide}
        fog
      />
    </mesh>
  );
};
