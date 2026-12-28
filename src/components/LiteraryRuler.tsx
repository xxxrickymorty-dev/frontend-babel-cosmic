import React, { useEffect, useMemo, useRef } from 'react';
import { type FloorRealm, pilgrimTelemetry } from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';

interface ActGroup {
  actIndex: number;
  label: string;
  floors: FloorRealm[];
}

const SHORT_ACT_LABELS = ['I', 'II', 'III', 'IV', 'V'] as const;

function getRulerLabel(floor: FloorRealm): string {
  return floor.title;
}

export const LiteraryRuler: React.FC = () => {
  const worldPack = useWorldStore((s) => s.worldPack);
  const currentFloorIndex = useWorldStore((s) => s.currentFloorIndex);
  const jumpToFloor = useWorldStore((s) => s.jumpToFloor);

  const needleRef = useRef<HTMLDivElement | null>(null);
  const needleLabelRef = useRef<HTMLSpanElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const btnRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const rowCentersPctRef = useRef<number[]>([]);
  const totalFloors = worldPack.floors.length;

  const currentFloor = worldPack.floors[currentFloorIndex] ?? worldPack.floors[0];
  const isLight = currentFloor.atmosphere.isLightBg;

  // Group floors descending (20F at top -> 1F at bottom) by Act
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
        floors: [...floors].sort((a, b) => b.index - a.index),
      }));
  }, [worldPack.floors]);

  // Measure true vertical centers of all 20 floor buttons inside the ACT-grouped track
  useEffect(() => {
    const measureCenters = () => {
      const track = trackRef.current;
      if (!track) return;
      const trackRect = track.getBoundingClientRect();
      if (trackRect.height <= 1) return;
      const next: number[] = [];
      for (let i = 0; i < totalFloors; i++) {
        const btn = btnRefs.current[i];
        if (btn) {
          const r = btn.getBoundingClientRect();
          const centerY = r.top + r.height * 0.5 - trackRect.top;
          next[i] = Math.max(0, Math.min(100, (centerY / trackRect.height) * 100));
        } else {
          next[i] = (1 - i / Math.max(1, totalFloors - 1)) * 100;
        }
      }
      rowCentersPctRef.current = next;
    };

    const rafId = window.requestAnimationFrame(measureCenters);
    window.addEventListener('resize', measureCenters);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', measureCenters);
    };
  }, [totalFloors, actGroups]);

  // Direct-DOM 60fps needle updates interpolated precisely between measured button centers
  useEffect(() => {
    const maxIdx = Math.max(1, totalFloors - 1);
    const updateNeedle = (progressFloors: number, floorIdx: number) => {
      const clamped = Math.max(0, Math.min(maxIdx, progressFloors));
      const centers = rowCentersPctRef.current;
      let topPct: number;
      if (centers.length === totalFloors) {
        const lo = Math.floor(clamped);
        const hi = Math.min(maxIdx, Math.ceil(clamped));
        const frac = clamped - lo;
        topPct = centers[lo] + (centers[hi] - centers[lo]) * frac;
      } else {
        topPct = (1 - clamped / maxIdx) * 100;
      }
      if (needleRef.current) {
        needleRef.current.style.top = `${topPct.toFixed(3)}%`;
      }
      if (needleLabelRef.current) {
        needleLabelRef.current.textContent = `${Math.max(1, Math.min(totalFloors, floorIdx + 1))}F`;
      }
    };

    updateNeedle(pilgrimTelemetry.progressFloors, pilgrimTelemetry.currentFloorIndex);
    return pilgrimTelemetry.subscribe((progressFloors, _altY, floorIdx) => {
      updateNeedle(progressFloors, floorIdx);
    });
  }, [totalFloors]);

  const panelSurfaceCls = isLight
    ? 'bg-[#FAF9F5]/[0.92] text-[#0F172A] shadow-[0_10px_28px_rgba(15,23,42,0.14),0_2px_6px_rgba(15,23,42,0.06)]'
    : 'bg-[#0C1119]/[0.88] text-[#F8FAFC] shadow-[0_12px_32px_rgba(0,0,0,0.46),0_2px_8px_rgba(0,0,0,0.3)]';

  const mutedCls = isLight ? 'text-[#475569]' : 'text-[#CBD5E1]';
  const trackLineCls = isLight ? 'bg-[#0F172A]/[0.16]' : 'bg-white/[0.22]';
  const hoverRowCls = isLight ? 'hover:bg-[#0F172A]/[0.08]' : 'hover:bg-white/[0.12]';
  const actTagCls = isLight ? 'text-[#991B1B]' : 'text-[#FCA5A5]';
  const mobilePct = Math.max(0, Math.min(1, currentFloorIndex / Math.max(1, totalFloors - 1)));

  return (
    <>
      {/* Desktop right-edge 20F architectural altitude ruler */}
      <aside
        aria-label="二十层文学标尺"
        className={`hidden md:flex fixed right-4 top-1/2 -translate-y-1/2 z-20 w-[202px] max-h-[calc(100vh-148px)] flex-col rounded-2xl backdrop-blur-md py-2.5 px-2.5 overflow-y-auto no-scrollbar select-none tabular-nums transition-colors duration-300 ${panelSurfaceCls}`}
      >
        <div className="relative flex-1 flex flex-col justify-between min-h-[380px]">
          {/* Vertical datum track + 60fps Drafting-Red needle */}
          <div
            ref={trackRef}
            className={`pointer-events-none absolute left-[6px] top-0 bottom-0 w-[2px] rounded-full ${trackLineCls}`}
          >
            <div
              ref={needleRef}
              style={{ top: '99%' }}
              className="absolute -left-[4px] -translate-y-1/2 flex items-center"
            >
              <span className="block w-[10px] h-[10px] rounded-full bg-[#DC2626] shadow-[0_0_0_2px_rgba(255,255,255,0.85),0_2px_6px_rgba(220,38,38,0.45)]" />
              <span
                ref={needleLabelRef}
                className="sr-only"
              >
                {currentFloorIndex + 1}F
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between h-full gap-1.5 pl-4">
            {actGroups.map((group) => (
              <div key={group.actIndex} className="flex flex-col gap-[1px]">
                <div className={`text-[9px] font-bold tracking-[0.14em] uppercase px-1.5 mb-[1px] ${actTagCls}`}>
                  ACT {group.label}
                </div>
                {group.floors.map((fl) => {
                  const active = fl.index === currentFloorIndex;
                  return (
                    <button
                      key={fl.id}
                      ref={(el) => {
                        btnRefs.current[fl.index] = el;
                      }}
                      type="button"
                      onClick={() => jumpToFloor(fl.index)}
                      title={`${fl.id} · ${fl.title}`}
                      className={`group flex items-center gap-1.5 rounded-md px-1.5 py-[2px] text-left cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#DC2626] text-white'
                          : `${hoverRowCls}`
                      }`}
                    >
                      <span
                        className={`text-[9.5px] text-right w-[22px] shrink-0 ${
                          active ? 'font-bold text-white' : `font-medium opacity-75 ${mutedCls}`
                        }`}
                      >
                        {fl.id}
                      </span>
                      <span
                        className={`text-[10.5px] whitespace-nowrap truncate leading-tight ${
                          active ? 'font-semibold text-white' : 'font-medium'
                        }`}
                      >
                        {getRulerLabel(fl)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Mobile compact right-edge vertical altitude scrubber (20F top -> 1F bottom) */}
      <aside
        aria-label="移动端楼层标尺"
        className={`flex md:hidden fixed right-2.5 top-1/2 -translate-y-1/2 z-20 flex-col items-center gap-2 rounded-full backdrop-blur-md py-2.5 px-2 tabular-nums transition-colors duration-300 ${panelSurfaceCls}`}
      >
        <span
          className={`text-[10px] font-bold leading-none ${
            isLight ? 'text-[#0F172A]' : 'text-[#F8FAFC]'
          }`}
        >
          20F
        </span>

        <div className="relative h-44 w-6 flex items-center justify-center">
          {/* Vertical datum track */}
          <div className={`pointer-events-none w-[3px] h-40 rounded-full ${trackLineCls}`} />
          {/* Filled altitude bar rising from 1F bottom */}
          <div
            style={{ height: `${(mobilePct * 10).toFixed(3)}rem` }}
            className="pointer-events-none absolute bottom-2 w-[3px] rounded-full bg-[#DC2626]"
          />
          {/* Visual thumb dot & tracking active floor pill */}
          <div
            style={{ bottom: `calc(0.5rem + ${(mobilePct * 10).toFixed(3)}rem)` }}
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 translate-y-1/2 flex items-center"
          >
            <span className="absolute right-4 rounded-full bg-[#DC2626] text-white text-[10px] font-bold px-1.5 py-0.5 leading-none whitespace-nowrap shadow-[0_2px_8px_rgba(220,38,38,0.42)]">
              {currentFloor.id}
            </span>
            <span className="block w-3.5 h-3.5 rounded-full bg-[#DC2626] ring-2 ring-white shadow-[0_2px_8px_rgba(220,38,38,0.45)]" />
          </div>
          {/* Accessible range input rotated so min(0)=bottom(1F), max(19)=top(20F) */}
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

        <span
          className={`text-[10px] font-bold leading-none ${
            isLight ? 'text-[#0F172A]' : 'text-[#F8FAFC]'
          }`}
        >
          1F
        </span>
      </aside>
    </>
  );
};
