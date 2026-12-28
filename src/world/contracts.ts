export type ArtStyleId =
  | 'ink_blueprint'
  | 'ukiyoe'
  | 'impressionist'
  | 'bauhaus_halftone'
  | 'cinematic_pbr'
  | 'cubist_prism'
  | 'pure_sanctuary';

export const ART_STYLE_INDEX: Record<ArtStyleId, number> = {
  ink_blueprint: 0,
  ukiyoe: 1,
  impressionist: 2,
  bauhaus_halftone: 3,
  cinematic_pbr: 4,
  cubist_prism: 5,
  pure_sanctuary: 6,
};

export const ART_STYLE_LABELS: Record<ArtStyleId, string> = {
  ink_blueprint: '水墨蓝图',
  ukiyoe: '浮世绘木版',
  impressionist: '印象派笔触',
  bauhaus_halftone: '现代主义网点',
  cinematic_pbr: '电影写实',
  cubist_prism: '立体棱镜',
  pure_sanctuary: '纯白圣殿',
};

export const SPIRAL_CONFIG = {
  totalFloors: 20, // 1F..19F helical climbing realms + 20F Babel Sanctuary dome
  floorHeight: 10.5, // Total vertical rise 199.5m (19 * 10.5)
  stairRadius: 4.8,
  stairWidth: 1.56,
  ribbonRadius: 6.55,
  bookcaseHeight: 1.42,
  stepsPerFloor: 36, // 0.2917m rise per tread — true monumental stair ratio
  turnsPerFloor: 1.0,
  windowBehind: 1,
  windowAhead: 2,
  treadTopOffset: 0.14, // Exact top surface height offset above helical centerline
  sanctuaryY: 19 * 10.5,
} as const;

export interface StepSurfacePose {
  stepIndex: number;
  floorIdx: number;
  floorFloat: number;
  x: number;
  y: number;
  z: number;
  angleRad: number;
  tangentYaw: number; // Heading angle (radians) looking forward up the helix
  treadTopY: number; // Exact world Y of the tread's top walking surface
}

export function getHelixAngleRad(floorFloat: number): number {
  return floorFloat * SPIRAL_CONFIG.turnsPerFloor * Math.PI * 2;
}

export function getHelixY(floorFloat: number): number {
  return floorFloat * SPIRAL_CONFIG.floorHeight;
}

export function getHelixPosition(
  floorFloat: number,
  radius: number = SPIRAL_CONFIG.stairRadius,
  yOffset = 0
): [number, number, number] {
  const a = getHelixAngleRad(floorFloat);
  return [Math.cos(a) * radius, floorFloat * SPIRAL_CONFIG.floorHeight + yOffset, Math.sin(a) * radius];
}

/**
 * Single source of truth for step placement & Lantern Pilgrim foot-on-tread IK.
 * Tangent vector in XZ as angle increases: dx/da = -sin(a), dz/da = cos(a).
 * Three.js Object3D +Z forward yaw: atan2(dx, dz) = atan2(-sin(a), cos(a)) = -a.
 */
export function getStepSurfacePose(stepIndex: number): StepSurfacePose {
  const maxStep = (SPIRAL_CONFIG.totalFloors - 1) * SPIRAL_CONFIG.stepsPerFloor;
  const clamped = Math.max(0, Math.min(maxStep, stepIndex));
  const floorFloat = clamped / SPIRAL_CONFIG.stepsPerFloor;
  const floorIdx = Math.min(SPIRAL_CONFIG.totalFloors - 1, Math.floor(floorFloat));
  const angleRad = getHelixAngleRad(floorFloat);
  const y = getHelixY(floorFloat);
  const x = Math.cos(angleRad) * SPIRAL_CONFIG.stairRadius;
  const z = Math.sin(angleRad) * SPIRAL_CONFIG.stairRadius;
  const dx = -Math.sin(angleRad);
  const dz = Math.cos(angleRad);
  const tangentYaw = Math.atan2(dx, dz);
  const treadTopY = y + SPIRAL_CONFIG.treadTopOffset;

  return {
    stepIndex: clamped,
    floorIdx,
    floorFloat,
    x,
    y,
    z,
    angleRad,
    tangentYaw,
    treadTopY,
  };
}

/**
 * Smoothstep plateau blend across 20 realms:
 * [0.00 .. 0.72] keeps the realm's pure atmosphere;
 * [0.72 .. 1.00] smoothly transitions upward to the next floor.
 */
export function evaluateWorldBlend(altitudeY: number): {
  lowIdx: number;
  highIdx: number;
  alpha: number;
  floorFloat: number;
} {
  const maxFloor = SPIRAL_CONFIG.totalFloors - 1;
  const floorFloat = Math.max(0, Math.min(maxFloor, altitudeY / SPIRAL_CONFIG.floorHeight));
  const lowIdx = Math.min(maxFloor, Math.floor(floorFloat));
  const highIdx = Math.min(maxFloor, lowIdx + 1);
  const local = floorFloat - lowIdx;
  if (lowIdx === highIdx || local <= 0.72) {
    return { lowIdx, highIdx: lowIdx, alpha: 0, floorFloat };
  }
  const t = Math.max(0, Math.min(1, (local - 0.72) / 0.28));
  const smooth = t * t * (3 - 2 * t);
  return { lowIdx, highIdx, alpha: smooth, floorFloat };
}

export interface FloorAtmosphere {
  bg: string;
  fog: string;
  fogDensity: number;
  skyNadir: string;
  skyHorizon: string;
  skyZenith: string;
  hemiSky: string;
  hemiGround: string;
  dirColor: string;
  dirIntensity: number;
  rimColor: string;
  rimIntensity: number;
  envIntensity: number;
  starOpacity: number;
  stardustOpacity: number;
  isLightBg: boolean;
  lanternColor: string;
}

export interface StyleParams {
  intensity: number; // 0..1 overall style strength
  outlineStrength: number; // 0..1 ink/contour line weight
  painterlyRadius: number; // 0..4 pixel radius for painterly smoothing
  saturation: number; // 0.6..1.4 color vibrance multiplier
  warmShadowShift: number; // 0..1 impressionist cool-shadow / warm-highlight contrast
  paperGrain: number; // 0..1 Xuan/washi/canvas grain overlay
  halftoneScale: number; // print dot frequency scale
  prismStrength: number; // 0..1 chromatic prism dispersion along edges
}

export interface LiteraryBook {
  id: string;
  floorIndex: number; // 0..19
  slotIndex: number; // 0..3 shelf slot on that floor
  title: string;
  author: string;
  region: string;
  era: string;
  work: string;
  excerpt: string;
  note: string;
  spineColor: string;
}

export interface LiteraryPassage {
  lines: string[];
  translation?: string;
  citation: string;
}

export interface FloorRealm {
  index: number; // 0 (1F) .. 19 (20F)
  id: string; // '1F' .. '20F'
  actIndex: number; // 0..4 (Acts I..V)
  actTitle: string;
  title: string;
  subtitle: string;
  region: string;
  epigraph: string;
  originalQuote?: string;
  originalCitation?: string;
  originalLang?: string;
  passages?: LiteraryPassage[];
  artStyle: ArtStyleId;
  styleParams: StyleParams;
  atmosphere: FloorAtmosphere;
  biomeId: string;
  hasActPortal: boolean; // True on 5F, 9F, 13F, 17F Act transitions
  books: LiteraryBook[];
}

export interface WorldPack {
  id: string;
  name: string;
  subtitle: string;
  floors: FloorRealm[];
}

export type TelemetryListener = (
  progressFloors: number,
  altitudeY: number,
  floorIdx: number
) => void;

/**
 * Non-reactive 60fps simulation telemetry shared across camera, pilgrim,
 * sliding-window spiral spine, shaders, and direct-DOM ruler needle (zero setState in useFrame).
 */
export const pilgrimTelemetry = {
  progressFloors: 0.18,
  targetProgressFloors: 0.18,
  altitudeY: 0.18 * SPIRAL_CONFIG.floorHeight,
  currentFloorIndex: 0,
  walkSpeed: 0,
  walkDirection: 1 as -1 | 0 | 1,
  pilgrimPos: getHelixPosition(0.18, SPIRAL_CONFIG.stairRadius, SPIRAL_CONFIG.treadTopOffset) as [
    number,
    number,
    number,
  ],
  pilgrimYaw: getStepSurfacePose(Math.round(0.18 * SPIRAL_CONFIG.stepsPerFloor)).tangentYaw,
  requestedProgressFloors: null as number | null,

  // Active radial style transition wave (fired on ThresholdArch crossing)
  waveActive: false,
  waveProgress: 1.0,
  waveFromStyle: 0,
  waveToStyle: 0,
  waveOriginScreen: [0.5, 0.5] as [number, number],

  triggerStyleWave(fromStyle: number, toStyle: number, originX = 0.5, originY = 0.5): void {
    this.waveActive = true;
    this.waveProgress = 0.0;
    this.waveFromStyle = fromStyle;
    this.waveToStyle = toStyle;
    this.waveOriginScreen[0] = originX;
    this.waveOriginScreen[1] = originY;
  },

  listeners: new Set<TelemetryListener>(),
  subscribe(fn: TelemetryListener): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  },
  emit(): void {
    for (const fn of this.listeners) {
      fn(this.progressFloors, this.altitudeY, this.currentFloorIndex);
    }
  },
};
