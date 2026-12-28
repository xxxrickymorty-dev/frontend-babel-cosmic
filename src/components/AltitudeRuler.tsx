import { useEffect, useRef } from 'react';
import { BAYS, BAYS_BY_FLOOR } from '../data/bays';
import { FLOORS, floorIndexToContentId } from '../data/floors';
import { VISUAL_TOKENS } from '../scene/visualTokens';
import { cameraTelemetry, useLibraryStore } from '../store/useLibraryStore';

const MIN_ALTITUDE_Y = 2.4;
const MAX_ALTITUDE_Y =
  (VISUAL_TOKENS.spiral.totalFloors - 1) * VISUAL_TOKENS.spiral.floorHeight + 3.2;

export function AltitudeRuler() {
  const needleRef = useRef<HTMLDivElement>(null);
  const mobileInputRef = useRef<HTMLInputElement>(null);
  const mobileFloorRef = useRef<HTMLSpanElement>(null);
  const isScrubbingRef = useRef(false);

  const currentFloorIndex = useLibraryStore((s) => s.currentFloorIndex);
  const calibrated = useLibraryStore((s) => s.calibrated);
  const isFloorAccessible = useLibraryStore((s) => s.isFloorAccessible);
  const flyToFloor = useLibraryStore((s) => s.flyToFloor);
  const flyToSanctuary = useLibraryStore((s) => s.flyToSanctuary);

  useEffect(() => {
    return cameraTelemetry.subscribeAltitude((y, progress01) => {
      if (needleRef.current) {
        // 10F is at top (0%), 1F is at bottom (100%)
        const topPct = (1 - progress01) * 90 + 5;
        needleRef.current.style.top = `${topPct.toFixed(2)}%`;
      }
      if (mobileInputRef.current && !isScrubbingRef.current) {
        const clamped = Math.max(MIN_ALTITUDE_Y, Math.min(MAX_ALTITUDE_Y, y));
        mobileInputRef.current.value = clamped.toFixed(1);
      }
      if (mobileFloorRef.current) {
        const idx = Math.max(
          0,
          Math.min(
            VISUAL_TOKENS.spiral.totalFloors - 1,
            Math.round((y - 3.6) / VISUAL_TOKENS.spiral.floorHeight)
          )
        );
        mobileFloorRef.current.textContent = `${idx + 1}F`;
      }
    });
  }, []);

  const handleMobileScrub = (rawValue: string) => {
    const val = Number(rawValue);
    if (!Number.isFinite(val)) return;
    cameraTelemetry.requestedAltitudeY = Math.max(
      MIN_ALTITUDE_Y,
      Math.min(MAX_ALTITUDE_Y, val)
    );
  };

  const ascCount = BAYS.filter((b) => Boolean(calibrated[b.id])).length;
  const descFloors = [...FLOORS].reverse(); // 10F .. 1F

  return (
    <>
      <aside
        aria-label="十重海拔标尺"
        className="fixed right-3 top-1/2 -translate-y-1/2 z-20 hidden md:flex flex-col w-40 bg-[#FAF9F5]/95 backdrop-blur rounded-md border-l-[3px] border-zinc-900 ring-1 ring-zinc-900/10 shadow-[0_4px_12px_rgba(15,23,42,0.10),0_1px_3px_rgba(15,23,42,0.06)] overflow-hidden tabular-nums select-none"
      >
        <div className="px-2.5 py-2 border-b border-zinc-200 flex items-center justify-between bg-[#F5F4F0]">
          <span className="font-mono text-[10px] font-bold tracking-wider text-zinc-900 uppercase">
            ALTITUDE · 10F
          </span>
          <span className="font-mono text-[10px] font-semibold text-zinc-600">
            {ascCount}/27
          </span>
        </div>

        <div className="relative py-1.5 divide-y divide-zinc-200/60">
          {/* Continuous Hairline Track + Direct-DOM 60fps Red Needle */}
          <div
            aria-hidden="true"
            className="absolute right-1.5 top-2 bottom-2 w-px bg-zinc-300 pointer-events-none"
          />
          <div
            ref={needleRef}
            aria-hidden="true"
            style={{ top: '95%' }}
            className="absolute right-[3px] -translate-y-1/2 w-2 h-2 rounded-full bg-[#DC2626] ring-2 ring-[#FAF9F5] pointer-events-none transition-none"
          />

          {descFloors.map((fl) => {
            const isActive = currentFloorIndex === fl.index;
            const accessible = isFloorAccessible(fl.index);
            const contentId = floorIndexToContentId(fl.index);
            const floorBays = contentId ? BAYS_BY_FLOOR[contentId] : [];

            return (
              <button
                key={fl.id}
                type="button"
                onClick={() =>
                  fl.index === 9 ? flyToSanctuary() : flyToFloor(fl.index)
                }
                style={{ opacity: accessible ? 1 : 0.42 }}
                className={`w-full text-left pl-2.5 pr-4 py-1.5 flex items-center justify-between gap-1.5 cursor-pointer transition-colors ${
                  isActive
                    ? 'bg-zinc-900 text-white'
                    : 'hover:bg-zinc-200/60 text-zinc-800'
                }`}
              >
                <div className="min-w-0 flex items-center gap-1.5">
                  <span
                    className={`font-mono text-[10px] font-bold w-6 shrink-0 ${
                      isActive ? 'text-white' : 'text-zinc-900'
                    }`}
                  >
                    {fl.id}
                  </span>
                  <span
                    className={`text-[10px] truncate ${
                      isActive ? 'text-zinc-200' : 'text-zinc-600'
                    }`}
                  >
                    {fl.biomeTitle}
                  </span>
                </div>

                {fl.index === 9 ? (
                  <span
                    className={`font-mono text-[9px] font-bold shrink-0 ${
                      ascCount === 27
                        ? isActive
                          ? 'text-green-300'
                          : 'text-[#15803D]'
                        : isActive
                        ? 'text-zinc-300'
                        : 'text-zinc-500'
                    }`}
                  >
                    {ascCount}/27
                  </span>
                ) : (
                  <div className="flex items-center gap-0.5 shrink-0">
                    {floorBays.map((b) => {
                      const cal = Boolean(calibrated[b.id]);
                      return (
                        <span
                          key={b.id}
                          className={`w-1.5 h-1.5 rounded-full ${
                            cal ? 'bg-[#15803D]' : 'bg-[#DC2626]'
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Mobile-only compact vertical altitude range scrubber */}
      <aside
        aria-label="移动端海拔滑块"
        data-testid="mobile-altitude-scrubber"
        className="fixed right-2 top-1/2 -translate-y-1/2 z-20 flex md:hidden flex-col items-center gap-1.5 px-1.5 py-2.5 bg-[#FAF9F5]/95 backdrop-blur rounded-md border-l-[2px] border-zinc-900 ring-1 ring-zinc-900/10 shadow-[0_4px_12px_rgba(15,23,42,0.12)] tabular-nums select-none"
      >
        <span className="font-mono text-[9px] font-bold text-zinc-900 leading-none">
          10F
        </span>
        <div className="relative h-44 w-6 flex items-center justify-center">
          <input
            ref={mobileInputRef}
            type="range"
            min={MIN_ALTITUDE_Y}
            max={MAX_ALTITUDE_Y}
            step={0.1}
            defaultValue={cameraTelemetry.altitudeY}
            aria-label="平滑调节楼层高度（1F 至 10F）"
            onPointerDown={() => {
              isScrubbingRef.current = true;
            }}
            onPointerUp={() => {
              isScrubbingRef.current = false;
            }}
            onPointerCancel={() => {
              isScrubbingRef.current = false;
            }}
            onTouchStart={() => {
              isScrubbingRef.current = true;
            }}
            onTouchEnd={() => {
              isScrubbingRef.current = false;
            }}
            onChange={(e) => handleMobileScrub(e.currentTarget.value)}
            style={{
              width: '176px',
              transform: 'rotate(-90deg)',
              accentColor: '#DC2626',
            }}
            className="h-5 cursor-pointer touch-none"
          />
        </div>
        <span className="font-mono text-[9px] font-bold text-zinc-500 leading-none">
          1F
        </span>
        <span
          ref={mobileFloorRef}
          className="font-mono text-[9px] font-bold px-1 py-0.5 rounded bg-zinc-900 text-white leading-none"
        >
          {currentFloorIndex + 1}F
        </span>
      </aside>
    </>
  );
}
