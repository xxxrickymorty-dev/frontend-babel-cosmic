import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { getFloorCameraPose, getHelixDatumY } from '../data/floors';
import { useDirectorStore } from '../store/useDirectorStore';
import { cameraTelemetry, useLibraryStore } from '../store/useLibraryStore';
import { VISUAL_TOKENS } from './visualTokens';

const FH = VISUAL_TOKENS.spiral.floorHeight;
const SANCTUARY_Y = (VISUAL_TOKENS.spiral.totalFloors - 1) * FH;
const MIN_ALTITUDE_Y = 2.4;
const MAX_ALTITUDE_Y = SANCTUARY_Y + 3.2;

interface CameraPresetPose {
  floorIdx: number;
  camPos: [number, number, number];
  target: [number, number, number];
}

function resolveCameraPreset(camParam: string | null): CameraPresetPose | null {
  switch (camParam) {
    case '1f_hero':
      return { floorIdx: 0, ...getFloorCameraPose(0) };
    case '2f_hero':
      return { floorIdx: 1, ...getFloorCameraPose(1) };
    case '2f_closeup': {
      // Frame FULL stepped plinth, bridge haunch, armillary, 3-tier oak bookcase & background pavilions
      const bridgeY = getHelixDatumY(1, 65);
      const rad = (65 * Math.PI) / 180;
      return {
        floorIdx: 1,
        camPos: [Math.cos(rad - 0.56) * 5.25, bridgeY + 2.15, Math.sin(rad - 0.56) * 5.25],
        target: [Math.cos(rad) * 8.15, bridgeY + 1.55, Math.sin(rad) * 8.15],
      };
    }
    case '1f_low':
      return {
        floorIdx: 0,
        camPos: [10.8, 1.15, 7.6],
        target: [0, 1.4, -2.5],
      };
    case '2f_low':
      return {
        floorIdx: 1,
        camPos: [9.8, FH + 0.95, 9.6],
        target: [2.2, FH + 1.35, -3.5],
      };
    case '10f_low':
      return {
        floorIdx: 9,
        camPos: [0.0, SANCTUARY_Y + 1.05, 4.65],
        target: [0, SANCTUARY_Y + 1.45, -2.5],
      };
    case '3f_hero':
      return { floorIdx: 2, ...getFloorCameraPose(2) };
    case '4f_hero':
      return { floorIdx: 3, ...getFloorCameraPose(3) };
    case '5f_hero':
      return { floorIdx: 4, ...getFloorCameraPose(4) };
    case '6f_hero': {
      // Shift slightly along outer rim so drifting atrium pages clear the Apollo Earthrise disc
      // while framing the lunar observatory dome, radio dish, and crater horizon
      const baseY = 5 * FH;
      return {
        floorIdx: 5,
        camPos: [-1.45, baseY + 4.75, -13.72],
        target: [0.6, baseY + 3.65, 0.4],
      };
    }
    case '7f_hero':
      return { floorIdx: 6, ...getFloorCameraPose(6) };
    case '8f_hero':
      return { floorIdx: 7, ...getFloorCameraPose(7) };
    case '9f_hero':
      return { floorIdx: 8, ...getFloorCameraPose(8) };
    case '10f_hero':
      return { floorIdx: 9, ...getFloorCameraPose(9) };
    default:
      return null;
  }
}

function snapControlsToPose(
  camera: THREE.Camera,
  controls: OrbitControlsImpl,
  pose: CameraPresetPose
) {
  camera.position.set(...pose.camPos);
  controls.target.set(...pose.target);
  const prevDamping = controls.enableDamping;
  controls.enableDamping = false;
  controls.update();
  controls.enableDamping = prevDamping;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export const SpiralCameraRig: React.FC = () => {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera, gl } = useThree();

  const desiredTargetYRef = useRef(2.2);
  const keysRef = useRef<{ up: boolean; down: boolean }>({ up: false, down: false });
  const pointerNormRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const parallaxRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isDraggingRef = useRef(false);
  const twoFingerYRef = useRef<number | null>(null);
  const isCamLockedRef = useRef(false);
  const lockedPoseRef = useRef<CameraPresetPose | null>(null);
  const pendingInitialPoseRef = useRef<CameraPresetPose | null>(null);

  const activeFlightRef = useRef<{
    id: number;
    t: number;
    duration: number;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    startTarget: THREE.Vector3;
    endTarget: THREE.Vector3;
    onArrive?: () => void;
  } | null>(null);

  const tmpOffset = useRef(new THREE.Vector3());

  // Dramatic opening shot on 1F Abyssal Seabed (or deterministic ?cam= preset)
  useEffect(() => {
    const camParam =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('cam')
        : null;
    const preset = resolveCameraPreset(camParam);
    const pose = preset ?? { floorIdx: 0, ...getFloorCameraPose(0) };
    isCamLockedRef.current = preset !== null;
    lockedPoseRef.current = preset;
    parallaxRef.current.x = 0;
    parallaxRef.current.y = 0;

    camera.position.set(...pose.camPos);
    if (controlsRef.current) {
      snapControlsToPose(camera, controlsRef.current, pose);
      pendingInitialPoseRef.current = null;
    } else {
      pendingInitialPoseRef.current = pose;
    }
    desiredTargetYRef.current = pose.target[1];
    cameraTelemetry.altitudeY = pose.target[1];
    cameraTelemetry.currentFloorIndex = pose.floorIdx;
    useLibraryStore.getState().setCurrentFloorIndex(pose.floorIdx);
  }, [camera]);

  // Spiral rail wheel glide + Shift-wheel radius zoom + keyboard climb + subtle mouse parallax
  useEffect(() => {
    const dom = gl.domElement;

    const handleWheel = (e: WheelEvent) => {
      const store = useLibraryStore.getState();
      if (store.activeModal !== null) return;
      e.preventDefault();

      if (store.cinemaTour) {
        store.toggleCinemaTour(false);
      }

      if (activeFlightRef.current) {
        activeFlightRef.current = null;
        store.clearFlightRequest();
      }

      const controls = controlsRef.current;
      if (!controls) return;

      if (e.shiftKey || e.ctrlKey) {
        tmpOffset.current.copy(camera.position).sub(controls.target);
        const len = tmpOffset.current.length();
        const nextLen = THREE.MathUtils.clamp(len + e.deltaY * 0.015, 5.0, 27.0);
        tmpOffset.current.setLength(nextLen);
        camera.position.copy(controls.target).add(tmpOffset.current);
        return;
      }

      const deltaY = -e.deltaY * 0.0046;
      desiredTargetYRef.current = THREE.MathUtils.clamp(
        desiredTargetYRef.current + deltaY,
        MIN_ALTITUDE_Y,
        MAX_ALTITUDE_Y
      );
    };

    const handlePointerMove = (e: PointerEvent) => {
      pointerNormRef.current.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      pointerNormRef.current.y = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (useLibraryStore.getState().activeModal !== null) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'ArrowUp' || e.key.toLowerCase() === 'w') {
        keysRef.current.up = true;
      } else if (e.key === 'ArrowDown' || e.key.toLowerCase() === 's') {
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

    const getTwoFingerAvgY = (touches: TouchList): number =>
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
      const store = useLibraryStore.getState();
      if (store.activeModal !== null) return;
      const avgY = getTwoFingerAvgY(e.touches);
      if (twoFingerYRef.current === null) {
        twoFingerYRef.current = avgY;
        return;
      }
      e.preventDefault();
      const dragDeltaPx = twoFingerYRef.current - avgY;
      twoFingerYRef.current = avgY;
      if (Math.abs(dragDeltaPx) < 0.1) return;

      isCamLockedRef.current = false;
      lockedPoseRef.current = null;
      if (store.cinemaTour) {
        store.toggleCinemaTour(false);
      }
      if (activeFlightRef.current) {
        activeFlightRef.current = null;
        store.clearFlightRequest();
      }
      desiredTargetYRef.current = THREE.MathUtils.clamp(
        desiredTargetYRef.current + dragDeltaPx * 0.085,
        MIN_ALTITUDE_Y,
        MAX_ALTITUDE_Y
      );
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        twoFingerYRef.current = null;
      }
    };

    dom.addEventListener('wheel', handleWheel, { passive: false });
    dom.addEventListener('touchstart', handleTouchStart, { passive: true });
    dom.addEventListener('touchmove', handleTouchMove, { passive: false });
    dom.addEventListener('touchend', handleTouchEnd, { passive: true });
    dom.addEventListener('touchcancel', handleTouchEnd, { passive: true });
    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      dom.removeEventListener('wheel', handleWheel);
      dom.removeEventListener('touchstart', handleTouchStart);
      dom.removeEventListener('touchmove', handleTouchMove);
      dom.removeEventListener('touchend', handleTouchEnd);
      dom.removeEventListener('touchcancel', handleTouchEnd);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [camera, gl]);

  useFrame((_, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const dt = Math.min(delta, 0.05);
    const store = useLibraryStore.getState();

    // Ensure initial pose snaps cleanly if OrbitControls mounted after effect
    if (pendingInitialPoseRef.current) {
      const initialPose = pendingInitialPoseRef.current;
      pendingInitialPoseRef.current = null;
      snapControlsToPose(camera, controls, initialPose);
      desiredTargetYRef.current = initialPose.target[1];
      cameraTelemetry.altitudeY = initialPose.target[1];
      cameraTelemetry.currentFloorIndex = initialPose.floorIdx;
      store.setCurrentFloorIndex(initialPose.floorIdx);
    }

    // Instant Director camera preset jump / unlock (?debug=1)
    const directorState = useDirectorStore.getState();
    const jumpReq = directorState.cameraJumpRequest;
    if (jumpReq) {
      directorState.clearCameraJump();
      if (jumpReq.presetId === 'unlock') {
        isCamLockedRef.current = false;
        lockedPoseRef.current = null;
      } else {
        const preset = resolveCameraPreset(jumpReq.presetId);
        if (preset) {
          activeFlightRef.current = null;
          store.clearFlightRequest();
          if (store.cinemaTour) store.toggleCinemaTour(false);
          parallaxRef.current.x = 0;
          parallaxRef.current.y = 0;
          snapControlsToPose(camera, controls, preset);
          desiredTargetYRef.current = preset.target[1];
          cameraTelemetry.altitudeY = preset.target[1];
          cameraTelemetry.currentFloorIndex = preset.floorIdx;
          store.setCurrentFloorIndex(preset.floorIdx);
          isCamLockedRef.current = true;
          lockedPoseRef.current = preset;
        }
      }
    }

    // Consume external altitude scrub requests (e.g. mobile vertical scrubber)
    if (cameraTelemetry.requestedAltitudeY !== null) {
      const targetY = THREE.MathUtils.clamp(
        cameraTelemetry.requestedAltitudeY,
        MIN_ALTITUDE_Y,
        MAX_ALTITUDE_Y
      );
      cameraTelemetry.requestedAltitudeY = null;
      isCamLockedRef.current = false;
      lockedPoseRef.current = null;
      if (store.cinemaTour) store.toggleCinemaTour(false);
      if (activeFlightRef.current) {
        activeFlightRef.current = null;
        store.clearFlightRequest();
      }
      desiredTargetYRef.current = targetY;
    }

    // Active flight request
    const req = store.flightRequest;
    if (req && (!activeFlightRef.current || activeFlightRef.current.id !== req.id)) {
      activeFlightRef.current = {
        id: req.id,
        t: 0,
        duration: 1.15,
        startPos: camera.position.clone(),
        endPos: new THREE.Vector3(...req.camPos),
        startTarget: controls.target.clone(),
        endTarget: new THREE.Vector3(...req.target),
        onArrive: req.onArrive,
      };
    }

    if (activeFlightRef.current) {
      const fl = activeFlightRef.current;
      fl.t = Math.min(1, fl.t + dt / fl.duration);
      const ease = easeInOutCubic(fl.t);

      camera.position.lerpVectors(fl.startPos, fl.endPos, ease);
      controls.target.lerpVectors(fl.startTarget, fl.endTarget, ease);
      desiredTargetYRef.current = controls.target.y;

      if (fl.t >= 1) {
        const cb = fl.onArrive;
        activeFlightRef.current = null;
        store.clearFlightRequest();
        cb?.();
      }
    } else {
      // Cinema Tour automatic upward helical crane ascension
      if (store.cinemaTour && store.activeModal === null) {
        if (desiredTargetYRef.current >= MAX_ALTITUDE_Y - 0.15) {
          store.toggleCinemaTour(false);
          store.showToast('已抵达 10F 天堂圣殿 · 电影巡航完成');
        } else {
          desiredTargetYRef.current = THREE.MathUtils.clamp(
            desiredTargetYRef.current + dt * 3.4,
            MIN_ALTITUDE_Y,
            MAX_ALTITUDE_Y
          );
        }
      }

      // Keyboard spiral climb
      if (store.activeModal === null) {
        const moveDir = (keysRef.current.up ? 1 : 0) - (keysRef.current.down ? 1 : 0);
        if (moveDir !== 0) {
          if (store.cinemaTour) store.toggleCinemaTour(false);
          desiredTargetYRef.current = THREE.MathUtils.clamp(
            desiredTargetYRef.current + moveDir * dt * 8.5,
            MIN_ALTITUDE_Y,
            MAX_ALTITUDE_Y
          );
        }
      }

      if (store.strictClimb) {
        let maxFloor = 0;
        for (let i = 1; i < VISUAL_TOKENS.spiral.totalFloors; i++) {
          if (store.isFloorAccessible(i)) maxFloor = i;
          else break;
        }
        const maxStrictY = maxFloor * FH + 5.8;
        if (desiredTargetYRef.current > maxStrictY) {
          desiredTargetYRef.current = maxStrictY;
        }
      }

      const prevY = controls.target.y;
      const nextY =
        isCamLockedRef.current &&
        lockedPoseRef.current &&
        !isDraggingRef.current &&
        Math.abs(desiredTargetYRef.current - lockedPoseRef.current.target[1]) < 0.0005
          ? lockedPoseRef.current.target[1]
          : THREE.MathUtils.lerp(prevY, desiredTargetYRef.current, Math.min(dt * 4.8, 1));
      const deltaY = nextY - prevY;
      if (Math.abs(deltaY) > 0.0001) {
        controls.target.y = nextY;
        camera.position.y += deltaY;
        const twistAngle = (deltaY / FH) * VISUAL_TOKENS.spiral.turnsPerFloor * Math.PI * 2;
        tmpOffset.current.copy(camera.position).sub(controls.target);
        tmpOffset.current.applyAxisAngle(THREE.Object3D.DEFAULT_UP, twistAngle);
        camera.position.copy(controls.target).add(tmpOffset.current);
      }

      // Subtle cinema mouse parallax breathing when idle (skipped when ?cam= locks framing)
      if (!isCamLockedRef.current && store.activeModal === null && !isDraggingRef.current) {
        const targetPx = pointerNormRef.current.x * 0.32;
        const targetPy = -pointerNormRef.current.y * 0.18;
        const nextPx = THREE.MathUtils.lerp(parallaxRef.current.x, targetPx, Math.min(dt * 3.5, 1));
        const nextPy = THREE.MathUtils.lerp(parallaxRef.current.y, targetPy, Math.min(dt * 3.5, 1));
        const dPx = nextPx - parallaxRef.current.x;
        const dPy = nextPy - parallaxRef.current.y;
        parallaxRef.current.x = nextPx;
        parallaxRef.current.y = nextPy;
        controls.target.x += dPx;
        controls.target.y += dPy;
      }
    }

    const lockedPose = lockedPoseRef.current;
    const isLockedStatic =
      isCamLockedRef.current &&
      lockedPose !== null &&
      !isDraggingRef.current &&
      !activeFlightRef.current &&
      Math.abs(controls.target.y - lockedPose.target[1]) < 0.001;

    if (isLockedStatic) {
      camera.position.set(...lockedPose.camPos);
      controls.target.set(...lockedPose.target);
    } else {
      controls.update();
    }

    const currentY = controls.target.y;
    cameraTelemetry.altitudeY = currentY;
    const progress01 = THREE.MathUtils.clamp(
      (currentY - 2.4) / (SANCTUARY_Y + 0.8),
      0,
      1
    );
    const discreteIdx = isLockedStatic
      ? lockedPose.floorIdx
      : THREE.MathUtils.clamp(
          Math.round((currentY - 3.6) / FH),
          0,
          VISUAL_TOKENS.spiral.totalFloors - 1
        );
    cameraTelemetry.currentFloorIndex = discreteIdx;
    cameraTelemetry.emitAltitude(currentY, progress01);

    if (store.currentFloorIndex !== discreteIdx) {
      store.setCurrentFloorIndex(discreteIdx);
    }
  });

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.07}
      enableZoom={false}
      enablePan={false}
      minDistance={3.2}
      maxDistance={28}
      maxPolarAngle={Math.PI * 0.78}
      minPolarAngle={Math.PI * 0.14}
      onStart={() => {
        isDraggingRef.current = true;
        isCamLockedRef.current = false;
        lockedPoseRef.current = null;
        const store = useLibraryStore.getState();
        if (store.cinemaTour) store.toggleCinemaTour(false);
        if (activeFlightRef.current) {
          activeFlightRef.current = null;
          store.clearFlightRequest();
        }
      }}
      onEnd={() => {
        isDraggingRef.current = false;
      }}
    />
  );
};
