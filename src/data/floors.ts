import { VISUAL_TOKENS } from '../scene/visualTokens';
import type { BaySchema, BookSchema, ContentFloorId, FloorId } from './types';

export interface FloorBiomeMeta {
  index: number; // 0 (1F) .. 9 (10F)
  id: FloorId;
  orbitTitle: string;
  biomeTitle: string;
  biomeSubtitle: string;
  altitudeMeters: number;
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
  starOpacity: number;
  stardustOpacity: number;
  isLightBg: boolean;
}

const FH = VISUAL_TOKENS.spiral.floorHeight;

export const FLOORS: FloorBiomeMeta[] = [
  {
    index: 0,
    id: '1F',
    orbitTitle: '地基星环',
    biomeTitle: '深海海床',
    biomeSubtitle: 'Abyssal Seabed',
    altitudeMeters: 0,
    bg: '#051A23',
    fog: '#061D27',
    fogDensity: 0.021,
    skyNadir: '#030F16',
    skyHorizon: '#061D27',
    skyZenith: '#0A3644',
    hemiSky: '#3FA4BC',
    hemiGround: '#07222D',
    dirColor: '#8EDFEC',
    dirIntensity: 1.95,
    rimColor: '#3A9EB0',
    rimIntensity: 0.56,
    starOpacity: 0,
    stardustOpacity: 0.14,
    isLightBg: false,
  },
  {
    index: 1,
    id: '2F',
    orbitTitle: '秩序星环',
    biomeTitle: '大地广场',
    biomeSubtitle: 'Travertine Ground',
    altitudeMeters: Math.round(FH * 1),
    bg: '#E8E3D9',
    fog: '#EDE9E0',
    fogDensity: 0.0022,
    skyNadir: '#DDD5C4',
    skyHorizon: '#F4EFE4',
    skyZenith: '#6BA0D6',
    hemiSky: '#DCE8F5',
    hemiGround: '#A59A86',
    dirColor: '#FFF1D6',
    dirIntensity: 2.75,
    rimColor: '#DAE6F2',
    rimIntensity: 0.44,
    starOpacity: 0,
    stardustOpacity: 0.04,
    isLightBg: true,
  },
  {
    index: 2,
    id: '3F',
    orbitTitle: '祛魅星环',
    biomeTitle: '摩天楼群',
    biomeSubtitle: 'High-Rise Skyline',
    altitudeMeters: Math.round(FH * 2),
    bg: '#DCE4EC',
    fog: '#DEE6EE',
    fogDensity: 0.0082,
    skyNadir: '#C6D0DC',
    skyHorizon: '#E5ECF3',
    skyZenith: '#9BB9D6',
    hemiSky: '#F8FAFC',
    hemiGround: '#ACB8C4',
    dirColor: '#FFFBF2',
    dirIntensity: 2.55,
    rimColor: '#FFF4DF',
    rimIntensity: 1.1,
    starOpacity: 0,
    stardustOpacity: 0.08,
    isLightBg: true,
  },
  {
    index: 3,
    id: '4F',
    orbitTitle: '工艺星环',
    biomeTitle: '对流层云海',
    biomeSubtitle: 'Troposphere Clouds',
    altitudeMeters: Math.round(FH * 3),
    bg: '#8FAEC9',
    fog: '#BFD3E4',
    fogDensity: 0.0075,
    skyNadir: '#CCD9E6',
    skyHorizon: '#E2EBF3',
    skyZenith: '#749EC6',
    hemiSky: '#FFFFFF',
    hemiGround: '#9DB4C9',
    dirColor: '#FFF8EB',
    dirIntensity: 2.65,
    rimColor: '#FFF2D6',
    rimIntensity: 1.15,
    starOpacity: 0,
    stardustOpacity: 0.14,
    isLightBg: true,
  },
  {
    index: 4,
    id: '5F',
    orbitTitle: '心智星环',
    biomeTitle: '平流层极光',
    biomeSubtitle: 'Stratosphere Horizon',
    altitudeMeters: Math.round(FH * 4),
    bg: '#122038',
    fog: '#101D33',
    fogDensity: 0.0055,
    skyNadir: '#26507D',
    skyHorizon: '#122442',
    skyZenith: '#050914',
    hemiSky: '#8ED6D0',
    hemiGround: '#0A1322',
    dirColor: '#D8EEFF',
    dirIntensity: 2.35,
    rimColor: '#8CE6D8',
    rimIntensity: 1.25,
    starOpacity: 0.65,
    stardustOpacity: 0.34,
    isLightBg: false,
  },
  {
    index: 5,
    id: '6F',
    orbitTitle: '行为星环',
    biomeTitle: '月球环形山',
    biomeSubtitle: 'Lunar Observatory',
    altitudeMeters: Math.round(FH * 5),
    bg: '#0A0C10',
    fog: '#0A0C10',
    fogDensity: 0.0045,
    skyNadir: '#0E1117',
    skyHorizon: '#0B0E13',
    skyZenith: '#040508',
    hemiSky: '#EAE8E1',
    hemiGround: '#181B21',
    dirColor: '#F6F3EB',
    dirIntensity: 2.55,
    rimColor: '#E5E1D8',
    rimIntensity: 1.22,
    starOpacity: 0.95,
    stardustOpacity: 0.42,
    isLightBg: false,
  },
  {
    index: 6,
    id: '7F',
    orbitTitle: '洞察星环',
    biomeTitle: '太阳系轨道',
    biomeSubtitle: 'Solar System Orrery',
    altitudeMeters: Math.round(FH * 6),
    bg: '#0A0B0F',
    fog: '#0A0B0F',
    fogDensity: 0.004,
    skyNadir: '#110E0B',
    skyHorizon: '#0B0C10',
    skyZenith: '#040507',
    hemiSky: '#FFF4DC',
    hemiGround: '#1A1B20',
    dirColor: '#FFF6E0',
    dirIntensity: 2.85,
    rimColor: '#FFE7B8',
    rimIntensity: 1.5,
    starOpacity: 1.0,
    stardustOpacity: 0.48,
    isLightBg: false,
  },
  {
    index: 7,
    id: '8F',
    orbitTitle: '叙事星环',
    biomeTitle: '银河系悬臂',
    biomeSubtitle: 'Milky Way Galaxy',
    altitudeMeters: Math.round(FH * 7),
    bg: '#090A0E',
    fog: '#090A0E',
    fogDensity: 0.004,
    skyNadir: '#0D0C11',
    skyHorizon: '#0A0B0F',
    skyZenith: '#030406',
    hemiSky: '#F5E7CE',
    hemiGround: '#181A1F',
    dirColor: '#F9EEDB',
    dirIntensity: 2.65,
    rimColor: '#F4DCB3',
    rimIntensity: 1.4,
    starOpacity: 1.0,
    stardustOpacity: 0.58,
    isLightBg: false,
  },
  {
    index: 8,
    id: '9F',
    orbitTitle: '光影星环',
    biomeTitle: '深空引力透镜',
    biomeSubtitle: 'Deep Space Singularity',
    altitudeMeters: Math.round(FH * 8),
    bg: '#080A0D',
    fog: '#080A0D',
    fogDensity: 0.0045,
    skyNadir: '#080A0D',
    skyHorizon: '#0A0C10',
    skyZenith: '#020305',
    hemiSky: '#F4F4F5',
    hemiGround: '#16181D',
    dirColor: '#FFFFFF',
    dirIntensity: 2.6,
    rimColor: '#EEF2F7',
    rimIntensity: 1.3,
    starOpacity: 1.0,
    stardustOpacity: 0.38,
    isLightBg: false,
  },
  {
    index: 9,
    id: '10F',
    orbitTitle: '天堂圣殿',
    biomeTitle: '云端穹顶',
    biomeSubtitle: 'Heaven Sanctuary',
    altitudeMeters: Math.round(FH * 9),
    bg: '#FAF8F4',
    fog: '#F8F6F1',
    fogDensity: 0.0008,
    skyNadir: '#EFEBE2',
    skyHorizon: '#FAF9F6',
    skyZenith: '#F2F5F8',
    hemiSky: '#FFFFFF',
    hemiGround: '#DFD7C8',
    dirColor: '#FFF7E8',
    dirIntensity: 1.65,
    rimColor: '#DFE8F2',
    rimIntensity: 0.38,
    starOpacity: 0,
    stardustOpacity: 0.08,
    isLightBg: true,
  },
];

export const FLOOR_BY_INDEX: Record<number, FloorBiomeMeta> = Object.fromEntries(
  FLOORS.map((f) => [f.index, f])
);

export const FLOOR_BY_ID: Record<FloorId, FloorBiomeMeta> = Object.fromEntries(
  FLOORS.map((f) => [f.id, f])
) as Record<FloorId, FloorBiomeMeta>;

export function floorIdToIndex(id: FloorId): number {
  return FLOOR_BY_ID[id]?.index ?? 0;
}

export function floorIndexToContentId(index: number): ContentFloorId | null {
  if (index < 0 || index > 8) return null;
  return `${index + 1}F` as ContentFloorId;
}

/**
 * Plateau curve biome evaluation: each floor holds its pure signature sky & fog
 * across [0 .. 0.72] of the floor height and smoothsteps across [0.72 .. 1.0].
 * Prevents 1F deep ocean from turning muddy grey during initial climb.
 */
export function evaluateBiomeBlend(altitudeY: number): {
  lowIdx: number;
  highIdx: number;
  alpha: number;
} {
  const maxFloor = FLOORS.length - 1;
  const raw = Math.max(0, Math.min(maxFloor, (altitudeY - 2.0) / FH));
  const lowIdx = Math.floor(raw);
  const highIdx = Math.min(maxFloor, lowIdx + 1);
  const frac = raw - lowIdx;
  const t = Math.max(0, Math.min(1, (frac - 0.72) / 0.28));
  const alpha = t * t * (3 - 2 * t);
  return { lowIdx, highIdx, alpha };
}

/**
 * Returns the exact helical datum elevation (y) where the spiral stair & bookcase
 * pass through a given floor's bay angle, so cantilevered bridges & plinths lock flush.
 */
export function getHelixDatumY(floorIdx: number, angleDeg: number): number {
  const normAngle = ((angleDeg % 360) + 360) % 360;
  const turns = VISUAL_TOKENS.spiral.turnsPerFloor;
  // With turnsPerFloor = 1.0, each 0..360 angle appears once per floor span
  const rawFrac = normAngle / 360 / Math.max(0.5, turns);
  // On 9F (floorIdx === 8), keep bays cleanly below 10F sanctuary floor (9 * FH)
  const maxFrac = floorIdx >= 8 ? 0.54 : 0.88;
  return floorIdx * FH + Math.min(maxFrac, Math.max(0.08, rawFrac)) * FH;
}

export function getBayPosition(bay: BaySchema): [number, number, number] {
  const floorIdx = floorIdToIndex(bay.floor);
  const rad = (bay.angleDeg * Math.PI) / 180;
  const r = VISUAL_TOKENS.spiral.specimenRadius;
  // Plinth top sits ~1.35m above the cantilevered bridge datum; specimen center sits 1.25m above plinth
  const bridgeY = getHelixDatumY(floorIdx, bay.angleDeg);
  const y = bridgeY + 2.05;
  return [Math.cos(rad) * r, y, Math.sin(rad) * r];
}

export function getBookPlacement(book: BookSchema): {
  floorIdx: number;
  angleRad: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
} {
  const floorIdx = floorIdToIndex(book.floor);
  const idxInFloor = (parseInt(book.index, 10) - 1) % 8;
  // Lock every floor's 8 dictionary books strictly inside that floor's active SpiralLibrarySpine span
  const END_HEIGHT = (VISUAL_TOKENS.spiral.totalFloors - 1) * FH * 0.952;
  const END_TURNS = (VISUAL_TOKENS.spiral.totalFloors - 1) * VISUAL_TOKENS.spiral.turnsPerFloor * 0.952;
  const fracInFloor = 0.14 + ((idxInFloor + 0.5) / 8) * (floorIdx === 8 ? 0.42 : 0.72);
  const baseY = floorIdx * FH + fracInFloor * FH;
  const tSpine = Math.min(0.992, baseY / END_HEIGHT);
  const angleRad = tSpine * END_TURNS * Math.PI * 2;
  const r = VISUAL_TOKENS.spiral.ribbonRadius - 0.14;
  // Middle shelf (shelf 2) book center aligned flush with SpiralLibrarySpine instanced books
  const y = baseY + 1.52;
  return {
    floorIdx,
    angleRad,
    x: Math.cos(angleRad) * r,
    y,
    z: Math.sin(angleRad) * r,
    rotY: -angleRad + Math.PI * 0.5,
  };
}

export function getAuditoriumPosition(floor: ContentFloorId, angleDeg: number): [number, number, number] {
  const floorIdx = floorIdToIndex(floor);
  const rad = (angleDeg * Math.PI) / 180;
  const r = VISUAL_TOKENS.spiral.observatoryRadius;
  const y = getHelixDatumY(floorIdx, angleDeg) + 0.35;
  return [Math.cos(rad) * r, y, Math.sin(rad) * r];
}

export function getFloorCameraPose(floorIdx: number): {
  camPos: [number, number, number];
  target: [number, number, number];
} {
  const clamped = Math.max(0, Math.min(9, floorIdx));
  if (clamped === 9) {
    const sanctuaryY = 9 * FH;
    // Stand on elevated outer gallery (r=9.15, y=3.08) clearing foreground brass rail cleanly below bottom-corner pedestals
    return {
      camPos: [0.0, sanctuaryY + 3.08, 9.15],
      target: [0, sanctuaryY + 4.65, -1.5],
    };
  }
  const turns = VISUAL_TOKENS.spiral.turnsPerFloor;
  if (clamped === 0) {
    const y = 2.05;
    const ribbonTheta = ((y - 0.8) / FH) * turns * Math.PI * 2;
    const camAngle = ribbonTheta + Math.PI * 0.68;
    const camR = 12.8;
    return {
      camPos: [Math.cos(camAngle) * camR, 2.65, Math.sin(camAngle) * camR],
      target: [0, 2.35, 0],
    };
  }
  const y = clamped * FH + 3.4;
  const ribbonTheta = ((y - clamped * FH - 0.8) / FH + clamped) * turns * Math.PI * 2;
  const camAngle = ribbonTheta + Math.PI * 0.88;
  const camR = 13.8;
  return {
    camPos: [Math.cos(camAngle) * camR, y + 1.25, Math.sin(camAngle) * camR],
    target: [0, y + 0.3, 0],
  };
}
