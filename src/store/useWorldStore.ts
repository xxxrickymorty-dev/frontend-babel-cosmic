import { create } from 'zustand';
import { acoustics } from '../audio/acoustics';
import {
  type ArtStyleId,
  SPIRAL_CONFIG,
  type WorldPack,
  pilgrimTelemetry,
} from '../world/contracts';
import { LITERATURE_20F_PACK } from '../world/literature20f';

export interface HoveredWorldBook {
  id: string;
  title: string;
  author: string;
  floorIndex: number;
  x: number;
  y: number;
}

export interface WorldDebugSettings {
  cameraFov: number;
  wireframeMode: boolean;
  n8aoEnabled: boolean;
  bloomEnabled: boolean;
  envIntensity: number;
  styleEnabled: boolean;
  linearFogNear: number;
  linearFogFar: number;
  lanternIntensity: number;
  moonlightIntensity: number;
  outlineStrengthMul: number;
  painterlyRadiusMul: number;
  halftoneScaleMul: number;
  prismStrengthMul: number;
  paperGrainMul: number;
}

interface WorldState {
  worldPack: WorldPack;
  currentFloorIndex: number;
  cameraMode: 'pilgrim' | 'free';
  autoClimb: boolean;
  soundEnabled: boolean;
  indexDrawerOpen: boolean;
  activeBookId: string | null;
  hoveredBook: HoveredWorldBook | null;
  artStyleOverride: ArtStyleId | 'auto';
  styleIntensity: number;
  pilgrimSpeed: number;
  xrSessionActive: boolean;
  debugSettings: WorldDebugSettings;
  cameraJumpRequest: { id: number; presetId: string } | null;

  setCurrentFloorIndex: (idx: number) => void;
  setCameraMode: (mode: 'pilgrim' | 'free') => void;
  setXrSessionActive: (active: boolean) => void;
  toggleAutoClimb: (force?: boolean) => void;
  toggleSound: () => void;
  setIndexDrawerOpen: (open: boolean) => void;
  toggleIndexDrawer: () => void;
  openBook: (bookId: string) => void;
  closeBook: () => void;
  setHoveredBook: (info: HoveredWorldBook | null) => void;
  setArtStyleOverride: (style: ArtStyleId | 'auto') => void;
  setStyleIntensity: (v: number) => void;
  updateDebugSetting: <K extends keyof WorldDebugSettings>(
    key: K,
    value: WorldDebugSettings[K]
  ) => void;
  requestCameraJump: (presetId: string) => void;
  clearCameraJump: () => void;
  jumpToFloor: (floorIdx: number) => void;
}

const initialWireframe =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('wireframe') === '1';

let jumpSeq = 0;

export const useWorldStore = create<WorldState>((set, get) => ({
  worldPack: LITERATURE_20F_PACK,
  currentFloorIndex: 0,
  cameraMode: 'pilgrim',
  autoClimb: false,
  soundEnabled: true,
  indexDrawerOpen: false,
  activeBookId: null,
  hoveredBook: null,
  artStyleOverride: 'auto',
  styleIntensity: 1.0,
  pilgrimSpeed: 1.0,
  xrSessionActive: false,
  debugSettings: {
    cameraFov: 46,
    wireframeMode: initialWireframe,
    n8aoEnabled: true,
    bloomEnabled: true,
    envIntensity: 0.72,
    styleEnabled: true,
    linearFogNear: 12,
    linearFogFar: 58,
    lanternIntensity: 3.6,
    moonlightIntensity: 1.0,
    outlineStrengthMul: 1.0,
    painterlyRadiusMul: 1.0,
    halftoneScaleMul: 1.0,
    prismStrengthMul: 1.0,
    paperGrainMul: 1.0,
  },
  cameraJumpRequest: null,

  setCurrentFloorIndex: (idx) => {
    const clamped = Math.max(0, Math.min(19, Math.floor(idx)));
    if (get().currentFloorIndex === clamped) return;
    set({ currentFloorIndex: clamped });
  },

  setCameraMode: (mode) => {
    if (get().cameraMode === mode) return;
    acoustics.playSwitch(mode === 'pilgrim');
    set({ cameraMode: mode });
  },

  setXrSessionActive: (active) => {
    if (get().xrSessionActive === active) return;
    set({ xrSessionActive: active });
  },

  toggleAutoClimb: (force) => {
    const next = typeof force === 'boolean' ? force : !get().autoClimb;
    acoustics.playSwitch(next);
    set({ autoClimb: next });
  },

  toggleSound: () => {
    const next = !get().soundEnabled;
    acoustics.setEnabled(next);
    if (next) acoustics.playSwitch(true);
    set({ soundEnabled: next });
  },

  setIndexDrawerOpen: (open) => {
    if (get().indexDrawerOpen === open) return;
    set({ indexDrawerOpen: open });
  },

  toggleIndexDrawer: () => {
    const next = !get().indexDrawerOpen;
    acoustics.playSwitch(next);
    set({ indexDrawerOpen: next });
  },

  openBook: (bookId) => {
    acoustics.playBookSlide();
    set({ activeBookId: bookId, hoveredBook: null, indexDrawerOpen: false });
  },

  closeBook: () => {
    set({ activeBookId: null });
  },

  setHoveredBook: (info) => {
    set({ hoveredBook: info });
  },

  setArtStyleOverride: (style) => {
    acoustics.playSwitch(style !== 'auto');
    set({ artStyleOverride: style });
  },

  setStyleIntensity: (v) => {
    set({ styleIntensity: Math.max(0, Math.min(1.5, v)) });
  },

  updateDebugSetting: (key, value) => {
    set((state) => ({
      debugSettings: {
        ...state.debugSettings,
        [key]: value,
      },
    }));
  },

  requestCameraJump: (presetId) => {
    jumpSeq += 1;
    set({ cameraJumpRequest: { id: jumpSeq, presetId } });
  },

  clearCameraJump: () => {
    set({ cameraJumpRequest: null });
  },

  jumpToFloor: (floorIdx) => {
    const clamped = Math.max(0, Math.min(19, Math.round(floorIdx)));
    const targetProgress = clamped === 19 ? 19.0 : clamped + 0.18;
    if (clamped === 19) {
      pilgrimTelemetry.progressFloors = 19.0;
      pilgrimTelemetry.targetProgressFloors = 19.0;
      pilgrimTelemetry.altitudeY = 19.0 * SPIRAL_CONFIG.floorHeight;
      pilgrimTelemetry.currentFloorIndex = 19;
      pilgrimTelemetry.walkSpeed = 0;
      pilgrimTelemetry.requestedProgressFloors = 19.0;
      pilgrimTelemetry.emit();
    } else {
      pilgrimTelemetry.requestedProgressFloors = targetProgress;
    }
    acoustics.playGlide();
    set({ currentFloorIndex: clamped, cameraMode: 'pilgrim', indexDrawerOpen: false });
  },
}));
