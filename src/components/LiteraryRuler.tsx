import React, { useEffect, useMemo, useRef, useState } from 'react';
import { type FloorRealm, pilgrimTelemetry } from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';

interface ActGroup {
  actIndex: number;
  label: string;
  title: string;
  floors: FloorRealm[];
}

const SHORT_ACT_LABELS = ['I', 'II', 'III', 'IV', 'V'] as const;

const IconClose: React.FC = () => (
  <svg
    width="15"
    height="15"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const LiteraryRuler: React.FC = () => {
  const worldPack = useWorldStore((s) => s.worldPack);
  const currentFloorIndex = useWorldStore((s) => s.currentFloorIndex);
  const indexDrawerOpen = useWorldStore((s) => s.indexDrawerOpen);
  const jumpToFloor = useWorldStore((s) => s.jumpToFloor);
  const setIndexDrawerOpen = useWorldStore((s) => s.setIndexDrawerOpen);

  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [drawerEntered, setDrawerEntered] = useState(false);

  const needleRef = useRef<HTMLDivElement | null>(null);
  const needleLabelRef = useRef<HTMLSpanElement | null>(null);
  const activeRowRef = useRef<HTMLButtonElement | null>(null);
  const totalFloors = worldPack.floors.length;

  const currentFloor = worldPack.floors[currentFloorIndex] ?? worldPack.floors[0];
  const isLight = currentFloor.atmosphere.isLightBg;

  const actGroups = useMemo<ActGroup[]>(() => {
    const groups = new Map<number, FloorRealm[]>();
    for (const fl of worldPack.floors) {
      const list = groups.get(fl.actIndex) ?? [];
      list.push(fl);
      groups.set(fl.actIndex, list);
    }
    return Array.from(groups.entries())
      .sort((a, b) => b[0] - a[0])
      .map(([actIndex, floors]) => ({
        actIndex,
        label: SHORT_ACT_LABELS[actIndex] ?? String(actIndex + 1),
        title: floors[0]?.actTitle.replace(/^Act\s+[IVX]+\s*/i, '') ?? '',
        floors: [...floors].sort((a, b) => b.index - a.index),
      }));
  }, [worldPack.floors]);

  // Animate drawer entry, center active floor row & Esc close
  useEffect(() => {
    if (!indexDrawerOpen) {
      setDrawerEntered(false);
      return;
    }
    const rafId = window.requestAnimationFrame(() => {
      setDrawerEntered(true);
      activeRowRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' as ScrollBehavior });
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setIndexDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [indexDrawerOpen, setIndexDrawerOpen]);

  // Direct-DOM 60fps needle positioning along uniform 20-tick elevation hairline
  useEffect(() => {
    const maxIdx = Math.max(1, totalFloors - 1);
    const updateNeedle = (progressFloors: number, floorIdx: number) => {
      const clamped = Math.max(0, Math.min(maxIdx, progressFloors));
      const topPct = (1 - clamped / maxIdx) * 100;
      if (needleRef.current) {
        needleRef.current.style.top = `${topPct.toFixed(3)}%`;
      }
      if (needleLabelRef.current) {
        const num = String(Math.max(1, Math.min(totalFloors, floorIdx + 1))).padStart(2, '0');
        needleLabelRef.current.textContent = `${num}F`;
      }
    };

    updateNeedle(pilgrimTelemetry.progressFloors, pilgrimTelemetry.currentFloorIndex);
    return pilgrimTelemetry.subscribe((progressFloors, _altY, floorIdx) => {
      updateNeedle(progressFloors, floorIdx);
    });
  }, [totalFloors]);

  const primaryInk = isLight ? 'text-[#181512]' : 'text-[#F6F1E6]';
  const mutedInk = isLight ? 'text-[#4F473E]' : 'text-[#BEB6A6]';
  const accentInk = isLight ? 'text-[#991B1B]' : 'text-[#E2C285]';
  const datumBg = isLight ? 'bg-[#181512]/22' : 'bg-[#F6F1E6]/24';
  const tickBg = isLight ? 'bg-[#181512]/35' : 'bg-[#F6F1E6]/38';
  const tickStrongBg = isLight ? 'bg-[#181512]/65' : 'bg-[#F6F1E6]/70';
  const activeMarkBg = isLight ? 'bg-[#991B1B]' : 'bg-[#DC2626]';
  const shadowCls = isLight
    ? '[text-shadow:0_1px_12px_rgba(255,253,247,0.96),0_0_20px_rgba(255,253,247,0.8)]'
    : '[text-shadow:0_1px_12px_rgba(0,0,0,0.92),0_0_16px_rgba(0,0,0,0.72)]';

  const mobilePct = Math.max(0, Math.min(1, currentFloorIndex / Math.max(1, totalFloors - 1)));
  const activePad = String(currentFloorIndex + 1).padStart(2, '0');

  const railScrimStyle: React.CSSProperties = isLight
    ? {
        background:
          'linear-gradient(to left, rgba(246, 242, 233, 0.56) 0%, rgba(246, 242, 233, 0.22) 55%, rgba(246, 242, 233, 0) 100%)',
      }
    : {
        background:
          'linear-gradient(to left, rgba(8, 11, 18, 0.58) 0%, rgba(8, 11, 18, 0.24) 58%, rgba(8, 11, 18, 0) 100%)',
      };

  return (
    <>
      {/* Subtle borderless right-edge atmospheric scrim keeping 20-tick spine & mobile scrubber legible */}
      <div
        aria-hidden="true"
        style={railScrimStyle}
        className="pointer-events-none fixed right-0 top-[18%] bottom-[18%] w-[88px] md:w-[116px] z-10 transition-opacity duration-500"
      />
      {/* Desktop ultra-minimal architectural elevation spine (zero white/dark box!) */}
      <aside
        aria-label="二十层海拔标尺"
        className={`hidden md:flex fixed right-6 lg:right-8 top-1/2 -translate-y-1/2 z-20 flex-col items-end select-none tabular-nums ${shadowCls}`}
      >
        <span className={`text-[9px] font-medium tracking-[0.18em] mb-2.5 ${mutedInk}`}>
          20
        </span>

        <div className="relative h-[300px] w-6 flex justify-end">
          {/* 1px vertical datum hairline */}
          <div className={`pointer-events-none absolute right-[2px] top-0 bottom-0 w-px ${datumBg}`} />

          {/* Smooth 60fps vermilion diamond altitude indicator */}
          <div
            ref={needleRef}
            style={{ top: '100%' }}
            className="pointer-events-none absolute right-0 -translate-y-1/2 flex items-center"
          >
            <span
              ref={needleLabelRef}
              className={`mr-6 px-1.5 py-[1px] text-[9.5px] font-semibold tracking-[0.14em] whitespace-nowrap ${accentInk} ${
                isLight ? 'bg-[#F6F2E9]/[0.88]' : 'bg-[#0C0F14]/[0.80]'
              }`}
            >
              {activePad}F
            </span>
            <span
              className={`absolute right-[-0.5px] block w-[6px] h-[6px] rotate-45 ${activeMarkBg}`}
            />
          </div>

          {/* 20 crisp interactive micro-ticks */}
          {worldPack.floors.map((fl) => {
            const topPct = (1 - fl.index / Math.max(1, totalFloors - 1)) * 100;
            const active = fl.index === currentFloorIndex;
            const hovered = fl.index === hoveredIdx;
            const isActStart = fl.index % 4 === 0;
            const pad = String(fl.index + 1).padStart(2, '0');

            return (
              <div
                key={fl.id}
                style={{ top: `${topPct.toFixed(3)}%` }}
                className="absolute right-0 -translate-y-1/2 flex items-center"
              >
                {hovered && !active && (
                  <div
                    className={`pointer-events-none mr-3 px-2 py-0.5 whitespace-nowrap text-[10.5px] tracking-[0.04em] ${
                      isLight
                        ? 'bg-[#F6F2E9]/[0.92] text-[#181512] border-r border-[#991B1B]/60'
                        : 'bg-[#0C0F14]/[0.88] text-[#F6F1E6] border-r border-[#D6B97C]/70'
                    }`}
                  >
                    <span className="opacity-65 mr-1.5">{pad}F</span>
                    <span className="font-medium">{fl.title}</span>
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => jumpToFloor(fl.index)}
                  onMouseEnter={() => setHoveredIdx(fl.index)}
                  onMouseLeave={() => setHoveredIdx((prev) => (prev === fl.index ? null : prev))}
                  aria-label={`前往 ${fl.id} ${fl.title}`}
                  className="group w-7 h-3 flex items-center justify-end cursor-pointer bg-transparent border-0 p-0"
                >
                  <span
                    className={`block h-px transition-all duration-150 ${
                      active
                        ? `w-4 ${activeMarkBg}`
                        : hovered
                        ? `w-3.5 ${isLight ? 'bg-[#181512]' : 'bg-[#F6F1E6]'}`
                        : isActStart
                        ? `w-2.5 ${tickStrongBg}`
                        : `w-1.5 ${tickBg}`
                    }`}
                  />
                </button>
              </div>
            );
          })}
        </div>

        <span className={`text-[9px] font-medium tracking-[0.18em] mt-2.5 ${mutedInk}`}>
          01
        </span>

        <button
          type="button"
          onClick={() => setIndexDrawerOpen(true)}
          aria-expanded={indexDrawerOpen}
          className={`gallery-nav-btn mt-4 text-[9.5px] font-medium tracking-[0.22em] uppercase cursor-pointer bg-transparent border-0 p-0 ${primaryInk}`}
        >
          目录
        </button>
      </aside>

      {/* Mobile frameless right-edge hairline scrubber (20 top -> 1 bottom) */}
      <aside
        aria-label="移动端楼层标尺"
        className={`flex md:hidden fixed right-3 top-1/2 -translate-y-1/2 z-20 flex-col items-center gap-2 select-none tabular-nums ${shadowCls}`}
      >
        <span className={`text-[9px] font-medium tracking-[0.14em] leading-none ${mutedInk}`}>
          20
        </span>

        <div className="relative h-44 w-6 flex items-center justify-center">
          <div className={`pointer-events-none w-px h-40 ${datumBg}`} />
          <div
            style={{ height: `${(mobilePct * 10).toFixed(3)}rem` }}
            className={`pointer-events-none absolute bottom-2 w-px ${activeMarkBg}`}
          />
          <div
            style={{ bottom: `calc(0.5rem + ${(mobilePct * 10).toFixed(3)}rem)` }}
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 translate-y-1/2 flex items-center"
          >
            <span
              className={`absolute right-4 px-1 py-[1px] text-[9.5px] font-semibold tracking-[0.12em] whitespace-nowrap ${accentInk} ${
                isLight ? 'bg-[#F6F2E9]/[0.90]' : 'bg-[#0C0F14]/[0.82]'
              }`}
            >
              {currentFloor.id}
            </span>
            <span className={`block w-[7px] h-[7px] rotate-45 ${activeMarkBg}`} />
          </div>
          <input
            type="range"
            min={0}
            max={totalFloors - 1}
            step={1}
            value={currentFloorIndex}
            onChange={(e) => jumpToFloor(Number(e.target.value))}
            aria-label="选择楼层"
            data-testid="mobile-altitude-scrubber"
            className="w-40 h-7 -rotate-90 origin-center opacity-0 cursor-pointer absolute z-10"
          />
        </div>

        <span className={`text-[9px] font-medium tracking-[0.14em] leading-none ${mutedInk}`}>
          01
        </span>
      </aside>

      {/* Sharp full-height Archival Exhibition Index Drawer */}
      {indexDrawerOpen && (
        <div className="fixed inset-0 z-40 flex justify-end">
          <button
            type="button"
            aria-label="关闭目录"
            onClick={() => setIndexDrawerOpen(false)}
            className={`absolute inset-0 bg-[#080B12]/[0.38] backdrop-blur-[2px] cursor-pointer border-0 transition-opacity duration-200 ${
              drawerEntered ? 'opacity-100' : 'opacity-0'
            }`}
          />

          <section
            role="dialog"
            aria-modal="true"
            aria-label="二十层作家目录"
            className={`relative z-10 w-[min(340px,90vw)] h-full flex flex-col tabular-nums border-l transition-transform duration-250 ease-out ${
              isLight
                ? 'bg-[#F6F2E9]/[0.97] text-[#181512] border-[#181512]/12 shadow-[-16px_0_40px_rgba(15,23,42,0.14)]'
                : 'bg-[#0C0F14]/[0.96] text-[#F6F1E6] border-[#F6F1E6]/12 shadow-[-16px_0_44px_rgba(0,0,0,0.48)]'
            } ${drawerEntered ? 'translate-x-0' : 'translate-x-full'}`}
          >
            {/* Drawer Header */}
            <div
              className={`px-6 py-5 flex items-baseline justify-between border-b shrink-0 ${
                isLight ? 'border-[#181512]/12' : 'border-[#F6F1E6]/12'
              }`}
            >
              <div>
                <div className={`text-[9.5px] font-medium tracking-[0.22em] uppercase ${accentInk}`}>
                  INDEX · 01–20
                </div>
                <h2 className="m-0 mt-1 editorial-title-display text-[19px] font-semibold">
                  二十位作家
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIndexDrawerOpen(false)}
                aria-label="关闭"
                className={`p-1.5 cursor-pointer bg-transparent border-0 transition-opacity opacity-70 hover:opacity-100 ${primaryInk}`}
              >
                <IconClose />
              </button>
            </div>

            {/* Archival ruled index list */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5 custom-scroll">
              {actGroups.map((group) => (
                <div key={group.actIndex}>
                  <div
                    className={`flex items-baseline justify-between pb-1.5 mb-1 border-b text-[9.5px] font-semibold tracking-[0.18em] uppercase ${
                      isLight
                        ? 'border-[#181512]/12 text-[#575046]'
                        : 'border-[#F6F1E6]/12 text-[#BEB6A6]'
                    }`}
                  >
                    <span className={accentInk}>ACT {group.label}</span>
                    <span className="font-normal tracking-[0.06em]">{group.title}</span>
                  </div>
                  <div className="flex flex-col">
                    {group.floors.map((fl) => {
                      const active = fl.index === currentFloorIndex;
                      const pad = String(fl.index + 1).padStart(2, '0');
                      const [authorName, ...rest] = fl.title.split('·').map((s) => s.trim());
                      const motifText = rest.join(' · ');

                      return (
                        <button
                          key={fl.id}
                          ref={active ? activeRowRef : null}
                          type="button"
                          onClick={() => jumpToFloor(fl.index)}
                          className={`group relative flex items-baseline gap-3 py-2 px-2 text-left cursor-pointer border-0 border-b transition-colors ${
                            isLight ? 'border-[#181512]/[0.06]' : 'border-[#F6F1E6]/[0.06]'
                          } ${
                            active
                              ? isLight
                                ? 'bg-[#181512]/[0.055]'
                                : 'bg-[#F6F1E6]/[0.07]'
                              : isLight
                              ? 'bg-transparent hover:bg-[#181512]/[0.035]'
                              : 'bg-transparent hover:bg-[#F6F1E6]/[0.04]'
                          }`}
                        >
                          {active && (
                            <span
                              className={`absolute left-0 top-1 bottom-1 w-[2px] ${activeMarkBg}`}
                              aria-hidden="true"
                            />
                          )}
                          <span
                            className={`text-[10px] w-5 shrink-0 tracking-[0.08em] ${
                              active ? `font-bold ${accentInk}` : `${mutedInk} opacity-75`
                            }`}
                          >
                            {pad}
                          </span>
                          <span className="flex-1 flex items-baseline justify-between gap-2 min-w-0">
                            <span
                              className={`text-[13px] truncate ${
                                active ? 'font-semibold' : 'font-medium'
                              }`}
                            >
                              {authorName}
                            </span>
                            {motifText && (
                              <span
                                className={`text-[11px] truncate shrink-0 ${
                                  isLight ? 'text-[#575046]' : 'text-[#BEB6A6]'
                                }`}
                              >
                                {motifText}
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </>
  );
};
