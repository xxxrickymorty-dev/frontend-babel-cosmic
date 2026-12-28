import React, { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import {
  SPIRAL_CONFIG,
  getStepSurfacePose,
  pilgrimTelemetry,
} from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';
import { acoustics } from '../audio/acoustics';
import { getProceduralPBRSuite } from './pbrTextures';

const STEPS_PER_FLOOR = SPIRAL_CONFIG.stepsPerFloor;
const MAX_STEP = (SPIRAL_CONFIG.totalFloors - 1) * STEPS_PER_FLOOR;
const THIGH_LEN = 0.39;
const SHIN_LEN = 0.39;
const ANKLE_HEIGHT = 0.095; // Distance from exact boot sole bottom (y=0) to ankle joint
const LATERAL_HIP = 0.125;

/** Shortest signed angle difference (-PI .. PI). */
function angleDiff(target: number, current: number): number {
  let d = (target - current) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/**
 * Analytic 2-bone knee IK in the leg's local sagittal plane (Y up, Z forward).
 * Returns hip pitch angle (x-rot) and knee pitch angle (x-rot) so the ankle hits target exactly.
 */
function solveLegIK(
  dy: number,
  dz: number
): { hipRotX: number; kneeRotX: number } {
  const maxReach = THIGH_LEN + SHIN_LEN - 0.008;
  const minReach = 0.16;
  const dist = THREE.MathUtils.clamp(Math.hypot(dy, dz), minReach, maxReach);

  // Law of cosines for knee bend angle (positive bend bends shin backward relative to thigh)
  const cosKnee = THREE.MathUtils.clamp(
    (dist * dist - THIGH_LEN * THIGH_LEN - SHIN_LEN * SHIN_LEN) / (2 * THIGH_LEN * SHIN_LEN),
    -1,
    1
  );
  const kneeBend = Math.acos(cosKnee);

  const cosAlpha = THREE.MathUtils.clamp(
    (THIGH_LEN * THIGH_LEN + dist * dist - SHIN_LEN * SHIN_LEN) / (2 * THIGH_LEN * dist),
    -1,
    1
  );
  const alpha = Math.acos(cosAlpha);

  // Angle from straight down (-Y) toward forward (+Z)
  const targetAngle = Math.atan2(dz, -dy);
  // In Three.js right-handed coords, rotating a downward limb (0, -L, 0) by -theta around X swings it toward +Z
  const thighForward = targetAngle + alpha;
  const hipRotX = -thighForward;
  const kneeRotX = kneeBend;

  return { hipRotX, kneeRotX };
}

export const LanternPilgrim: React.FC = () => {
  const rootRef = useRef<THREE.Group>(null);
  const pelvisRef = useRef<THREE.Group>(null);
  const torsoRef = useRef<THREE.Group>(null);
  const headRef = useRef<THREE.Group>(null);
  const leftHipRef = useRef<THREE.Group>(null);
  const leftKneeRef = useRef<THREE.Group>(null);
  const leftFootRef = useRef<THREE.Group>(null);
  const rightHipRef = useRef<THREE.Group>(null);
  const rightKneeRef = useRef<THREE.Group>(null);
  const rightFootRef = useRef<THREE.Group>(null);
  const lanternPivotRef = useRef<THREE.Group>(null);
  const lanternLightRef = useRef<THREE.PointLight>(null);
  const lanternCoreMatRef = useRef<THREE.MeshStandardMaterial>(null);

  const lastStrideIdxRef = useRef<number>(-1);
  const lanternColorTmp = useMemo(() => new THREE.Color('#FFBE6B'), []);
  const targetLanternColorTmp = useMemo(() => new THREE.Color('#FFBE6B'), []);
  const worldBootVec = useMemo(() => new THREE.Vector3(), []);
  const pbr = useMemo(() => getProceduralPBRSuite(), []);

  // Shader uniforms for cloak gentle wind ripple & climb sway
  const cloakUniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uSway: { value: 0.04 },
    }),
    []
  );

  // Build museum-grade sculptural Pilgrim geometries
  const geoms = useMemo(() => {
    // Draped outer terracotta cloak mantle (collar y=1.34 down to hem y=0.28)
    const cloakPts = [
      new THREE.Vector2(0.085, 1.36),
      new THREE.Vector2(0.19, 1.33),
      new THREE.Vector2(0.26, 1.21),
      new THREE.Vector2(0.275, 1.02),
      new THREE.Vector2(0.295, 0.78),
      new THREE.Vector2(0.355, 0.50),
      new THREE.Vector2(0.415, 0.28),
    ];
    const outerCloakGeo = new THREE.LatheGeometry(cloakPts, 28);
    // Subtle organic vertical drapery flutes around circumference
    const cPos = outerCloakGeo.attributes.position;
    for (let i = 0; i < cPos.count; i++) {
      const x = cPos.getX(i);
      const y = cPos.getY(i);
      const z = cPos.getZ(i);
      const theta = Math.atan2(z, x);
      const hemW = 1.0 - THREE.MathUtils.smoothstep(y, 0.30, 1.28);
      const flute = Math.sin(theta * 7.0) * 0.018 * hemW + Math.cos(theta * 3.0) * 0.012 * hemW;
      // Slightly flare backward (-Z) for noble *Journey* cape silhouette
      const backSweep = z < 0 ? 0.14 * hemW * (-z / Math.max(0.08, Math.hypot(x, z))) : -0.04 * hemW;
      const r = Math.hypot(x, z);
      if (r > 0.01) {
        const scale = (r + flute) / r;
        cPos.setX(i, x * scale);
        cPos.setZ(i, z * scale - backSweep);
      }
    }
    outerCloakGeo.computeVertexNormals();

    // Inner ivory tunic column (visible cleanly beneath cloak edge and between parted legs)
    const tunicPts = [
      new THREE.Vector2(0.08, 1.32),
      new THREE.Vector2(0.165, 1.18),
      new THREE.Vector2(0.18, 0.85),
      new THREE.Vector2(0.225, 0.52),
      new THREE.Vector2(0.265, 0.34),
    ];
    const innerTunicGeo = new THREE.LatheGeometry(tunicPts, 24);

    // Gold-braid hem trim ring hugging cloak bottom
    const hemTrimGeo = new THREE.TorusGeometry(0.415, 0.014, 10, 32);
    hemTrimGeo.rotateX(Math.PI * 0.5);

    // Sculptural layered alabaster shoulder cowl / mantle
    const cowlPts = [
      new THREE.Vector2(0.09, 1.44),
      new THREE.Vector2(0.19, 1.38),
      new THREE.Vector2(0.275, 1.28),
      new THREE.Vector2(0.305, 1.14),
      new THREE.Vector2(0.24, 1.10),
    ];
    const cowlGeo = new THREE.LatheGeometry(cowlPts, 28);

    // Smooth pointed alabaster hood silhouette (total Pilgrim height ≈ 1.72m!)
    const hoodPts = [
      new THREE.Vector2(0.0, 1.72),
      new THREE.Vector2(0.048, 1.69),
      new THREE.Vector2(0.105, 1.63),
      new THREE.Vector2(0.125, 1.54),
      new THREE.Vector2(0.118, 1.44),
      new THREE.Vector2(0.10, 1.38),
    ];
    const hoodGeo = new THREE.LatheGeometry(hoodPts, 24);
    // Elongate slightly backward for graceful draped hood crest
    const hPos = hoodGeo.attributes.position;
    for (let i = 0; i < hPos.count; i++) {
      const y = hPos.getY(i);
      const z = hPos.getZ(i);
      const topW = THREE.MathUtils.smoothstep(y, 1.42, 1.70);
      hPos.setZ(i, z - topW * 0.055);
    }
    hoodGeo.computeVertexNormals();

    // Dark recessed shadow inner visor cavity (poetic zero-uncanny face)
    const faceShadowGeo = new THREE.SphereGeometry(0.088, 16, 12);
    faceShadowGeo.scale(0.82, 1.08, 0.72);

    // Sculpted ankle boot whose SOLE sits strictly at local y = 0.0
    const bootShape = new THREE.Shape();
    bootShape.moveTo(-0.072, 0.0);
    bootShape.lineTo(0.145, 0.0);
    bootShape.quadraticCurveTo(0.175, 0.015, 0.165, 0.048);
    bootShape.lineTo(0.05, 0.095);
    bootShape.lineTo(0.042, 0.185);
    bootShape.lineTo(-0.068, 0.185);
    bootShape.lineTo(-0.078, 0.065);
    bootShape.closePath();
    const bootGeo = new THREE.ExtrudeGeometry(bootShape, {
      depth: 0.094,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.008,
      bevelSegments: 2,
    });
    // Orient so boot toe points along +Z and SOLE bottom sits strictly at y = 0.0!
    bootGeo.translate(0, 0, -0.047);
    bootGeo.rotateY(-Math.PI * 0.5);
    bootGeo.computeBoundingBox();
    bootGeo.translate(0, -bootGeo.boundingBox!.min.y, 0);

    // Curved brass lantern shepherd crook / arm hook
    const hookCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.18, 1.24, 0.04),
      new THREE.Vector3(-0.27, 1.12, 0.24),
      new THREE.Vector3(-0.30, 1.16, 0.44),
      new THREE.Vector3(-0.29, 1.25, 0.50),
    ]);
    const crookGeo = new THREE.TubeGeometry(hookCurve, 20, 0.014, 8, false);

    return {
      outerCloakGeo,
      innerTunicGeo,
      hemTrimGeo,
      cowlGeo,
      hoodGeo,
      faceShadowGeo,
      bootGeo,
      crookGeo,
    };
  }, []);

  // Cloak PBR material with subtle custom vertex wind ripple & climb sway
  const cloakMat = useMemo(() => {
    const mat = new THREE.MeshStandardMaterial({
      color: '#C76A4B',
      normalMap: pbr.plasterNormal,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughness: 0.88,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = cloakUniforms.uTime;
      shader.uniforms.uSway = cloakUniforms.uSway;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          /* glsl */ `
          #include <common>
          uniform float uTime;
          uniform float uSway;
          `
        )
        .replace(
          '#include <begin_vertex>',
          /* glsl */ `
          #include <begin_vertex>
          float hemWeight = 1.0 - smoothstep(0.28, 1.22, transformed.y);
          float ripple = sin(uTime * 2.2 + transformed.x * 5.2 + transformed.y * 2.4) * 0.028;
          float billow = cos(uTime * 1.45 + transformed.z * 4.5) * 0.018;
          transformed.x += ripple * hemWeight * (0.65 + uSway * 3.0);
          transformed.z -= (abs(billow) + uSway * 0.8) * hemWeight;
          `
        );
    };
    mat.customProgramCacheKey = () => 'lantern-pilgrim-cloak-sway-v1';
    return mat;
  }, [pbr.plasterNormal, cloakUniforms]);

  useFrame((state, delta) => {
    const root = rootRef.current;
    if (!root) return;

    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const progress = pilgrimTelemetry.progressFloors;
    const walkSpeed = pilgrimTelemetry.walkSpeed;
    const walkDir = pilgrimTelemetry.walkDirection;

    // 1. Compute continuous step pose & exact foot-on-tread IK
    const stepF = THREE.MathUtils.clamp(progress * STEPS_PER_FLOOR, 0, MAX_STEP);
    const isAtSanctuary = progress >= 18.88;
    const sanctuaryBlend = THREE.MathUtils.smoothstep(progress, 18.88, 18.99);

    const basePose = getStepSurfacePose(stepF);

    // Heading smoothly turns toward central 20F lectern (-PI/2) at Sanctuary arrival
    const targetYaw =
      isAtSanctuary
        ? basePose.tangentYaw + angleDiff(-Math.PI * 0.5, basePose.tangentYaw) * sanctuaryBlend
        : basePose.tangentYaw;

    root.position.set(basePose.x, basePose.treadTopY, basePose.z);
    root.rotation.set(0, targetYaw, 0);

    // Update shared non-reactive telemetry every frame
    pilgrimTelemetry.pilgrimPos[0] = basePose.x;
    pilgrimTelemetry.pilgrimPos[1] = basePose.treadTopY;
    pilgrimTelemetry.pilgrimPos[2] = basePose.z;
    pilgrimTelemetry.pilgrimYaw = targetYaw;

    // Foot target offsets relative to root (where root.y === basePose.treadTopY)
    const movingBlend = THREE.MathUtils.clamp(walkSpeed / 0.14, 0, 1);
    const strideBase = Math.floor(stepF);
    const phase = stepF - strideBase; // 0..1 across each step

    // Play tactile footstep chime when crossing integer tread boundary while moving
    if (movingBlend > 0.25 && strideBase !== lastStrideIdxRef.current && !isAtSanctuary) {
      lastStrideIdxRef.current = strideBase;
      const store = useWorldStore.getState();
      const floorRealm = store.worldPack.floors[basePose.floorIdx];
      if (floorRealm) {
        acoustics.playFootstep(floorRealm.artStyle);
      }
    }

    // Arc length per step along helix (~0.838m)
    const stepArc = (Math.PI * 2 * SPIRAL_CONFIG.stairRadius) / STEPS_PER_FLOOR;
    const stepRise = SPIRAL_CONFIG.floorHeight / STEPS_PER_FLOOR;

    // Compute exact planted vs swinging foot positions in root-local space (Y=0 is exact treadTopY)
    let leftY = 0;
    let leftZ = 0;
    let rightY = 0;
    let rightZ = 0;

    if (movingBlend < 0.04 || isAtSanctuary) {
      // Idle / Sanctuary stance: both boots cleanly planted flush on tread surface!
      leftY = 0;
      leftZ = 0.05;
      rightY = 0;
      rightZ = -0.05;
    } else {
      // Alternate left/right foot locked onto integer tread steps
      const isLeftPlanted = strideBase % 2 === 0;
      const plantedDeltaStep = strideBase - stepF; // <= 0
      const plantedZ = plantedDeltaStep * stepArc;
      const plantedY = getStepSurfacePose(strideBase).treadTopY - basePose.treadTopY;

      const fromStep = Math.max(0, strideBase - 1);
      const toStep = Math.min(MAX_STEP, strideBase + 1);
      const swingStepF = fromStep + (toStep - fromStep) * phase;
      const swingZ = (swingStepF - stepF) * stepArc;
      const baseSwingY =
        THREE.MathUtils.lerp(
          getStepSurfacePose(fromStep).treadTopY,
          getStepSurfacePose(toStep).treadTopY,
          phase
        ) - basePose.treadTopY;
      // Clean parabolic lift clearing stair nosings
      const liftY = Math.sin(phase * Math.PI) * (0.16 + stepRise * 0.15);
      const swingY = baseSwingY + liftY;

      if (isLeftPlanted) {
        leftY = plantedY;
        leftZ = plantedZ;
        rightY = THREE.MathUtils.lerp(-0.05, swingY, movingBlend);
        rightZ = THREE.MathUtils.lerp(-0.05, swingZ, movingBlend);
      } else {
        rightY = plantedY;
        rightZ = plantedZ;
        leftY = THREE.MathUtils.lerp(0.05, swingY, movingBlend);
        leftZ = THREE.MathUtils.lerp(0.05, swingZ, movingBlend);
      }
    }

    // Ensure pelvis hip height smoothly bobs while keeping both legs reachable
    const lowestFootY = Math.min(leftY, rightY);
    const highestFootY = Math.max(leftY, rightY);
    const idleBreath = Math.sin(t * 2.1) * 0.012;
    const walkBob = Math.sin(phase * Math.PI * 2) * 0.022 * movingBlend;
    const hipBaseY = THREE.MathUtils.clamp(
      0.81 + walkBob + idleBreath * (1 - movingBlend),
      lowestFootY + 0.68,
      highestFootY + 0.84
    );

    if (pelvisRef.current) {
      pelvisRef.current.position.set(0, hipBaseY, 0);
      pelvisRef.current.rotation.z = Math.sin(phase * Math.PI) * (strideBase % 2 === 0 ? 0.03 : -0.03) * movingBlend;
    }

    // Solve 2-bone IK for left & right legs
    const lIK = solveLegIK(leftY + ANKLE_HEIGHT - hipBaseY, leftZ);
    const rIK = solveLegIK(rightY + ANKLE_HEIGHT - hipBaseY, rightZ);

    if (leftHipRef.current && leftKneeRef.current && leftFootRef.current) {
      leftHipRef.current.position.set(LATERAL_HIP, 0, 0);
      leftHipRef.current.rotation.x = lIK.hipRotX;
      leftKneeRef.current.rotation.x = lIK.kneeRotX;
      // Keep boot sole strictly horizontal flush with tread top!
      leftFootRef.current.rotation.x = -(lIK.hipRotX + lIK.kneeRotX);
    }

    if (rightHipRef.current && rightKneeRef.current && rightFootRef.current) {
      rightHipRef.current.position.set(-LATERAL_HIP, 0, 0);
      rightHipRef.current.rotation.x = rIK.hipRotX;
      rightKneeRef.current.rotation.x = rIK.kneeRotX;
      rightFootRef.current.rotation.x = -(rIK.hipRotX + rIK.kneeRotX);
    }

    // Subtle forward torso lean while climbing + gentle head look-around when idle
    if (torsoRef.current) {
      const targetLean = movingBlend * 0.14 * walkDir;
      torsoRef.current.rotation.x = THREE.MathUtils.lerp(torsoRef.current.rotation.x, targetLean, Math.min(dt * 8, 1));
    }
    if (headRef.current) {
      const idleLook = Math.sin(t * 0.65) * 0.14 * (1 - movingBlend);
      const idlePitch = Math.sin(t * 0.9) * 0.035;
      headRef.current.rotation.y = THREE.MathUtils.lerp(headRef.current.rotation.y, idleLook, Math.min(dt * 5, 1));
      headRef.current.rotation.x = idlePitch - movingBlend * 0.05;
    }

    // Update cloak wind shader uniforms
    cloakUniforms.uTime.value = t;
    cloakUniforms.uSway.value = THREE.MathUtils.lerp(
      cloakUniforms.uSway.value,
      0.035 + movingBlend * 0.095,
      Math.min(dt * 6, 1)
    );

    // Gimbal lantern gentle pendulum sway + realm-tinted warm flicker pointLight
    if (lanternPivotRef.current) {
      const swingX = Math.sin(t * 3.1) * (0.04 + movingBlend * 0.14) - movingBlend * 0.08 * walkDir;
      const swingZ = Math.cos(t * 2.2) * (0.03 + movingBlend * 0.08);
      lanternPivotRef.current.rotation.x = swingX;
      lanternPivotRef.current.rotation.z = swingZ;
    }

    const store = useWorldStore.getState();
    const realm = store.worldPack.floors[basePose.floorIdx];
    if (realm) {
      targetLanternColorTmp.set(realm.atmosphere.lanternColor);
      lanternColorTmp.lerp(targetLanternColorTmp, Math.min(dt * 4, 1));
      const flicker = 1.0 + Math.sin(t * 7.3) * 0.04 + Math.cos(t * 13.1) * 0.025;
      const lightStrength = realm.atmosphere.isLightBg ? 3.2 : 9.5;
      if (lanternLightRef.current) {
        lanternLightRef.current.color.copy(lanternColorTmp);
        lanternLightRef.current.intensity = lightStrength * flicker;
      }
      if (lanternCoreMatRef.current) {
        lanternCoreMatRef.current.emissive.copy(lanternColorTmp);
        lanternCoreMatRef.current.emissiveIntensity = 1.45 * flicker;
      }
    }

    // Suppress unused variable warning for future raycast anchor
    worldBootVec.set(basePose.x, basePose.treadTopY, basePose.z);
  });

  return (
    <group ref={rootRef} name="lantern-pilgrim">
      {/* Articulated Pelvis Pivot */}
      <group ref={pelvisRef} position={[0, 0.81, 0]}>
        {/* LEFT LEG (+X in +Z-forward local space) */}
        <group ref={leftHipRef} position={[LATERAL_HIP, 0, 0]}>
          <mesh position={[0, -THIGH_LEN * 0.5, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.054, THIGH_LEN, 12]} />
            <meshStandardMaterial color="#38312B" roughness={0.86} metalness={0.05} />
          </mesh>
          <group ref={leftKneeRef} position={[0, -THIGH_LEN, 0]}>
            <mesh>
              <sphereGeometry args={[0.052, 12, 10]} />
              <meshStandardMaterial color="#2E2924" roughness={0.84} />
            </mesh>
            <mesh position={[0, -SHIN_LEN * 0.5, 0]} castShadow>
              <cylinderGeometry args={[0.05, 0.042, SHIN_LEN, 12]} />
              <meshStandardMaterial color="#2E2924" roughness={0.84} metalness={0.06} />
            </mesh>
            <group ref={leftFootRef} position={[0, -SHIN_LEN, 0]}>
              <mesh geometry={geoms.bootGeo} position={[0, -ANKLE_HEIGHT, 0]} castShadow receiveShadow>
                <meshStandardMaterial color="#2A2622" roughness={0.76} metalness={0.14} />
              </mesh>
            </group>
          </group>
        </group>

        {/* RIGHT LEG (-X in +Z-forward local space) */}
        <group ref={rightHipRef} position={[-LATERAL_HIP, 0, 0]}>
          <mesh position={[0, -THIGH_LEN * 0.5, 0]} castShadow>
            <cylinderGeometry args={[0.068, 0.054, THIGH_LEN, 12]} />
            <meshStandardMaterial color="#38312B" roughness={0.86} metalness={0.05} />
          </mesh>
          <group ref={rightKneeRef} position={[0, -THIGH_LEN, 0]}>
            <mesh>
              <sphereGeometry args={[0.052, 12, 10]} />
              <meshStandardMaterial color="#2E2924" roughness={0.84} />
            </mesh>
            <mesh position={[0, -SHIN_LEN * 0.5, 0]} castShadow>
              <cylinderGeometry args={[0.05, 0.042, SHIN_LEN, 12]} />
              <meshStandardMaterial color="#2E2924" roughness={0.84} metalness={0.06} />
            </mesh>
            <group ref={rightFootRef} position={[0, -SHIN_LEN, 0]}>
              <mesh geometry={geoms.bootGeo} position={[0, -ANKLE_HEIGHT, 0]} castShadow receiveShadow>
                <meshStandardMaterial color="#2A2622" roughness={0.76} metalness={0.14} />
              </mesh>
            </group>
          </group>
        </group>

        {/* Torso + Layered Cloak + Alabaster Hood + Gimbal Lantern (offset so cloak y matches full 1.72m figure) */}
        <group ref={torsoRef} position={[0, -0.81, 0]}>
          {/* Inner Ivory Tunic */}
          <mesh geometry={geoms.innerTunicGeo} castShadow receiveShadow>
            <meshStandardMaterial
              color="#ECE5D8"
              normalMap={pbr.plasterNormal}
              normalScale={new THREE.Vector2(0.18, 0.18)}
              roughness={0.88}
              metalness={0.0}
              side={THREE.DoubleSide}
            />
          </mesh>

          {/* Outer Terracotta Wind-Rippled Cloak */}
          <mesh geometry={geoms.outerCloakGeo} material={cloakMat} castShadow receiveShadow />

          {/* Brushed-Gold Hem Trim */}
          <mesh geometry={geoms.hemTrimGeo} position={[0, 0.285, -0.04]}>
            <meshStandardMaterial color="#D4AF63" roughness={0.32} metalness={0.86} />
          </mesh>

          {/* Layered Sculptural Ivory Shoulder Cowl */}
          <mesh geometry={geoms.cowlGeo} castShadow receiveShadow>
            <meshStandardMaterial color="#F0EAE0" roughness={0.82} metalness={0.02} side={THREE.DoubleSide} />
          </mesh>

          {/* Brass Cloak Clasp */}
          <mesh position={[0, 1.31, 0.195]}>
            <cylinderGeometry args={[0.036, 0.036, 0.022, 16]} />
            <meshStandardMaterial color="#D4AF63" roughness={0.28} metalness={0.88} />
          </mesh>

          {/* Sculpted Matte Alabaster Hood & Shadow Cowl */}
          <group ref={headRef}>
            <mesh geometry={geoms.hoodGeo} castShadow receiveShadow>
              <meshStandardMaterial color="#F3EFE6" roughness={0.78} metalness={0.0} />
            </mesh>
            <mesh geometry={geoms.faceShadowGeo} position={[0, 1.52, 0.072]}>
              <meshStandardMaterial color="#181512" roughness={0.95} metalness={0.0} />
            </mesh>
          </group>

          {/* Right Arm + Brass Shepherd Crook + Suspended Gimbal Lantern */}
          <mesh geometry={geoms.crookGeo} castShadow>
            <meshStandardMaterial color="#C6A96C" roughness={0.32} metalness={0.86} />
          </mesh>
          <mesh position={[-0.22, 1.18, 0.14]} rotation={[Math.PI * 0.34, -0.35, 0]} castShadow>
            <cylinderGeometry args={[0.048, 0.036, 0.32, 12]} />
            <meshStandardMaterial color="#C76A4B" roughness={0.86} />
          </mesh>

          <group ref={lanternPivotRef} position={[-0.29, 1.24, 0.50]}>
            {/* Hanging brass bail */}
            <mesh position={[0, -0.055, 0]}>
              <cylinderGeometry args={[0.008, 0.008, 0.11, 8]} />
              <meshStandardMaterial color="#D4AF63" roughness={0.28} metalness={0.88} />
            </mesh>
            {/* Outer gimbal ring */}
            <mesh position={[0, -0.20, 0]} rotation={[0, Math.PI * 0.25, 0]}>
              <torusGeometry args={[0.135, 0.011, 8, 24]} />
              <meshStandardMaterial color="#C6A96C" roughness={0.28} metalness={0.88} />
            </mesh>
            {/* Domed brass cap */}
            <mesh position={[0, -0.115, 0]}>
              <coneGeometry args={[0.095, 0.068, 6]} />
              <meshStandardMaterial color="#C6A96C" roughness={0.3} metalness={0.86} />
            </mesh>
            {/* Base cup */}
            <mesh position={[0, -0.285, 0]}>
              <cylinderGeometry args={[0.072, 0.054, 0.036, 6]} />
              <meshStandardMaterial color="#C6A96C" roughness={0.32} metalness={0.86} />
            </mesh>
            {/* 6 Hexagonal brass cage mullions */}
            {[0, 1, 2, 3, 4, 5].map((m) => {
              const a = (m / 6) * Math.PI * 2;
              return (
                <mesh key={`mul-${m}`} position={[Math.cos(a) * 0.074, -0.20, Math.sin(a) * 0.074]}>
                  <cylinderGeometry args={[0.007, 0.007, 0.15, 6]} />
                  <meshStandardMaterial color="#D4AF63" roughness={0.3} metalness={0.88} />
                </mesh>
              );
            })}
            {/* Warm luminous glass core */}
            <mesh position={[0, -0.20, 0]}>
              <cylinderGeometry args={[0.056, 0.052, 0.13, 12]} />
              <meshStandardMaterial
                ref={lanternCoreMatRef}
                color="#FFF5D9"
                emissive="#FFBE6B"
                emissiveIntensity={1.45}
                roughness={0.18}
                metalness={0.0}
              />
            </mesh>
            {/* Real local pointLight illuminating stair treads & oak shelves */}
            <pointLight
              ref={lanternLightRef}
              position={[0, -0.20, 0]}
              color="#FFBE6B"
              intensity={6.5}
              distance={11.5}
              decay={1.8}
            />
          </group>
        </group>
      </group>
    </group>
  );
};
