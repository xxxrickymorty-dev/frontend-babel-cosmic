import React, { useEffect, useMemo, useRef } from 'react';
import { type FloorRealm, pilgrimTelemetry } from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';

interface ActGroup {
  actIndex: number;
  label: string;
  floors: FloorRealm[];
}

const SHORT_ACT_LABELS = ['I', 'II', 'III', 'IV', 'V'] as const;

export const LiteraryRuler: React.FC = () => {
  const worldPack = useWorldStore((s) => s.worldPack);
  const currentFloorIndex = useWorldStore((s) => s.currentFloorIndex);
  const jumpToFloor = useWorldStore((s) => s.jumpToFloor);

  const needleRef = useRef<HTMLDivElement | null>(null);
  const needleLabelRef = useRef<HTMLSpanElement | null>(null);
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

  // Direct-DOM 60fps needle updates (zero React re-renders during scrolling)
  useEffect(() => {
    const maxIdx = Math.max(1, totalFloors - 1);
    const updateNeedle = (progressFloors: number, floorIdx: number) => {
      const pct = Math.max(0, Math.min(1, progressFloors / maxIdx));
      const topPct = (1 - pct) * 100;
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
    ? 'bg-[#FAF9F5]/80 text-[#18181B] shadow-[0_8px_24px_rgba(15,23,42,0.08),0_2px_6px_rgba(15,23,42,0.05)]'
    : 'bg-[#0F141D]/74 text-[#F8FAFC] shadow-[0_10px_28px_rgba(0,0,0,0.34),0_2px_6px_rgba(0,0,0,0.22)]';

  const mutedCls = isLight ? 'text-[#64748B]' : 'text-[#94A3B8]';
  const trackLineCls = isLight ? 'bg-[#18181B]/12' : 'bg-white/14';
  const hoverRowCls = isLight ? 'hover:bg-[#18181B]/6' : 'hover:bg-white/10';
  const actTagCls = isLight ? 'text-[#991B1B]' : 'text-[#FCA5A5]';

  return (
    <>
      {/* Desktop right-edge 20F architectural altitude ruler */}
      <aside
        aria-label="二十层文学标尺"
        className={`hidden md:flex fixed right-4 top-1/2 -translate-y-1/2 z-20 w-[164px] max-h-[calc(100vh-148px)] flex-col rounded-2xl backdrop-blur-md py-3 px-2.5 select-none tabular-nums transition-colors duration-300 ${panelSurfaceCls}`}
      >
        <div className="relative flex-1 flex flex-col justify-between min-h-[420px]">
          {/* Vertical datum track + 60fps Drafting-Red needle */}
          <div
            className={`pointer-events-none absolute left-[6px] top-1.5 bottom-1.5 w-[2px] rounded-full ${trackLineCls}`}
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
                        className={`text-[10px] font-semibold w-[22px] shrink-0 ${
                          active ? 'text-white' : mutedCls
                        }`}
                      >
                        {fl.id}
                      </span>
                      <span
                        className={`text-[10.5px] truncate leading-tight ${
                          active ? 'font-semibold text-white' : 'font-medium'
                        }`}
                      >
                        {fl.title}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Mobile compact right-edge vertical altitude scrubber */}
      <aside
        aria-label="移动端楼层标尺"
        className={`flex md:hidden fixed right-2.5 top-1/2 -translate-y-1/2 z-20 flex-col items-center gap-2 rounded-full backdrop-blur-md py-2.5 px-1.5 tabular-nums transition-colors duration-300 ${panelSurfaceCls}`}
      >
        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#DC2626] text-white leading-none">
          {currentFloor.id}
        </span>
        <div className="relative h-44 w-6 flex items-center justify-center">
          <input
            type="range"
            min={0}
            max={totalFloors - 1}
            step={1}
            value={currentFloorIndex}
            onChange={(e) => jumpToFloor(Number(e.target.value))}
            aria-label="选择楼层"
            data-testid="mobile-altitude-scrubber"
            className="w-40 h-5 -rotate-90 origin-center accent-[#DC2626] cursor-pointer"
          />
        </div>
        <span className={`text-[9px] font-semibold leading-none ${mutedCls}`}>
          20F
        </span>
      </aside>
    </>
  );
};
