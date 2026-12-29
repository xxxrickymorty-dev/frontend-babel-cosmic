import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useFrame, useThree } from '@react-three/fiber';
import { XROrigin, useXR } from '@react-three/xr';
import {
  SPIRAL_CONFIG,
  getStepSurfacePose,
  pilgrimTelemetry,
  type LiteraryBook,
  type LiteraryPassage,
} from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';
import { acoustics } from '../audio/acoustics';
import { xrStore } from './xrStore';

const STEPS_PER_FLOOR = SPIRAL_CONFIG.stepsPerFloor;
const SANCTUARY_Y = SPIRAL_CONFIG.sanctuaryY;
const MAX_PROGRESS = SPIRAL_CONFIG.totalFloors - 1;
const ROMAN = ['I', 'II', 'III'] as const;

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const result: string[] = [];
  const paragraphs = text.split('\n');
  for (const para of paragraphs) {
    if (!para.trim()) {
      result.push('');
      continue;
    }
    const chars = Array.from(para);
    let line = '';
    for (const ch of chars) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line.length > 0) {
        result.push(line);
        line = ch.trimStart();
      } else {
        line = test;
      }
    }
    if (line) result.push(line);
  }
  return result;
}

interface SpatialButtonProps {
  position: [number, number, number];
  width: number;
  height: number;
  label: string;
  active?: boolean;
  accent?: 'red' | 'gold' | 'green' | 'neutral';
  onPress: () => void;
}

/**
 * Vision Pro–friendly 3D spatial pinch button (>= 8.5cm tall hit target)
 * using CanvasTexture so CJK/Latin glyphs render sharply with zero external font files.
 */
const SpatialButton: React.FC<SpatialButtonProps> = ({
  position,
  width,
  height,
  label,
  active = false,
  accent = 'neutral',
  onPress,
}) => {
  const { gl } = useThree();
  const maxAnisotropy = Math.min(4, Math.max(1, gl.capabilities.getMaxAnisotropy?.() ?? 1));
  const texture = useMemo(() => {
    const pxW = Math.max(128, Math.round(width * 900));
    const pxH = Math.max(64, Math.round(height * 900));
    const canvas = document.createElement('canvas');
    canvas.width = pxW;
    canvas.height = pxH;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const bg = active
        ? accent === 'red'
          ? '#991B1B'
          : accent === 'green'
            ? '#0F6A4A'
            : '#C6A96C'
        : '#141820';
      const border = active ? '#E8D2A0' : 'rgba(214, 185, 124, 0.50)';
      const fg = active && accent === 'gold' ? '#181512' : '#F6F1E6';

      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, pxW, pxH);
      ctx.strokeStyle = border;
      ctx.lineWidth = Math.max(2, Math.round(pxH * 0.045));
      ctx.strokeRect(3, 3, pxW - 6, pxH - 6);

      const fontSize = Math.round(pxH * 0.40);
      ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif`;
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pxW * 0.5, pxH * 0.52);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  }, [width, height, label, active, accent, maxAnisotropy]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <mesh
      position={position}
      onClick={(e) => {
        e.stopPropagation();
        acoustics.playSwitch(true);
        onPress();
      }}
    >
      <boxGeometry args={[width, height, 0.016]} />
      <meshStandardMaterial
        map={texture}
        emissive="#FFFFFF"
        emissiveMap={texture}
        emissiveIntensity={active ? 0.36 : 0.32}
        roughness={0.86}
        metalness={0.04}
      />
    </mesh>
  );
};

/** 3D Museum Literary Passage Plaque visible in VR mode */
const SpatialPassagePlaque: React.FC<{
  floorIdx: number;
  passageIdx: number;
  onSelectPassage: (idx: number) => void;
}> = ({ floorIdx, passageIdx, onSelectPassage }) => {
  const floor = useWorldStore((s) => s.worldPack.floors[floorIdx] ?? s.worldPack.floors[0]);
  const passages: LiteraryPassage[] =
    floor.passages && floor.passages.length > 0
      ? floor.passages
      : [{ lines: [floor.originalQuote ?? floor.epigraph], citation: floor.originalCitation ?? floor.region }];
  const safeIdx = Math.min(passages.length - 1, passageIdx);
  const passage = passages[safeIdx];

  const { gl } = useThree();
  const maxAnisotropy = Math.min(4, Math.max(1, gl.capabilities.getMaxAnisotropy?.() ?? 1));
  const texture = useMemo(() => {
    const W = 1024;
    const H = 640;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = 'rgba(13, 17, 25, 0.94)';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = 'rgba(214, 185, 124, 0.48)';
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, W - 20, H - 20);

      // Header masthead
      const padNum = String(floor.index + 1).padStart(2, '0');
      ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillStyle = '#D6B97C';
      ctx.textAlign = 'left';
      ctx.fillText(`BABEL  /  ${padNum} · 20  /  ${floor.actTitle}`, 52, 68);

      ctx.font = '600 48px "Songti SC", "Noto Serif SC", Georgia, serif';
      ctx.fillStyle = '#F6F1E6';
      ctx.fillText(floor.title, 52, 134);

      // Accent rule
      ctx.fillStyle = '#D6B97C';
      ctx.fillRect(52, 164, 72, 3);

      // Original-language passage lines
      ctx.font = 'italic 34px Georgia, "Songti SC", "Noto Serif SC", serif';
      ctx.fillStyle = '#F8F4EC';
      let y = 228;
      for (const rawLine of passage.lines) {
        const wrapped = wrapCanvasText(ctx, rawLine, W - 104);
        for (const wl of wrapped) {
          if (y > 410) break;
          ctx.fillText(wl, 52, y);
          y += 46;
        }
      }

      // Chinese translation
      if (passage.translation) {
        ctx.font = '400 26px -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", sans-serif';
        ctx.fillStyle = '#DCD3C3';
        const transLines = wrapCanvasText(ctx, passage.translation, W - 104);
        y += 14;
        for (const tl of transLines.slice(0, 3)) {
          ctx.fillText(tl, 52, y);
          y += 38;
        }
      }

      // Citation footer
      ctx.font = '400 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillStyle = '#BEB6A6';
      ctx.fillText(`— ${passage.citation}`, 52, H - 56);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  }, [floor, passage, maxAnisotropy]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <group position={[-0.92, 1.56, -1.78]} rotation={[0, 0.30, 0]}>
      <mesh>
        <planeGeometry args={[1.18, 0.74]} />
        <meshStandardMaterial
          map={texture}
          emissive="#FFFFFF"
          emissiveMap={texture}
          emissiveIntensity={0.42}
          transparent
          opacity={0.96}
          roughness={0.85}
          metalness={0.02}
        />
      </mesh>
      {passages.length > 1 &&
        passages.map((_, pi) => (
          <SpatialButton
            key={`pbtn-${pi}`}
            position={[-0.42 + pi * 0.16, -0.44, 0.02]}
            width={0.13}
            height={0.085}
            label={ROMAN[pi] ?? String(pi + 1)}
            active={pi === safeIdx}
            accent="gold"
            onPress={() => onSelectPassage(pi)}
          />
        ))}
    </group>
  );
};

/** 3D Spatial Book Excerpt Reader (visible when user pinches any of the 60 books) */
const SpatialBookReader: React.FC<{
  book: LiteraryBook;
  onClose: () => void;
}> = ({ book, onClose }) => {
  const { gl } = useThree();
  const maxAnisotropy = Math.min(4, Math.max(1, gl.capabilities.getMaxAnisotropy?.() ?? 1));
  const texture = useMemo(() => {
    const W = 1024;
    const H = 680;
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#F5F2EA';
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#C6A96C';
      ctx.lineWidth = 6;
      ctx.strokeRect(14, 14, W - 28, H - 28);

      ctx.font = '600 22px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillStyle = '#991B1B';
      ctx.fillText(`${String(book.floorIndex + 1).padStart(2, '0')}F  ·  ${book.region}  ·  ${book.era}`, 64, 80);

      ctx.font = '700 50px "Songti SC", "Noto Serif SC", Georgia, serif';
      ctx.fillStyle = '#181512';
      ctx.fillText(`《${book.title}》`, 64, 148);

      ctx.font = '500 28px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillStyle = '#4A433A';
      ctx.fillText(`${book.author}  ·  ${book.work}`, 64, 198);

      ctx.fillStyle = '#C6A96C';
      ctx.fillRect(64, 224, W - 128, 2);

      ctx.font = '500 32px "Songti SC", "Noto Serif SC", Georgia, serif';
      ctx.fillStyle = '#1E1A16';
      let y = 286;
      for (const line of wrapCanvasText(ctx, `“${book.excerpt}”`, W - 128).slice(0, 4)) {
        ctx.fillText(line, 64, y);
        y += 48;
      }

      ctx.font = '400 24px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
      ctx.fillStyle = '#524B42';
      y += 28;
      for (const line of wrapCanvasText(ctx, book.note, W - 128).slice(0, 4)) {
        ctx.fillText(line, 64, y);
        y += 38;
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAnisotropy;
    tex.needsUpdate = true;
    return tex;
  }, [book, maxAnisotropy]);

  useEffect(() => {
    return () => {
      texture.dispose();
    };
  }, [texture]);

  return (
    <group position={[0, 1.38, -1.42]}>
      <mesh>
        <boxGeometry args={[1.22, 0.80, 0.024]} />
        <meshStandardMaterial
          map={texture}
          emissive="#FFFFFF"
          emissiveMap={texture}
          emissiveIntensity={0.28}
          roughness={0.86}
        />
      </mesh>
      <SpatialButton
        position={[0, -0.49, 0.02]}
        width={0.34}
        height={0.10}
        label="关闭书卷"
        active
        accent="red"
        onPress={onClose}
      />
    </group>
  );
};

export const XRExperienceRig: React.FC = () => {
  const session = useXR((s) => s.session);
  const isXrActive = Boolean(session);
  const { gl } = useThree();
  const originRef = useRef<THREE.Group>(null);
  const originYawRef = useRef(0);
  const pendingYawSnapRef = useRef(false);
  const lastFloorRef = useRef(-1);
  const lastSessionActiveRef = useRef(false);
  const snapCooldownRef = useRef(0);
  const lanternLightRef = useRef<THREE.PointLight>(null);
  const sanctuaryPos = useMemo(() => new THREE.Vector3(2.4, SANCTUARY_Y, -3.4), []);

  const [passageIdx, setPassageIdx] = useState(0);
  const [directoryOpen, setDirectoryOpen] = useState(false);

  const currentFloorIndex = useWorldStore((s) => s.currentFloorIndex);
  const autoClimb = useWorldStore((s) => s.autoClimb);
  const activeBookId = useWorldStore((s) => s.activeBookId);
  const worldPack = useWorldStore((s) => s.worldPack);

  const activeBook = useMemo(() => {
    if (!activeBookId) return null;
    for (const f of worldPack.floors) {
      const hit = f.books.find((b) => b.id === activeBookId);
      if (hit) return hit;
    }
    return null;
  }, [activeBookId, worldPack]);

  // Keep global store & passage index synced with XR session lifecycle
  useEffect(() => {
    useWorldStore.getState().setXrSessionActive(isXrActive);
    if (!isXrActive) {
      setDirectoryOpen(false);
      lastSessionActiveRef.current = false;
      pendingYawSnapRef.current = false;
      lastFloorRef.current = -1;
      snapCooldownRef.current = 0;
      originYawRef.current = 0;
      if (originRef.current) {
        originRef.current.position.set(0, 0, 0);
        originRef.current.rotation.set(0, 0, 0);
      }
    }
    return () => {
      useWorldStore.getState().setXrSessionActive(false);
    };
  }, [isXrActive]);

  useEffect(() => {
    if (activeBookId) {
      setDirectoryOpen(false);
    }
  }, [activeBookId]);

  useEffect(() => {
    setPassageIdx(0);
  }, [currentFloorIndex]);

  // First-person comfort <XROrigin> locomotion (ZERO auto-yaw during climbing!)
  useFrame((state, delta) => {
    const origin = originRef.current;
    if (!origin || !session) return;

    const dt = Math.min(delta, 0.05);
    const prog = pilgrimTelemetry.progressFloors;
    const pose = getStepSurfacePose(prog * STEPS_PER_FLOOR);

    // Orient origin ONCE on XR session entry or after explicit directory floor jump (never mid-climb!)
    const shouldSnapYaw =
      !lastSessionActiveRef.current ||
      (pendingYawSnapRef.current && Math.abs(pilgrimTelemetry.walkSpeed) < 0.02);

    if (shouldSnapYaw) {
      lastSessionActiveRef.current = true;
      pendingYawSnapRef.current = false;
      lastFloorRef.current = currentFloorIndex;
      if (prog >= 18.88) {
        originYawRef.current = -Math.PI * 0.22;
      } else {
        // Align headset -Z forward with helical stair climb direction (+Z local of pose.tangentYaw)
        originYawRef.current = pose.tangentYaw + Math.PI;
      }
    } else if (lastFloorRef.current !== currentFloorIndex) {
      lastFloorRef.current = currentFloorIndex;
    }

    // Optional hardware VR controller thumbstick climb & comfort snap-turn
    if (snapCooldownRef.current > 0) snapCooldownRef.current = Math.max(0, snapCooldownRef.current - dt);
    const xrSession = gl.xr?.getSession?.() ?? session;
    if (xrSession && xrSession.inputSources) {
      const store = useWorldStore.getState();
      for (const src of xrSession.inputSources) {
        const gp = src?.gamepad;
        if (!gp || !gp.axes || gp.axes.length < 2) continue;
        const axisX = gp.axes.length >= 4 ? (gp.axes[2] ?? 0) : (gp.axes[0] ?? 0);
        const axisY = gp.axes.length >= 4 ? (gp.axes[3] ?? 0) : (gp.axes[1] ?? 0);
        if (!Number.isFinite(axisX) || !Number.isFinite(axisY)) continue;
        if (Math.abs(axisY) > 0.22 && !store.activeBookId) {
          if (store.autoClimb) store.toggleAutoClimb(false);
          pilgrimTelemetry.targetProgressFloors = THREE.MathUtils.clamp(
            pilgrimTelemetry.targetProgressFloors - axisY * dt * 0.20,
            0,
            MAX_PROGRESS
          );
        }
        if (Math.abs(axisX) > 0.72 && snapCooldownRef.current <= 0) {
          originYawRef.current += axisX > 0 ? -Math.PI / 6 : Math.PI / 6;
          snapCooldownRef.current = 0.35;
        }
      }
    }

    if (prog >= 18.88) {
      // Comfort guard: snap on large vertical teleports (e.g. 1F->20F directory jump) instead of flying through 19 floors
      if (Math.abs(origin.position.y - sanctuaryPos.y) > 4.0) {
        origin.position.copy(sanctuaryPos);
      } else {
        origin.position.lerp(sanctuaryPos, Math.min(dt * 8, 1));
      }
    } else {
      origin.position.set(pose.x, pose.treadTopY, pose.z);
    }
    origin.rotation.set(0, originYawRef.current, 0);

    // Subtle warm first-person guide lantern glow matched to current floor atmosphere
    if (lanternLightRef.current) {
      const floor = worldPack.floors[pose.floorIdx];
      if (floor) {
        lanternLightRef.current.color.set(floor.atmosphere.lanternColor);
        const flicker = 1 + Math.sin(state.clock.elapsedTime * 6.8) * 0.04;
        lanternLightRef.current.intensity = (floor.atmosphere.isLightBg ? 1.4 : 4.2) * flicker;
      }
    }
  });

  const handleSnapTurn = (dir: -1 | 1) => {
    originYawRef.current += dir * (Math.PI / 6);
  };

  const handleFloorStep = (deltaFloors: number) => {
    const next = Math.max(0, Math.min(19, currentFloorIndex + deltaFloors));
    pendingYawSnapRef.current = true;
    useWorldStore.getState().jumpToFloor(next);
  };

  return (
    <XROrigin ref={originRef} disabled={!isXrActive}>
      {isXrActive && (
        <>
          {/* Subtle first-person brass guide lantern illuminating nearby treads & book spines */}
          <group position={[-0.44, 1.08, -0.56]}>
            <mesh>
              <cylinderGeometry args={[0.048, 0.044, 0.12, 8]} />
              <meshStandardMaterial color="#FFF3D2" emissive="#FFBE6B" emissiveIntensity={1.2} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.075, 0]}>
              <coneGeometry args={[0.075, 0.05, 6]} />
              <meshStandardMaterial color="#C6A96C" roughness={0.32} metalness={0.86} />
            </mesh>
            <mesh position={[0, -0.07, 0]}>
              <cylinderGeometry args={[0.06, 0.048, 0.025, 6]} />
              <meshStandardMaterial color="#C6A96C" roughness={0.34} metalness={0.86} />
            </mesh>
            <pointLight
              ref={lanternLightRef}
              color="#FFBE6B"
              intensity={3.6}
              distance={6.2}
              decay={2.0}
            />
          </group>

          {/* Left-front literary inscription plaque with pinchable I / II / III passage switchers */}
          <SpatialPassagePlaque
            floorIdx={currentFloorIndex}
            passageIdx={passageIdx}
            onSelectPassage={setPassageIdx}
          />

          {/* Right-side spatial navigation console (Vision Pro look+pinch friendly) */}
          <group position={[0.84, 1.08, -1.42]} rotation={[-0.22, -0.34, 0]}>
            <SpatialButton
              position={[-0.14, 0.18, 0]}
              width={0.25}
              height={0.095}
              label="上一层 ↑"
              onPress={() => handleFloorStep(1)}
            />
            <SpatialButton
              position={[0.14, 0.18, 0]}
              width={0.25}
              height={0.095}
              label="下一层 ↓"
              onPress={() => handleFloorStep(-1)}
            />
            <SpatialButton
              position={[-0.14, 0.06, 0]}
              width={0.25}
              height={0.095}
              label={autoClimb ? '暂停漫游' : '自动漫游'}
              active={autoClimb}
              accent="green"
              onPress={() => useWorldStore.getState().toggleAutoClimb()}
            />
            <SpatialButton
              position={[0.14, 0.06, 0]}
              width={0.25}
              height={0.095}
              label={directoryOpen ? '收起目录' : '楼层目录'}
              active={directoryOpen}
              accent="gold"
              onPress={() => setDirectoryOpen((v) => !v)}
            />
            <SpatialButton
              position={[-0.14, -0.06, 0]}
              width={0.25}
              height={0.095}
              label="左转 30°"
              onPress={() => handleSnapTurn(1)}
            />
            <SpatialButton
              position={[0.14, -0.06, 0]}
              width={0.25}
              height={0.095}
              label="右转 30°"
              onPress={() => handleSnapTurn(-1)}
            />
            <SpatialButton
              position={[0, -0.18, 0]}
              width={0.53}
              height={0.095}
              label="退出 VR"
              active
              accent="red"
              onPress={() => {
                xrStore.getState().session?.end().catch(() => {});
              }}
            />
          </group>

          {/* Toggleable 4×5 20F floor quick-jump directory grid (hidden while reading a book to avoid overlap) */}
          {directoryOpen && !activeBook && (
            <group position={[0.02, 1.44, -1.55]}>
              {Array.from({ length: 20 }, (_, idx) => {
                const col = idx % 5;
                const row = Math.floor(idx / 5);
                return (
                  <SpatialButton
                    key={`fl-${idx}`}
                    position={[(col - 2) * 0.21, (1.5 - row) * 0.115, 0]}
                    width={0.185}
                    height={0.095}
                    label={`${String(idx + 1).padStart(2, '0')}F`}
                    active={idx === currentFloorIndex}
                    accent="red"
                    onPress={() => {
                      pendingYawSnapRef.current = true;
                      useWorldStore.getState().jumpToFloor(idx);
                      setDirectoryOpen(false);
                    }}
                  />
                );
              })}
            </group>
          )}

          {/* Spatial book reader panel shown when pinching any of the 60 books */}
          {activeBook && (
            <SpatialBookReader
              book={activeBook}
              onClose={() => useWorldStore.getState().closeBook()}
            />
          )}
        </>
      )}
    </XROrigin>
  );
};
