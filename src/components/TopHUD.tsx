import { useEffect, useRef, useState } from 'react';
import { AUDITORIUM_BY_FLOOR } from '../data/auditoriums';
import { BAYS, BAYS_BY_FLOOR } from '../data/bays';
import { BOOKS_BY_FLOOR } from '../data/books';
import {
  FLOOR_BY_INDEX,
  FLOORS,
  floorIndexToContentId,
} from '../data/floors';
import { cameraTelemetry, useLibraryStore } from '../store/useLibraryStore';

function compactBayTitle(title: string): string {
  return title.replace(/\s*[（(][^）)]*[）)]\s*/g, '').trim();
}

export function TopHUD() {
  const elevRef = useRef<HTMLSpanElement>(null);
  const [legendVisible, setLegendVisible] = useState(true);

  const currentFloorIndex = useLibraryStore((s) => s.currentFloorIndex);
  const calibrated = useLibraryStore((s) => s.calibrated);
  const strictClimb = useLibraryStore((s) => s.strictClimb);
  const soundEnabled = useLibraryStore((s) => s.soundEnabled);
  const cinemaTour = useLibraryStore((s) => s.cinemaTour);
  const audPassed = useLibraryStore((s) => s.audPassed);
  const hoveredBook = useLibraryStore((s) => s.hoveredBook);
  const hoveredSpecimen = useLibraryStore((s) => s.hoveredSpecimen);
  const toast = useLibraryStore((s) => s.toast);

  const flyToFloor = useLibraryStore((s) => s.flyToFloor);
  const flyToBay = useLibraryStore((s) => s.flyToBay);
  const flyToBook = useLibraryStore((s) => s.flyToBook);
  const flyToAud = useLibraryStore((s) => s.flyToAud);
  const flyToSanctuary = useLibraryStore((s) => s.flyToSanctuary);
  const flyToNextUncalibrated = useLibraryStore((s) => s.flyToNextUncalibrated);
  const openBayModal = useLibraryStore((s) => s.openBayModal);
  const openAudModal = useLibraryStore((s) => s.openAudModal);
  const openDictModal = useLibraryStore((s) => s.openDictModal);
  const openCodexModal = useLibraryStore((s) => s.openCodexModal);
  const toggleStrictClimb = useLibraryStore((s) => s.toggleStrictClimb);
  const toggleSound = useLibraryStore((s) => s.toggleSound);
  const toggleCinemaTour = useLibraryStore((s) => s.toggleCinemaTour);
  const showToast = useLibraryStore((s) => s.showToast);

  useEffect(() => {
    return cameraTelemetry.subscribeAltitude((y) => {
      if (elevRef.current) {
        elevRef.current.textContent = `Y +${Math.max(0, y - 2.4).toFixed(1)}m`;
      }
    });
  }, []);

  const ascCount = BAYS.filter((b) => Boolean(calibrated[b.id])).length;
  const floorMeta = FLOOR_BY_INDEX[currentFloorIndex] ?? FLOORS[0];
  const contentFloorId = floorIndexToContentId(currentFloorIndex);
  const currentFloorBays = contentFloorId ? BAYS_BY_FLOOR[contentFloorId] : [];
  const currentFloorBooks = contentFloorId ? BOOKS_BY_FLOOR[contentFloorId] : [];

  return (
    <>
      {/* TOP SWISS EDITORIAL HUD */}
      <header className="fixed top-0 left-0 right-0 z-30 bg-[#FAF9F5]/95 backdrop-blur border-t-[3px] border-zinc-900 border-b border-zinc-900/10 shadow-[0_4px_12px_rgba(15,23,42,0.08),0_1px_3px_rgba(15,23,42,0.04)] tabular-nums">
        {/* Row 1: Identity, Biome Altitude & Global Actions */}
        <div className="px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="font-mono text-xs font-bold tracking-wider text-zinc-900 shrink-0">
              FRONTEND BABEL
            </span>
            <span className="font-mono text-[10px] text-zinc-600 bg-[#F5F4F0] px-1.5 py-0.5 rounded shrink-0">
              10F COSMIC
            </span>
            <span className="hidden md:inline-block h-3.5 w-px bg-zinc-300" />
            <span className="text-[11px] font-semibold text-zinc-900 truncate">
              {floorMeta.id} · {floorMeta.orbitTitle} · {floorMeta.biomeTitle}
            </span>
            <span
              ref={elevRef}
              className="hidden sm:inline-block font-mono text-[11px] text-[#52525B]"
            >
              Y +{Math.max(0, cameraTelemetry.altitudeY - 2.4).toFixed(1)}m
            </span>
            <span
              className={`font-mono text-[11px] px-2 py-0.5 rounded shrink-0 ${
                ascCount === 27
                  ? 'bg-[#F0FDF4] text-[#166534] font-semibold'
                  : 'bg-[#F5F4F0] text-zinc-700'
              }`}
            >
              已飞升典籍 {ascCount}/27
            </span>
          </div>

          {/* Mobile Compact Floor Jumpers */}
          <nav
            className="flex md:hidden items-center gap-1 overflow-x-auto no-scrollbar max-w-full"
            aria-label="楼层直梯"
          >
            {FLOORS.map((fl) => (
              <button
                key={fl.id}
                type="button"
                onClick={() =>
                  fl.index === 9 ? flyToSanctuary() : flyToFloor(fl.index)
                }
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded cursor-pointer ${
                  currentFloorIndex === fl.index
                    ? 'bg-zinc-900 text-white'
                    : 'bg-white text-zinc-700 border border-zinc-200'
                }`}
              >
                {fl.id}
              </button>
            ))}
          </nav>

          {/* Global Action Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full flex-nowrap">
            <button
              type="button"
              onClick={openDictModal}
              className="text-[11px] font-medium px-2.5 py-1 rounded bg-white shadow-[0_1px_2px_rgba(15,23,42,0.07)] hover:bg-zinc-100 text-zinc-800 cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <svg
                className="w-3.5 h-3.5 text-zinc-500 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="M20 20l-3.5-3.5" />
              </svg>
              <span>检索</span>
              <span className="font-mono text-[10px] text-[#52525B]">⌘K</span>
            </button>
            <button
              type="button"
              onClick={() => toggleCinemaTour()}
              className={`text-[11px] font-medium px-2.5 py-1 rounded shadow-[0_1px_2px_rgba(15,23,42,0.07)] cursor-pointer transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                cinemaTour
                  ? 'bg-[#15803D] text-white'
                  : 'bg-white hover:bg-zinc-100 text-zinc-800'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  cinemaTour ? 'bg-white animate-pulse' : 'bg-zinc-400'
                }`}
              />
              <span>{cinemaTour ? '巡航中' : '电影巡航'}</span>
            </button>
            <button
              type="button"
              onClick={openCodexModal}
              className="text-[11px] font-medium px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 text-white cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              10F 法典
            </button>
            <button
              type="button"
              onClick={toggleStrictClimb}
              className={`text-[11px] font-medium px-2.5 py-1 rounded shadow-[0_1px_2px_rgba(15,23,42,0.07)] cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                strictClimb
                  ? 'bg-[#DC2626] text-white'
                  : 'bg-white hover:bg-zinc-100 text-zinc-800'
              }`}
            >
              {strictClimb ? '严格爬塔' : '自由漫游'}
            </button>
            <button
              type="button"
              onClick={toggleSound}
              className="text-[11px] font-medium px-2 py-1 rounded bg-white shadow-[0_1px_2px_rgba(15,23,42,0.07)] hover:bg-zinc-100 text-zinc-800 cursor-pointer transition-colors flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  soundEnabled ? 'bg-[#15803D]' : 'bg-zinc-400'
                }`}
              />
              <span>{soundEnabled ? '音效 ON' : '音效 OFF'}</span>
            </button>
          </div>
        </div>

        {/* Row 2: Dynamic Sub-Bar for Active Orbit Spaces */}
        <div className="px-3 sm:px-5 py-1.5 bg-[#F5F4F0]/90 border-t border-zinc-200/80 flex items-center gap-1.5 overflow-x-auto no-scrollbar text-[11px]">
          <span className="font-mono text-[10px] font-bold text-zinc-500 uppercase tracking-wider mr-1 shrink-0">
            {floorMeta.biomeSubtitle}
          </span>

          {currentFloorBays.map((b) => {
            const isCal = Boolean(calibrated[b.id]);
            return (
              <button
                key={b.id}
                type="button"
                title={b.title}
                onClick={() => flyToBay(b.id, () => openBayModal(b.id))}
                className="px-2 py-0.5 rounded bg-white hover:bg-zinc-900 hover:text-white text-zinc-800 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                    isCal ? 'bg-[#15803D]' : 'bg-[#DC2626]'
                  }`}
                />
                <span className="font-mono text-[10px] font-bold shrink-0">{b.codeIndex}</span>
                <span>{compactBayTitle(b.title)}</span>
              </button>
            );
          })}

          {contentFloorId && AUDITORIUM_BY_FLOOR[contentFloorId] && (
            <button
              type="button"
              onClick={() =>
                flyToAud(contentFloorId, () => openAudModal(contentFloorId))
              }
              className="px-2 py-0.5 rounded bg-white hover:bg-zinc-900 hover:text-white text-zinc-800 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors cursor-pointer flex items-center gap-1 shrink-0"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  audPassed[contentFloorId] ? 'bg-[#15803D]' : 'bg-zinc-400'
                }`}
              />
              <span>{contentFloorId} 观象台</span>
            </button>
          )}

          {currentFloorBooks.length > 0 && (
            <button
              type="button"
              onClick={() =>
                flyToBook(currentFloorBooks[0].id, () =>
                  showToast('悬停或点击书脊，即可抽书查阅 10 秒前端字典')
                )
              }
              className="px-2 py-0.5 rounded bg-white/80 hover:bg-zinc-200 text-zinc-700 transition-colors cursor-pointer shrink-0"
            >
              抽书字典 {currentFloorBooks.length} 本
            </button>
          )}

          {currentFloorIndex === 9 && (
            <button
              type="button"
              onClick={openCodexModal}
              className="px-2.5 py-0.5 rounded bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer shrink-0 whitespace-nowrap font-medium"
            >
              打开《27 卷天堂设计法典》
            </button>
          )}

          {ascCount < 27 && (
            <button
              type="button"
              onClick={flyToNextUncalibrated}
              className="ml-auto px-2 py-0.5 rounded bg-white hover:bg-zinc-900 hover:text-white text-zinc-800 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors cursor-pointer flex items-center gap-1.5 shrink-0 whitespace-nowrap font-medium"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] shrink-0" />
              <span>下一待校准</span>
            </button>
          )}
        </div>
      </header>

      {/* FLOATING BOOK HOVER TOOLTIP */}
      {hoveredBook && (
        <div
          style={{
            left: Math.min(window.innerWidth - 230, hoveredBook.x + 14),
            top: Math.max(92, hoveredBook.y - 22),
          }}
          className="fixed z-30 pointer-events-none bg-white/95 border-l-[3px] border-zinc-900 shadow-[0_4px_12px_rgba(15,23,42,0.12)] rounded px-2.5 py-1.5 text-xs max-w-[220px]"
        >
          <div className="font-mono font-bold text-zinc-900 truncate">
            {hoveredBook.floor} · {hoveredBook.term}
          </div>
          <div className="font-mono text-[10px] text-zinc-500 truncate mt-0.5">
            {hoveredBook.primitive}
          </div>
          <div className="text-[10px] text-[#DC2626] font-medium mt-0.5">
            点击抽书查阅 · 10秒字典
          </div>
        </div>
      )}

      {/* FLOATING SPECIMEN HOVER TOOLTIP */}
      {hoveredSpecimen && !hoveredBook && (
        <div
          style={{
            left: Math.min(window.innerWidth - 240, hoveredSpecimen.x + 14),
            top: Math.max(92, hoveredSpecimen.y - 22),
          }}
          className="fixed z-30 pointer-events-none bg-white/95 border-l-[3px] border-zinc-900 shadow-[0_4px_12px_rgba(15,23,42,0.12)] rounded px-2.5 py-1.5 text-xs max-w-[230px]"
        >
          <div className="flex items-center gap-1.5">
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                hoveredSpecimen.calibrated ? 'bg-[#15803D]' : 'bg-[#DC2626]'
              }`}
            />
            <span className="font-mono font-bold text-zinc-900">
              {hoveredSpecimen.codeIndex} · {hoveredSpecimen.id}
            </span>
          </div>
          <div className="text-[11px] font-medium text-zinc-800 truncate mt-0.5">
            {hoveredSpecimen.title}
          </div>
          <div className="text-[10px] text-zinc-500 mt-0.5">
            点击打开 Braun 标本调音台
          </div>
        </div>
      )}

      {/* BOTTOM-LEFT NAVIGATION LEGEND */}
      <footer className="hidden md:block fixed bottom-4 left-4 z-20 pointer-events-none">
        {legendVisible ? (
          <div className="pointer-events-auto bg-[#FAF9F5]/95 backdrop-blur ring-1 ring-zinc-900/10 shadow-[0_4px_12px_rgba(15,23,42,0.10)] rounded px-3 py-1.5 text-[11px] text-zinc-700 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span>
              <strong className="font-mono text-zinc-900">滚轮 / ↑↓</strong> 螺旋升降
            </span>
            <span>
              <strong className="font-mono text-zinc-900">拖拽</strong> 自由环视
            </span>
            <span>
              <strong className="font-mono text-zinc-900">Shift+滚轮</strong> 远近焦距
            </span>
            <span>
              <strong className="font-mono text-zinc-900">悬停书脊</strong> 抽书查字典
            </span>
            <span>
              <strong className="font-mono text-zinc-900">⌘K</strong> 全局检索
            </span>
            <button
              type="button"
              onClick={() => setLegendVisible(false)}
              aria-label="隐藏操作提示"
              title="隐藏操作提示"
              className="ml-0.5 font-mono text-xs leading-none px-1 py-0.5 rounded text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 cursor-pointer transition-colors"
            >
              ×
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setLegendVisible(true)}
            aria-label="显示操作提示"
            className="pointer-events-auto bg-[#FAF9F5]/95 backdrop-blur ring-1 ring-zinc-900/10 shadow-[0_4px_12px_rgba(15,23,42,0.10)] rounded px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:text-zinc-900 hover:bg-white cursor-pointer transition-colors"
          >
            操作提示
          </button>
        )}
      </footer>

      {/* NON-BLOCKING TOAST */}
      {toast && (
        <div className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 bg-zinc-900 text-white text-xs font-medium px-4 py-2 rounded shadow-lg pointer-events-none">
          {toast.message}
        </div>
      )}
    </>
  );
}
