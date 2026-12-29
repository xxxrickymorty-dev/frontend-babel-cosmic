import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import {
  SPIRAL_CONFIG,
  getStepSurfacePose,
  pilgrimTelemetry,
} from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';

const FH = SPIRAL_CONFIG.floorHeight;
const STEPS_PER_FLOOR = SPIRAL_CONFIG.stepsPerFloor;
const MAX_PROGRESS = SPIRAL_CONFIG.totalFloors - 1; // 19.0
const SANCTUARY_Y = SPIRAL_CONFIG.sanctuaryY;

interface PresetPose {
  progressFloors: number;
  floorIdx: number;
  camPos: [number, number, number];
  target: [number, number, number];
}

function buildFollowHeroPose(floorFloat: number): PresetPose {
  const stepPose = getStepSurfacePose(floorFloat * STEPS_PER_FLOOR);
  const a = stepPose.angleRad;
  // Trailing 3.6m behind Pilgrim along the curved helix, cleanly inside r=6.19m low credenza for wide open sky panorama
  const camA = a - 0.68;
  const camR = 5.65;
  const camY = stepPose.treadTopY + 2.02;
  const lookA = a + 0.38;
  const lookR = 5.35;
  const lookY = stepPose.treadTopY + 1.72;
  return {
    progressFloors: floorFloat,
    floorIdx: Math.min(MAX_PROGRESS, Math.floor(floorFloat)),
    camPos: [Math.cos(camA) * camR, camY, Math.sin(camA) * camR],
    target: [Math.cos(lookA) * lookR, lookY, Math.sin(lookA) * lookR],
  };
}

function buildLowGroundingPose(floorFloat: number): PresetPose {
  const stepPose = getStepSurfacePose(floorFloat * STEPS_PER_FLOOR);
  const a = stepPose.angleRad;
  // Low open-corridor shot right down the stair centerline verifying millimeter boot-on-tread grounding (zero rail slicing!)
  const camA = a - 0.56;
  const camR = 5.02;
  return {
    progressFloors: floorFloat,
    floorIdx: Math.min(MAX_PROGRESS, Math.floor(floorFloat)),
    camPos: [Math.cos(camA) * camR, stepPose.treadTopY + 0.44, Math.sin(camA) * camR],
    target: [stepPose.x, stepPose.treadTopY + 0.62, stepPose.z],
  };
}

function buildActPortalPose(portalNum: number, side: 'before' | 'after'): PresetPose {
  const boundaryFloor = portalNum * 4; // 1->4 (4F->5F), 2->8 (8F->9F), 3->12 (12F->13F), 4->16 (16F->17F)
  const boundaryAngle = boundaryFloor * SPIRAL_CONFIG.turnsPerFloor * Math.PI * 2;
  if (side === 'before') {
    const prog = boundaryFloor - 0.08;
    const p = getStepSurfacePose(prog * STEPS_PER_FLOOR);
    const camA = p.angleRad - 0.50;
    const camR = 3.72;
    // Matches the original 4F->5F portal_arch framing across all 4 Act Portals
    const targetA = boundaryAngle + 0.252;
    const targetR = 5.42;
    return {
      progressFloors: prog,
      floorIdx: boundaryFloor - 1,
      camPos: [Math.cos(camA) * camR, p.treadTopY + 1.66, Math.sin(camA) * camR],
      target: [Math.cos(targetA) * targetR, boundaryFloor * FH + 1.92, Math.sin(targetA) * targetR],
    };
  }
  const prog = boundaryFloor + 0.08;
  const p = getStepSurfacePose(prog * STEPS_PER_FLOOR);
  // Positioned right along the stair centerline inside the open arch vault (r=4.8, clear [3.76..5.84])
  const camA = p.angleRad - 0.50;
  const camR = 4.82;
  const lookA = p.angleRad + 0.38;
  const lookR = 5.32;
  return {
    progressFloors: prog,
    floorIdx: boundaryFloor,
    camPos: [Math.cos(camA) * camR, p.treadTopY + 1.68, Math.sin(camA) * camR],
    target: [Math.cos(lookA) * lookR, p.treadTopY + 1.70, Math.sin(lookA) * lookR],
  };
}

function resolveCameraPreset(presetId: string | null): PresetPose | null {
  if (!presetId) return null;
  if (presetId === '20f_hero') {
    // Strictly inside 20F Sanctuary inner ring framing Pilgrim (-30 deg), glowing lantern cleanly silhouetted in profile (-26 deg), and central lectern (+22 deg) under 64 coffers!
    return {
      progressFloors: 19.0,
      floorIdx: 19,
      camPos: [3.35, SANCTUARY_Y + 2.02, -4.75],
      target: [2.25, SANCTUARY_Y + 2.08, 0.0],
    };
  }
  if (presetId === '20f_low') {
    // Strictly inside 20F inner ring verifying Pilgrim boots & lectern sit flush on rotunda travertine floor
    return {
      progressFloors: 19.0,
      floorIdx: 19,
      camPos: [2.85, SANCTUARY_Y + 0.62, -4.25],
      target: [2.1, SANCTUARY_Y + 0.92, 0.0],
    };
  }
  const heroMatch = /^(\d{1,2})f_hero$/.exec(presetId);
  if (heroMatch) {
    const n = Number(heroMatch[1]);
    if (n >= 1 && n <= 19) return buildFollowHeroPose(n - 1 + 0.22);
  }
  const midMatch = /^(\d{1,2})f_mid$/.exec(presetId);
  if (midMatch) {
    const n = Number(midMatch[1]);
    if (n >= 1 && n <= 19) return buildFollowHeroPose(n - 1 + 0.55);
  }
  const lateMatch = /^(\d{1,2})f_late$/.exec(presetId);
  if (lateMatch) {
    const n = Number(lateMatch[1]);
    if (n >= 1 && n <= 19) return buildFollowHeroPose(n - 1 + 0.85);
    if (n === 20) return resolveCameraPreset('20f_hero');
  }
  const lowMatch = /^(\d{1,2})f_low$/.exec(presetId);
  if (lowMatch) {
    const n = Number(lowMatch[1]);
    if (n >= 1 && n <= 19) return buildLowGroundingPose(n - 1 + 0.22);
  }
  const portalMatch = /^portal_([1-4])_(before|after)$/.exec(presetId);
  if (portalMatch) {
    return buildActPortalPose(Number(portalMatch[1]), portalMatch[2] as 'before' | 'after');
  }
  switch (presetId) {
    case '7f_closeup': {
      // Downhill along exact open stair centerline (cam is 1.03m ABOVE local tread, strictly inside [4.08..5.52] rail corridor -> ZERO riser/baluster occlusion!)
      const p = getStepSurfacePose(6.22 * STEPS_PER_FLOOR);
      const a = p.angleRad;
      const camA = a - 0.62;
      const camR = 4.92;
      return {
        progressFloors: 6.22,
        floorIdx: 6,
        camPos: [Math.cos(camA) * camR, p.treadTopY + 0.86, Math.sin(camA) * camR],
        target: [p.x, p.treadTopY + 0.86, p.z],
      };
    }
    case 'portal_arch':
      // Balanced hero framing: Pilgrim poised before BOTH carved sandstone piers of 4F->5F Act II Portal veil opening toward the Ukiyo-e world!
      return buildActPortalPose(1, 'before');
    default:
      return null;
  }
}

export const PilgrimCameraRig: React.FC = () => {
  const { camera, gl, size } = useThree();
  const controlsRef = useRef<OrbitControlsImpl>(null);

  const keysRef = useRef({ up: false, down: false });
  const twoFingerYRef = useRef<number | null>(null);
  const isLockedRef = useRef(false);
  const lockedPoseRef = useRef<PresetPose | null>(null);
  const isDraggingRef = useRef(false);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const orbitOffsetRef = useRef({ yaw: 0, pitch: 0, distScale: 1.0 });
  const desiredCamPosRef = useRef(new THREE.Vector3());
  const desiredLookAtRef = useRef(new THREE.Vector3());
  const smoothedLookAtRef = useRef(new THREE.Vector3());
  const initializedRef = useRef(false);
  const prevModeRef = useRef<'pilgrim' | 'free'>('pilgrim');

  const cameraMode = useWorldStore((s) => s.cameraMode);
  const xrSessionActive = useWorldStore((s) => s.xrSessionActive);

  // Snap to ?cam= preset or default opening 1F Pilgrim shot on mount
  useEffect(() => {
    const camParam =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('cam')
        : null;
    const preset = resolveCameraPreset(camParam);
    const pose = preset ?? buildFollowHeroPose(0.18);

    isLockedRef.current = preset !== null;
    lockedPoseRef.current = preset;
    orbitOffsetRef.current = { yaw: 0, pitch: 0, distScale: 1.0 };

    pilgrimTelemetry.progressFloors = pose.progressFloors;
    pilgrimTelemetry.targetProgressFloors = pose.progressFloors;
    pilgrimTelemetry.altitudeY = pose.progressFloors * FH;
    pilgrimTelemetry.currentFloorIndex = pose.floorIdx;
    pilgrimTelemetry.walkSpeed = 0;
    pilgrimTelemetry.emit();

    camera.position.set(...pose.camPos);
    smoothedLookAtRef.current.set(...pose.target);
    camera.lookAt(smoothedLookAtRef.current);
    initializedRef.current = true;

    useWorldStore.getState().setCurrentFloorIndex(pose.floorIdx);
  }, [camera]);

  // Input listeners: wheel, W/S, arrows, pointer orbit offset in pilgrim mode, two-finger vertical drag
  useEffect(() => {
    const dom = gl.domElement;

    const unlockCamera = () => {
      if (isLockedRef.current) {
        isLockedRef.current = false;
        lockedPoseRef.current = null;
      }
    };

    const handleWheel = (e: WheelEvent) => {
      const store = useWorldStore.getState();
      if (store.activeBookId !== null) return;
      e.preventDefault();
      unlockCamera();

      if (store.autoClimb) {
        store.toggleAutoClimb(false);
      }

      if (e.shiftKey || e.ctrlKey) {
        orbitOffsetRef.current.distScale = THREE.MathUtils.clamp(
          orbitOffsetRef.current.distScale + e.deltaY * 0.0018,
          0.65,
          1.95
        );
        return;
      }

      // Scroll down = climb UP the Tower of Babel; scroll up = descend gently
      const deltaFloors = e.deltaY * 0.00085;
      pilgrimTelemetry.targetProgressFloors = THREE.MathUtils.clamp(
        pilgrimTelemetry.targetProgressFloors + deltaFloors,
        0,
        MAX_PROGRESS
      );
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        unlockCamera();
        keysRef.current.up = true;
      } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
        unlockCamera();
        keysRef.current.down = true;
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        keysRef.current.up = false;
      } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
        keysRef.current.down = false;
      }
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (useWorldStore.getState().cameraMode !== 'pilgrim') return;
      if (e.button !== 0) return;
      isDraggingRef.current = true;
      dragStartRef.current = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current || !dragStartRef.current) return;
      if (useWorldStore.getState().cameraMode !== 'pilgrim') return;
      const dx = e.clientX - dragStartRef.current.x;
      const dy = e.clientY - dragStartRef.current.y;
      if (Math.hypot(dx, dy) > 2) {
        unlockCamera();
      }
      dragStartRef.current = { x: e.clientX, y: e.clientY };
      orbitOffsetRef.current.yaw -= dx * 0.0055;
      orbitOffsetRef.current.pitch = THREE.MathUtils.clamp(
        orbitOffsetRef.current.pitch + dy * 0.0045,
        -0.42,
        0.55
      );
    };

    const handlePointerUp = () => {
      isDraggingRef.current = false;
      dragStartRef.current = null;
    };

    const getTwoFingerAvgY = (touches: TouchList) =>
      (touches[0].clientY + touches[1].clientY) * 0.5;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        twoFingerYRef.current = getTwoFingerAvgY(e.touches);
      } else {
        twoFingerYRef.current = null;
      }
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length !== 2) {
        twoFingerYRef.current = null;
        return;
      }
      const avgY = getTwoFingerAvgY(e.touches);
      if (twoFingerYRef.current === null) {
        twoFingerYRef.current = avgY;
        return;
      }
      e.preventDefault();
      const dragDeltaPx = twoFingerYRef.current - avgY;
      twoFingerYRef.current = avgY;
      if (Math.abs(dragDeltaPx) < 0.1) return;
      unlockCamera();
      if (useWorldStore.getState().autoClimb) {
        useWorldStore.getState().toggleAutoClimb(false);
      }
      pilgrimTelemetry.targetProgressFloors = THREE.MathUtils.clamp(
        pilgrimTelemetry.targetProgressFloors + dragDeltaPx * 0.0035,
        0,
        MAX_PROGRESS
      );
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) twoFingerYRef.current = null;
    };

    dom.addEventListener('wheel', handleWheel, { passive: false });
    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerup', handlePointerUp);
    dom.addEventListener('touchstart', handleTouchStart, { passive: true });
    dom.addEventListener('touchmove', handleTouchMove, { passive: false });
    dom.addEventListener('touchend', handleTouchEnd, { passive: true });
    dom.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      dom.removeEventListener('wheel', handleWheel);
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      dom.removeEventListener('touchstart', handleTouchStart);
      dom.removeEventListener('touchmove', handleTouchMove);
      dom.removeEventListener('touchend', handleTouchEnd);
      dom.removeEventListener('touchcancel', handleTouchEnd);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [gl]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const store = useWorldStore.getState();

    // Adapt portrait mobile aspect (< 0.78, e.g. 390×844) so Pilgrim frames cleanly; desktop 100% unchanged
    const aspect = size.width / Math.max(1, size.height);
    const portraitAmt = aspect < 0.78 ? Math.min(1, (0.78 - aspect) / 0.34) : 0;
    if (camera instanceof THREE.PerspectiveCamera) {
      const targetFov = store.debugSettings.cameraFov + portraitAmt * 10;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov = targetFov;
        camera.updateProjectionMatrix();
      }
    }

    // 1. Handle cameraJumpRequest from DirectorDebugPanel / UI
    const jumpReq = store.cameraJumpRequest;
    if (jumpReq) {
      store.clearCameraJump();
      if (jumpReq.presetId === 'unlock') {
        isLockedRef.current = false;
        lockedPoseRef.current = null;
      } else {
        const preset = resolveCameraPreset(jumpReq.presetId);
        if (preset) {
          isLockedRef.current = true;
          lockedPoseRef.current = preset;
          orbitOffsetRef.current = { yaw: 0, pitch: 0, distScale: 1.0 };
          pilgrimTelemetry.progressFloors = preset.progressFloors;
          pilgrimTelemetry.targetProgressFloors = preset.progressFloors;
          pilgrimTelemetry.altitudeY = preset.progressFloors * FH;
          pilgrimTelemetry.currentFloorIndex = preset.floorIdx;
          pilgrimTelemetry.walkSpeed = 0;
          pilgrimTelemetry.emit();
          camera.position.set(...preset.camPos);
          smoothedLookAtRef.current.set(...preset.target);
          camera.lookAt(smoothedLookAtRef.current);
          if (controlsRef.current) {
            controlsRef.current.target.copy(smoothedLookAtRef.current);
            controlsRef.current.update();
          }
          store.setCurrentFloorIndex(preset.floorIdx);
        }
      }
    }

    // 2. Consume external scrub / floor jump requests (e.g., AltitudeRuler)
    if (pilgrimTelemetry.requestedProgressFloors !== null) {
      const req = THREE.MathUtils.clamp(
        pilgrimTelemetry.requestedProgressFloors,
        0,
        MAX_PROGRESS
      );
      pilgrimTelemetry.requestedProgressFloors = null;
      isLockedRef.current = false;
      lockedPoseRef.current = null;
      if (store.autoClimb) store.toggleAutoClimb(false);
      pilgrimTelemetry.targetProgressFloors = req;
    }

    // 3. Autonomous climb or keyboard climb
    if (store.autoClimb && store.activeBookId === null) {
      isLockedRef.current = false;
      lockedPoseRef.current = null;
      const climbRate = 0.085 * (store.pilgrimSpeed || 1);
      if (pilgrimTelemetry.targetProgressFloors >= MAX_PROGRESS - 0.005) {
        store.toggleAutoClimb(false);
      } else {
        pilgrimTelemetry.targetProgressFloors = THREE.MathUtils.clamp(
          pilgrimTelemetry.targetProgressFloors + dt * climbRate,
          0,
          MAX_PROGRESS
        );
      }
    } else if (store.activeBookId === null) {
      const moveDir = (keysRef.current.up ? 1 : 0) - (keysRef.current.down ? 1 : 0);
      if (moveDir !== 0) {
        const keyRate = 0.16 * (store.pilgrimSpeed || 1);
        pilgrimTelemetry.targetProgressFloors = THREE.MathUtils.clamp(
          pilgrimTelemetry.targetProgressFloors + moveDir * dt * keyRate,
          0,
          MAX_PROGRESS
        );
      }
    }

    // 4. Interpolate progressFloors smoothly (snappy fast flight on long ruler jumps so 1F->20F arrives reliably < 1.0s even under slow software WebGL)
    const prevProg = pilgrimTelemetry.progressFloors;
    const diff = pilgrimTelemetry.targetProgressFloors - prevProg;
    let nextProg = prevProg;
    if (!isLockedRef.current && Math.abs(diff) > 0.0001) {
      if (Math.abs(diff) < 0.04) {
        nextProg = pilgrimTelemetry.targetProgressFloors;
      } else if (Math.abs(diff) > 2.5) {
        const step = Math.sign(diff) * Math.max(Math.abs(diff) * Math.min(dt * 10.5, 0.85), Math.abs(diff) * 0.28);
        nextProg = Math.abs(step) >= Math.abs(diff)
          ? pilgrimTelemetry.targetProgressFloors
          : prevProg + step;
      } else {
        const lerpSpeed = Math.abs(diff) > 1.2 ? 9.0 : 7.0;
        nextProg = THREE.MathUtils.lerp(prevProg, pilgrimTelemetry.targetProgressFloors, Math.min(dt * lerpSpeed, 1));
      }
    } else if (lockedPoseRef.current) {
      nextProg = lockedPoseRef.current.progressFloors;
    }

    const deltaProg = nextProg - prevProg;
    const instantSpeed = dt > 1e-4 ? Math.abs(deltaProg) / dt : 0;
    pilgrimTelemetry.progressFloors = nextProg;
    pilgrimTelemetry.altitudeY = nextProg * FH;
    pilgrimTelemetry.walkSpeed = THREE.MathUtils.lerp(
      pilgrimTelemetry.walkSpeed,
      Math.min(instantSpeed, 0.35),
      Math.min(dt * 10, 1)
    );
    if (Math.abs(deltaProg) > 1e-5) {
      pilgrimTelemetry.walkDirection = deltaProg >= 0 ? 1 : -1;
    } else {
      pilgrimTelemetry.walkDirection = 0;
    }

    const discreteFloor = lockedPoseRef.current && isLockedRef.current
      ? lockedPoseRef.current.floorIdx
      : THREE.MathUtils.clamp(Math.floor(nextProg + 0.02), 0, MAX_PROGRESS);

    pilgrimTelemetry.currentFloorIndex = discreteFloor;
    pilgrimTelemetry.emit();

    if (store.currentFloorIndex !== discreteFloor) {
      store.setCurrentFloorIndex(discreteFloor);
    }

    // 5. Camera positioning (yield completely to headset 6DoF & <XROrigin> while inside WebXR!)
    if (store.xrSessionActive) return;

    if (isLockedRef.current && lockedPoseRef.current) {
      const lp = lockedPoseRef.current;
      camera.position.set(...lp.camPos);
      smoothedLookAtRef.current.set(...lp.target);
      camera.lookAt(smoothedLookAtRef.current);
      if (controlsRef.current) {
        controlsRef.current.target.copy(smoothedLookAtRef.current);
      }
      return;
    }

    if (store.cameraMode === 'free') {
      // Classic wide orbital view around current floor center
      if (controlsRef.current) {
        const targetY = nextProg * FH + 1.8;
        if (prevModeRef.current !== 'free') {
          controlsRef.current.target.set(0, targetY, 0);
          prevModeRef.current = 'free';
        } else {
          controlsRef.current.target.y = THREE.MathUtils.lerp(
            controlsRef.current.target.y,
            targetY,
            Math.min(dt * 5, 1)
          );
        }
        controlsRef.current.update();
      }
      return;
    }
    prevModeRef.current = 'pilgrim';

    // Default 'pilgrim' trailing 3/4 low-angle follow camera
    const p = getStepSurfacePose(nextProg * STEPS_PER_FLOOR);
    const orbit = orbitOffsetRef.current;

    if (nextProg >= 18.88) {
      // Smoothly transition into grand 20F Sanctuary dome framing
      const blend = THREE.MathUtils.smoothstep(nextProg, 18.88, 18.99);
      const basePose = buildFollowHeroPose(nextProg);
      const sancCam = new THREE.Vector3(3.35, SANCTUARY_Y + 2.02, -4.75);
      const sancLook = new THREE.Vector3(2.25, SANCTUARY_Y + 2.08, 0.0);
      desiredCamPosRef.current
        .set(...basePose.camPos)
        .lerp(sancCam, blend);
      desiredLookAtRef.current
        .set(...basePose.target)
        .lerp(sancLook, blend);
    } else {
      const distScale = orbit.distScale;
      const baseAngle = p.angleRad - (0.68 + portraitAmt * 0.14) * distScale + orbit.yaw;
      const camR = THREE.MathUtils.clamp(5.65 + (distScale - 1.0) * 0.85, 4.9, 6.02);
      const camY = p.treadTopY + 2.02 + portraitAmt * 0.18 + Math.sin(orbit.pitch) * 2.15;

      const lookAngle = p.angleRad + 0.38;
      desiredCamPosRef.current.set(
        Math.cos(baseAngle) * camR,
        camY,
        Math.sin(baseAngle) * camR
      );
      desiredLookAtRef.current.set(
        Math.cos(lookAngle) * 5.35,
        p.treadTopY + 1.72,
        Math.sin(lookAngle) * 5.35
      );
    }

    if (!initializedRef.current) {
      camera.position.copy(desiredCamPosRef.current);
      smoothedLookAtRef.current.copy(desiredLookAtRef.current);
      initializedRef.current = true;
    } else {
      const camLerp = Math.min(dt * 6.5, 1);
      camera.position.lerp(desiredCamPosRef.current, camLerp);
      smoothedLookAtRef.current.lerp(desiredLookAtRef.current, camLerp);
    }
    camera.lookAt(smoothedLookAtRef.current);
  });

  // Render OrbitControls exclusively in desktop 'free' camera mode
  if (cameraMode !== 'free' || xrSessionActive) return null;

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      enableZoom
      enablePan={false}
      minDistance={5.5}
      maxDistance={30}
      maxPolarAngle={Math.PI * 0.78}
      minPolarAngle={Math.PI * 0.14}
    />
  );
};
