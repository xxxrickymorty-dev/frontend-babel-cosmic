import { create } from 'zustand';

export type CameraJumpPresetId =
  | '1f_hero'
  | '2f_hero'
  | '2f_closeup'
  | '3f_hero'
  | '4f_hero'
  | '5f_hero'
  | '6f_hero'
  | '7f_hero'
  | '8f_hero'
  | '9f_hero'
  | '10f_hero'
  | '1f_low'
  | '2f_low'
  | '10f_low'
  | 'unlock';

export interface DirectorSettings {
  // Lighting & Atmosphere
  hemiIntensity: number;
  dirIntensityScale: number;
  rimIntensityScale: number;
  envIntensity: number;
  fogDensityScale: number;
  dirAzimuthDeg: number;
  dirElevationDeg: number;

  // Postprocessing
  n8aoEnabled: boolean;
  n8aoIntensity: number;
  n8aoRadius: number;
  dofEnabled: boolean;
  dofFocusDistance: number;
  dofFocusRange: number;
  dofBokehScale: number;
  bloomEnabled: boolean;
  bloomThreshold: number;
  bloomIntensity: number;
  godRaysEnabled: boolean;
  godRaysWeight: number;
  godRaysExposure: number;
  vignetteDarkness: number;

  // Core Materials
  oakRoughness: number;
  oakBumpScale: number;
  travertineRoughness: number;
  travertineBumpScale: number;
  brassRoughness: number;
  brassMetalness: number;

  // Camera & Diagnostics
  cameraFov: number;
  wireframeMode: boolean;
}

const initialWireframe =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('wireframe') === '1';

export const DEFAULT_DIRECTOR_SETTINGS: DirectorSettings = {
  hemiIntensity: 0.34,
  dirIntensityScale: 1.0,
  rimIntensityScale: 1.0,
  envIntensity: 0.78,
  fogDensityScale: 1.0,
  dirAzimuthDeg: 132,
  dirElevationDeg: 38,

  n8aoEnabled: true,
  n8aoIntensity: 1.32,
  n8aoRadius: 0.85,
  dofEnabled: false,
  dofFocusDistance: 13.5,
  dofFocusRange: 18,
  dofBokehScale: 1.1,
  bloomEnabled: true,
  bloomThreshold: 1.18,
  bloomIntensity: 0.28,
  godRaysEnabled: false,
  godRaysWeight: 0.12,
  godRaysExposure: 0.24,
  vignetteDarkness: 0.18,

  oakRoughness: 0.8,
  oakBumpScale: 0.024,
  travertineRoughness: 0.9,
  travertineBumpScale: 0.024,
  brassRoughness: 0.28,
  brassMetalness: 0.86,

  cameraFov: 54,
  wireframeMode: initialWireframe,
};

export const ANTI_PLASTIC_PRESET: Partial<DirectorSettings> = {
  dofEnabled: false,
  n8aoIntensity: 1.25,
  n8aoRadius: 0.85,
  bloomThreshold: 1.15,
  bloomIntensity: 0.38,
  godRaysWeight: 0.16,
  godRaysExposure: 0.32,
  oakRoughness: 0.82,
  oakBumpScale: 0.026,
  travertineRoughness: 0.91,
  travertineBumpScale: 0.022,
  brassRoughness: 0.28,
  brassMetalness: 0.88,
  envIntensity: 0.72,
};

export interface CameraJumpRequest {
  id: number;
  presetId: CameraJumpPresetId;
}

interface DirectorState {
  settings: DirectorSettings;
  cameraJumpRequest: CameraJumpRequest | null;
  updateSetting: <K extends keyof DirectorSettings>(
    key: K,
    value: DirectorSettings[K]
  ) => void;
  applyPreset: (partial: Partial<DirectorSettings>) => void;
  resetSettings: () => void;
  requestCameraJump: (presetId: CameraJumpPresetId) => void;
  clearCameraJump: () => void;
}

let nextJumpId = 1;

export const useDirectorStore = create<DirectorState>((set) => ({
  settings: { ...DEFAULT_DIRECTOR_SETTINGS },
  cameraJumpRequest: null,

  updateSetting: (key, value) =>
    set((state) => ({
      settings: { ...state.settings, [key]: value },
    })),

  applyPreset: (partial) =>
    set((state) => ({
      settings: { ...state.settings, ...partial },
    })),

  resetSettings: () =>
    set({
      settings: { ...DEFAULT_DIRECTOR_SETTINGS, wireframeMode: false },
    }),

  requestCameraJump: (presetId) =>
    set({
      cameraJumpRequest: { id: nextJumpId++, presetId },
    }),

  clearCameraJump: () => set({ cameraJumpRequest: null }),
}));
