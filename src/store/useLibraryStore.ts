import { create } from 'zustand';
import { acoustics } from '../audio/acoustics';
import { AUDITORIUM_BY_FLOOR } from '../data/auditoriums';
import { BAYS, BAYS_BY_FLOOR } from '../data/bays';
import { BOOKS } from '../data/books';
import {
  floorIdToIndex,
  floorIndexToContentId,
  getAuditoriumPosition,
  getBayPosition,
  getBookPlacement,
  getFloorCameraPose,
} from '../data/floors';
import type { BaySchema, ContentFloorId, FloorId } from '../data/types';
import { VISUAL_TOKENS } from '../scene/visualTokens';

const STORAGE_KEY = 'frontend-babel-cosmic-10f-v1';

const BAY_MAP: Record<string, BaySchema> = Object.fromEntries(
  BAYS.map((b) => [b.id, b])
);
const BOOK_MAP = Object.fromEntries(BOOKS.map((b) => [b.id, b]));

export interface HoveredBookInfo {
  id: string;
  term: string;
  primitive: string;
  floor: ContentFloorId;
  x: number;
  y: number;
}

export interface HoveredSpecimenInfo {
  id: string;
  codeIndex: string;
  title: string;
  floor: ContentFloorId;
  calibrated: boolean;
  x: number;
  y: number;
}

export interface FlightRequest {
  id: number;
  camPos: [number, number, number];
  target: [number, number, number];
  onArrive?: () => void;
}

/**
 * Non-reactive 60fps camera altitude telemetry shared directly with AltitudeRuler,
 * TopHUD elevation readout, and BiomeProps distance culling (zero setState inside useFrame).
 */
export const cameraTelemetry = {
  altitudeY: 3.6,
  currentFloorIndex: 0,
  requestedAltitudeY: null as number | null,
  listeners: new Set<(y: number, progress01: number) => void>(),
  subscribeAltitude(fn: (y: number, progress01: number) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  },
  emitAltitude(y: number, progress01: number): void {
    for (const fn of this.listeners) {
      fn(y, progress01);
    }
  },
};

export type CodexFormat = 'cursor' | 'claude' | 'agents';

interface PersistedSlice {
  switches: Record<string, boolean>;
  calibrated: Record<string, boolean>;
  codexBays: string[];
  codexBooks: string[];
  audPassed: Record<ContentFloorId, boolean>;
  strictClimb: boolean;
  soundEnabled: boolean;
  codexFmt: CodexFormat;
}

const VALID_CONTENT_FLOORS: readonly ContentFloorId[] = [
  '1F',
  '2F',
  '3F',
  '4F',
  '5F',
  '6F',
  '7F',
  '8F',
  '9F',
];

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function normalizeCodexFmt(v: unknown): CodexFormat {
  if (v === 'claude' || v === 'agents') return v;
  return 'cursor';
}

function buildDefaultPersisted(): PersistedSlice {
  const switches: Record<string, boolean> = {};
  const calibrated: Record<string, boolean> = {};
  for (const bay of BAYS) {
    calibrated[bay.id] = false;
    for (const sw of bay.switches) {
      switches[sw.id] = false;
    }
  }
  return {
    switches,
    calibrated,
    codexBays: [],
    codexBooks: [],
    audPassed: {
      '1F': false,
      '2F': false,
      '3F': false,
      '4F': false,
      '5F': false,
      '6F': false,
      '7F': false,
      '8F': false,
      '9F': false,
    },
    strictClimb: false,
    soundEnabled: true,
    codexFmt: 'cursor',
  };
}

function loadPersisted(): PersistedSlice {
  const defaults = buildDefaultPersisted();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedSlice>;
    const switches = { ...defaults.switches, ...(parsed.switches ?? {}) };
    const calibrated: Record<string, boolean> = {};
    for (const bay of BAYS) {
      calibrated[bay.id] = bay.switches.every((sw) => Boolean(switches[sw.id]));
    }
    const validBayIds = new Set(BAYS.map((b) => b.id));
    const validBookIds = new Set(BOOKS.map((b) => b.id));
    const codexBays = Array.isArray(parsed.codexBays)
      ? parsed.codexBays.filter((id) => validBayIds.has(id))
      : defaults.codexBays;
    const codexBooks = Array.isArray(parsed.codexBooks)
      ? parsed.codexBooks.filter((id) => validBookIds.has(id))
      : defaults.codexBooks;
    const audPassed = { ...defaults.audPassed, ...(parsed.audPassed ?? {}) };
    const strictClimb = Boolean(parsed.strictClimb);
    const soundEnabled =
      typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true;
    const codexFmt = normalizeCodexFmt(parsed.codexFmt);
    acoustics.setEnabled(soundEnabled);
    return {
      switches,
      calibrated,
      codexBays,
      codexBooks,
      audPassed,
      strictClimb,
      soundEnabled,
      codexFmt,
    };
  } catch {
    return defaults;
  }
}

function savePersisted(slice: PersistedSlice): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(slice));
  } catch {
    // Ignore storage quota or sandbox restrictions
  }
}

let nextFlightId = 1;
let nextToastId = 1;
let toastTimer: number | null = null;

export interface LibraryState extends PersistedSlice {
  activeModal: null | 'bay' | 'aud' | 'dict' | 'codex';
  activeBayId: string | null;
  activeXrayId: string | null;
  activeAudFloor: ContentFloorId | null;
  activeDrawerBookId: string | null;
  currentFloorIndex: number; // 0 (1F) .. 9 (10F)
  hoveredBook: HoveredBookInfo | null;
  hoveredSpecimen: HoveredSpecimenInfo | null;
  toast: { id: number; message: string } | null;
  flightRequest: FlightRequest | null;
  cinemaTour: boolean;

  toggleSwitch: (bayId: string, switchId: string) => void;
  resetBay: (bayId: string) => void;
  toggleBayCodex: (bayId: string) => void;
  toggleBookCodex: (bookId: string) => void;
  collectAllCodex: () => void;
  passAuditorium: (floor: ContentFloorId) => void;
  setCodexFmt: (fmt: CodexFormat) => void;
  importProgress: (payload: unknown) => {
    ok: boolean;
    error?: string;
    calibratedCount?: number;
    codexCount?: number;
  };

  openBayModal: (bayId: string, presetXrayId?: string | null) => void;
  openAudModal: (floor: ContentFloorId) => void;
  openDictModal: () => void;
  openCodexModal: () => void;
  closeAllModals: () => void;
  openBookDrawer: (bookId: string) => void;
  closeBookDrawer: () => void;
  setActiveXrayId: (id: string | null) => void;

  setCurrentFloorIndex: (floorIdx: number) => void;
  setHoveredBook: (info: HoveredBookInfo | null) => void;
  setHoveredSpecimen: (info: HoveredSpecimenInfo | null) => void;
  clearFlightRequest: () => void;

  toggleStrictClimb: () => void;
  toggleSound: () => void;
  toggleCinemaTour: (force?: boolean) => void;
  showToast: (message: string) => void;

  flyToFloor: (floorIdx: number, onArrive?: () => void) => void;
  flyToBay: (bayId: string, onArrive?: () => void) => void;
  flyToBook: (bookId: string, onArrive?: () => void) => void;
  flyToAud: (floor: ContentFloorId, onArrive?: () => void) => void;
  flyToSanctuary: (onArrive?: () => void) => void;
  flyToNextUncalibrated: () => void;

  isFloorCalibrated: (floorIdx: number) => boolean;
  isFloorAccessible: (floorIdx: number) => boolean;
}

const initialPersisted = loadPersisted();

function extractPersisted(s: LibraryState): PersistedSlice {
  return {
    switches: s.switches,
    calibrated: s.calibrated,
    codexBays: s.codexBays,
    codexBooks: s.codexBooks,
    audPassed: s.audPassed,
    strictClimb: s.strictClimb,
    soundEnabled: s.soundEnabled,
    codexFmt: s.codexFmt,
  };
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  ...initialPersisted,
  activeModal: null,
  activeBayId: null,
  activeXrayId: null,
  activeAudFloor: null,
  activeDrawerBookId: null,
  currentFloorIndex: 0,
  hoveredBook: null,
  hoveredSpecimen: null,
  toast: null,
  flightRequest: null,
  cinemaTour: false,

  isFloorCalibrated: (floorIdx: number) => {
    const fId = floorIndexToContentId(floorIdx);
    if (!fId) return false;
    const list = BAYS_BY_FLOOR[fId];
    const cal = get().calibrated;
    return list.length > 0 && list.every((b) => Boolean(cal[b.id]));
  },

  isFloorAccessible: (floorIdx: number) => {
    const state = get();
    if (!state.strictClimb || floorIdx <= 0) return true;
    return state.isFloorCalibrated(floorIdx - 1);
  },

  showToast: (message: string) => {
    const id = nextToastId++;
    set({ toast: { id, message } });
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 2600);
  },

  toggleSwitch: (bayId: string, switchId: string) => {
    const bay = BAY_MAP[bayId];
    if (!bay) return;
    const state = get();
    const wasCal = Boolean(state.calibrated[bayId]);
    const nextVal = !state.switches[switchId];
    acoustics.playSwitch(nextVal);

    const nextSwitches = { ...state.switches, [switchId]: nextVal };
    const allOn = bay.switches.every((sw) => Boolean(nextSwitches[sw.id]));
    const nextCalibrated = { ...state.calibrated, [bayId]: allOn };
    let nextCodexBays = state.codexBays;

    if (allOn && !wasCal) {
      if (!state.codexBays.includes(bayId)) {
        nextCodexBays = [...state.codexBays, bayId];
      }
      acoustics.playAscensionChord();
      get().showToast(`[${bayId}] 校准完成 · 典籍已飞升入驻 10F 天堂圣殿`);
    }

    set({
      switches: nextSwitches,
      calibrated: nextCalibrated,
      codexBays: nextCodexBays,
    });
    savePersisted(extractPersisted(get()));
  },

  resetBay: (bayId: string) => {
    const bay = BAY_MAP[bayId];
    if (!bay) return;
    const state = get();
    const nextSwitches = { ...state.switches };
    for (const sw of bay.switches) {
      nextSwitches[sw.id] = false;
    }
    const nextCalibrated = { ...state.calibrated, [bayId]: false };
    acoustics.playSwitch(false);
    set({
      switches: nextSwitches,
      calibrated: nextCalibrated,
      activeXrayId: null,
    });
    savePersisted(extractPersisted(get()));
    get().showToast(`已重置 ${bayId} 为 AI 模板反面教材`);
  },

  toggleBayCodex: (bayId: string) => {
    const state = get();
    const has = state.codexBays.includes(bayId);
    const nextCodexBays = has
      ? state.codexBays.filter((id) => id !== bayId)
      : [...state.codexBays, bayId];
    acoustics.playSwitch(!has);
    set({ codexBays: nextCodexBays });
    savePersisted(extractPersisted(get()));
    get().showToast(has ? `已从法典移除 ${bayId}` : `已收录 ${bayId} 至 10F 法典`);
  },

  toggleBookCodex: (bookId: string) => {
    const state = get();
    const has = state.codexBooks.includes(bookId);
    const nextCodexBooks = has
      ? state.codexBooks.filter((id) => id !== bookId)
      : [...state.codexBooks, bookId];
    acoustics.playSwitch(!has);
    set({ codexBooks: nextCodexBooks });
    savePersisted(extractPersisted(get()));
    get().showToast(has ? '已移出字典收录' : '已收录词条至 10F 法典');
  },

  collectAllCodex: () => {
    const allIds = BAYS.map((b) => b.id);
    acoustics.playAscensionChord();
    set({ codexBays: allIds });
    savePersisted(extractPersisted(get()));
    get().showToast('已收录全部 27 卷典籍规范');
  },

  passAuditorium: (floor: ContentFloorId) => {
    const state = get();
    const nextAudPassed = { ...state.audPassed, [floor]: true };
    acoustics.playAscensionChord();
    set({ audPassed: nextAudPassed });
    savePersisted(extractPersisted(get()));
  },

  setCodexFmt: (fmt: CodexFormat) => {
    acoustics.playSwitch(true);
    set({ codexFmt: fmt });
    savePersisted(extractPersisted(get()));
  },

  importProgress: (payload: unknown) => {
    if (!isPlainObject(payload)) {
      return { ok: false, error: '无效的 JSON 结构：需要顶层对象' };
    }
    const recognizedKeys = [
      'switches',
      'codexBays',
      'codexBooks',
      'audPassed',
      'strictClimb',
      'soundEnabled',
      'codexFmt',
    ];
    const hasRecognized = recognizedKeys.some((k) => k in payload);
    if (!hasRecognized) {
      return { ok: false, error: '未检测到有效的进度字段（switches / codexBays / audPassed）' };
    }

    const defaults = buildDefaultPersisted();
    const validSwitchIds = new Set(Object.keys(defaults.switches));
    const switches: Record<string, boolean> = { ...defaults.switches };
    if ('switches' in payload) {
      if (!isPlainObject(payload.switches)) {
        return { ok: false, error: 'switches 字段必须为对象' };
      }
      for (const [k, v] of Object.entries(payload.switches)) {
        if (validSwitchIds.has(k) && typeof v === 'boolean') {
          switches[k] = v;
        }
      }
    }

    const calibrated: Record<string, boolean> = {};
    let calibratedCount = 0;
    for (const bay of BAYS) {
      const done = bay.switches.every((sw) => Boolean(switches[sw.id]));
      calibrated[bay.id] = done;
      if (done) calibratedCount++;
    }

    const validBayIds = new Set(BAYS.map((b) => b.id));
    let codexBays: string[] = [];
    if ('codexBays' in payload) {
      if (!Array.isArray(payload.codexBays)) {
        return { ok: false, error: 'codexBays 字段必须为数组' };
      }
      codexBays = Array.from(
        new Set(
          payload.codexBays.filter(
            (id): id is string => typeof id === 'string' && validBayIds.has(id)
          )
        )
      );
    }

    const validBookIds = new Set(BOOKS.map((b) => b.id));
    let codexBooks: string[] = [];
    if ('codexBooks' in payload) {
      if (!Array.isArray(payload.codexBooks)) {
        return { ok: false, error: 'codexBooks 字段必须为数组' };
      }
      codexBooks = Array.from(
        new Set(
          payload.codexBooks.filter(
            (id): id is string => typeof id === 'string' && validBookIds.has(id)
          )
        )
      );
    }

    const audPassed: Record<ContentFloorId, boolean> = { ...defaults.audPassed };
    if ('audPassed' in payload) {
      if (!isPlainObject(payload.audPassed)) {
        return { ok: false, error: 'audPassed 字段必须为对象' };
      }
      for (const fid of VALID_CONTENT_FLOORS) {
        if (typeof payload.audPassed[fid] === 'boolean') {
          audPassed[fid] = payload.audPassed[fid] as boolean;
        }
      }
    }

    const strictClimb =
      typeof payload.strictClimb === 'boolean'
        ? payload.strictClimb
        : get().strictClimb;
    const soundEnabled =
      typeof payload.soundEnabled === 'boolean'
        ? payload.soundEnabled
        : get().soundEnabled;
    const codexFmt =
      'codexFmt' in payload ? normalizeCodexFmt(payload.codexFmt) : get().codexFmt;

    const nextSlice: PersistedSlice = {
      switches,
      calibrated,
      codexBays,
      codexBooks,
      audPassed,
      strictClimb,
      soundEnabled,
      codexFmt,
    };
    acoustics.setEnabled(soundEnabled);
    acoustics.playAscensionChord();
    set(nextSlice);
    savePersisted(nextSlice);
    return {
      ok: true,
      calibratedCount,
      codexCount: codexBays.length,
    };
  },

  openBayModal: (bayId: string, presetXrayId: string | null = null) => {
    if (!BAY_MAP[bayId]) return;
    acoustics.playShutter();
    set({
      activeModal: 'bay',
      activeBayId: bayId,
      activeXrayId: presetXrayId,
      activeAudFloor: null,
      hoveredBook: null,
      hoveredSpecimen: null,
      cinemaTour: false,
    });
  },

  openAudModal: (floor: ContentFloorId) => {
    if (!AUDITORIUM_BY_FLOOR[floor]) return;
    acoustics.playShutter();
    set({
      activeModal: 'aud',
      activeAudFloor: floor,
      activeBayId: null,
      activeXrayId: null,
      hoveredBook: null,
      hoveredSpecimen: null,
      cinemaTour: false,
    });
  },

  openDictModal: () => {
    acoustics.playShutter();
    set({
      activeModal: 'dict',
      hoveredBook: null,
      hoveredSpecimen: null,
      cinemaTour: false,
    });
  },

  openCodexModal: () => {
    acoustics.playShutter();
    set({
      activeModal: 'codex',
      hoveredBook: null,
      hoveredSpecimen: null,
      cinemaTour: false,
    });
  },

  closeAllModals: () => {
    set({
      activeModal: null,
      activeBayId: null,
      activeXrayId: null,
      activeAudFloor: null,
    });
  },

  openBookDrawer: (bookId: string) => {
    if (!BOOK_MAP[bookId]) return;
    acoustics.playBookSlide();
    set({ activeDrawerBookId: bookId, cinemaTour: false });
  },

  closeBookDrawer: () => {
    set({ activeDrawerBookId: null });
  },

  setActiveXrayId: (id: string | null) => {
    acoustics.playShutter();
    set({ activeXrayId: id });
  },

  setCurrentFloorIndex: (floorIdx: number) => {
    if (get().currentFloorIndex !== floorIdx) {
      set({ currentFloorIndex: floorIdx });
    }
  },

  setHoveredBook: (info: HoveredBookInfo | null) => {
    set({ hoveredBook: info });
  },

  setHoveredSpecimen: (info: HoveredSpecimenInfo | null) => {
    set({ hoveredSpecimen: info });
  },

  clearFlightRequest: () => {
    set({ flightRequest: null });
  },

  toggleStrictClimb: () => {
    const next = !get().strictClimb;
    acoustics.playSwitch(next);
    set({ strictClimb: next });
    savePersisted(extractPersisted(get()));
    get().showToast(
      next
        ? '已切换：严格爬塔（校准当前星环解锁上层）'
        : '已切换：自由漫游（可直达 1F–10F 任意星环）'
    );
  },

  toggleSound: () => {
    const next = !get().soundEnabled;
    acoustics.setEnabled(next);
    if (next) acoustics.playSwitch(true);
    set({ soundEnabled: next });
    savePersisted(extractPersisted(get()));
  },

  toggleCinemaTour: (force?: boolean) => {
    const next = typeof force === 'boolean' ? force : !get().cinemaTour;
    acoustics.playGlide();
    set({ cinemaTour: next });
    if (typeof force !== 'boolean') {
      get().showToast(
        next ? '已开启电影巡航 · 从深海自动攀升至天堂圣殿' : '已暂停电影巡航'
      );
    }
  },

  flyToFloor: (floorIdx: number, onArrive?: () => void) => {
    const clamped = Math.max(0, Math.min(9, floorIdx));
    const state = get();
    if (!state.isFloorAccessible(clamped)) {
      state.showToast(`严格爬塔模式：请先校准 ${clamped}F 全部标本再登楼`);
      acoustics.playSwitch(false);
      return;
    }
    acoustics.playGlide();
    const pose = getFloorCameraPose(clamped);
    set({
      cinemaTour: false,
      flightRequest: {
        id: nextFlightId++,
        camPos: pose.camPos,
        target: pose.target,
        onArrive,
      },
    });
  },

  flyToSanctuary: (onArrive?: () => void) => {
    get().flyToFloor(9, onArrive);
  },

  flyToNextUncalibrated: () => {
    const state = get();
    let nextBay: BaySchema | null = null;
    for (const floorId of VALID_CONTENT_FLOORS) {
      const floorBays = BAYS_BY_FLOOR[floorId];
      const found = floorBays.find((b) => !state.calibrated[b.id]);
      if (found) {
        nextBay = found;
        break;
      }
    }
    if (!nextBay) {
      state.showToast('全部 27 座标本已完成校准 · 可前往 10F 法典圣殿导出');
      return;
    }
    const targetBay = nextBay;
    const floorIdx = floorIdToIndex(targetBay.floor as FloorId);
    if (!state.isFloorAccessible(floorIdx)) {
      state.showToast(`严格爬塔模式：请先解锁 ${targetBay.floor}`);
      acoustics.playSwitch(false);
      return;
    }
    state.flyToBay(targetBay.id, () => {
      get().openBayModal(targetBay.id);
    });
  },

  flyToBay: (bayId: string, onArrive?: () => void) => {
    const bay = BAY_MAP[bayId];
    if (!bay) return;
    const floorIdx = floorIdToIndex(bay.floor as FloorId);
    const state = get();
    if (!state.isFloorAccessible(floorIdx)) {
      state.showToast(`严格爬塔模式：请先解锁 ${bay.floor}`);
      acoustics.playSwitch(false);
      return;
    }
    acoustics.playGlide();
    const [bx, by, bz] = getBayPosition(bay);
    const rad = (bay.angleDeg * Math.PI) / 180;
    const camR = VISUAL_TOKENS.spiral.specimenRadius + 0.2;
    const camAngle = rad + 0.54;
    const camPos: [number, number, number] = [
      Math.cos(camAngle) * camR,
      by + 0.75,
      Math.sin(camAngle) * camR,
    ];
    set({
      cinemaTour: false,
      flightRequest: {
        id: nextFlightId++,
        camPos,
        target: [bx, by, bz],
        onArrive,
      },
    });
  },

  flyToBook: (bookId: string, onArrive?: () => void) => {
    const bk = BOOK_MAP[bookId];
    if (!bk) return;
    const placement = getBookPlacement(bk);
    const state = get();
    if (!state.isFloorAccessible(placement.floorIdx)) {
      state.showToast(`严格爬塔模式：请先解锁 ${bk.floor}`);
      acoustics.playSwitch(false);
      return;
    }
    acoustics.playGlide();
    const camR = VISUAL_TOKENS.spiral.ribbonRadius - 3.6;
    const camPos: [number, number, number] = [
      Math.cos(placement.angleRad) * camR,
      placement.y + 0.35,
      Math.sin(placement.angleRad) * camR,
    ];
    set({
      cinemaTour: false,
      flightRequest: {
        id: nextFlightId++,
        camPos,
        target: [placement.x, placement.y, placement.z],
        onArrive,
      },
    });
  },

  flyToAud: (floor: ContentFloorId, onArrive?: () => void) => {
    const aud = AUDITORIUM_BY_FLOOR[floor];
    if (!aud) return;
    const floorIdx = floorIdToIndex(floor);
    const state = get();
    if (!state.isFloorAccessible(floorIdx)) {
      state.showToast(`严格爬塔模式：请先解锁 ${floor}`);
      acoustics.playSwitch(false);
      return;
    }
    acoustics.playGlide();
    const [ax, ay, az] = getAuditoriumPosition(floor, aud.angleDeg);
    const rad = (aud.angleDeg * Math.PI) / 180;
    const camR = VISUAL_TOKENS.spiral.observatoryRadius - 4.2;
    set({
      cinemaTour: false,
      flightRequest: {
        id: nextFlightId++,
        camPos: [Math.cos(rad - 0.12) * camR, ay + 1.4, Math.sin(rad - 0.12) * camR],
        target: [ax, ay + 0.4, az],
        onArrive,
      },
    });
  },
}));
