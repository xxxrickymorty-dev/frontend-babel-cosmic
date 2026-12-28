import React, { useState } from 'react';
import { ART_STYLE_LABELS } from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';

const IconFootprints: React.FC = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4" />
  </svg>
);

const IconOrbit: React.FC = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="8" />
    <ellipse cx="12" cy="12" rx="11" ry="4" transform="rotate(-22 12 12)" />
  </svg>
);

const IconClimb: React.FC = () => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M4 18h4v-4h4v-4h4V6h4" />
  </svg>
);

const IconSound: React.FC<{ on: boolean }> = ({ on }) => (
  <svg
    width="14"
    height="14"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    {on ? (
      <>
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
      </>
    ) : (
      <>
        <line x1="23" y1="9" x2="17" y2="15" />
        <line x1="17" y1="9" x2="23" y2="15" />
      </>
    )}
  </svg>
);

const IconClose: React.FC = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <line x1="18" y1="6" x2="6" y2="18" />
    <line x1="6" y1="6" x2="18" y2="18" />
  </svg>
);

export const LiteraryHUD: React.FC = () => {
  const [hintDismissed, setHintDismissed] = useState(false);

  const worldPack = useWorldStore((s) => s.worldPack);
  const currentFloorIndex = useWorldStore((s) => s.currentFloorIndex);
  const cameraMode = useWorldStore((s) => s.cameraMode);
  const autoClimb = useWorldStore((s) => s.autoClimb);
  const soundEnabled = useWorldStore((s) => s.soundEnabled);
  const artStyleOverride = useWorldStore((s) => s.artStyleOverride);
  const hoveredBook = useWorldStore((s) => s.hoveredBook);

  const setCameraMode = useWorldStore((s) => s.setCameraMode);
  const toggleAutoClimb = useWorldStore((s) => s.toggleAutoClimb);
  const toggleSound = useWorldStore((s) => s.toggleSound);

  const floor = worldPack.floors[currentFloorIndex] ?? worldPack.floors[0];
  const isLight = floor.atmosphere.isLightBg;
  const activeStyle = artStyleOverride === 'auto' ? floor.artStyle : artStyleOverride;
  const styleLabel = ART_STYLE_LABELS[activeStyle];

  const surfaceCls = isLight
    ? 'bg-[#FAF9F5]/[0.92] text-[#0F172A] shadow-[0_8px_24px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)]'
    : 'bg-[#0C1119]/[0.88] text-[#F8FAFC] shadow-[0_10px_28px_rgba(0,0,0,0.42),0_2px_6px_rgba(0,0,0,0.28)]';

  const mutedTextCls = isLight ? 'text-[#475569]' : 'text-[#CBD5E1]';
  const idleBtnCls = isLight
    ? 'text-[#0F172A] hover:bg-[#0F172A]/[0.08]'
    : 'text-[#F8FAFC] hover:bg-white/[0.14]';

  const activeModeBtnCls = 'bg-[#DC2626] text-white shadow-[0_2px_6px_rgba(220,38,38,0.28)]';
  const activeClimbBtnCls = isLight
    ? 'bg-[#065F46] text-white shadow-[0_2px_6px_rgba(6,95,70,0.25)]'
    : 'bg-[#059669] text-white shadow-[0_2px_6px_rgba(5,150,105,0.3)]';
  const activeSoundBtnCls = isLight
    ? 'bg-[#0F172A] text-white shadow-[0_2px_6px_rgba(15,23,42,0.22)]'
    : 'bg-[#F8FAFC] text-[#0F172A] shadow-[0_2px_6px_rgba(0,0,0,0.24)]';
  const floorIdAccentCls = isLight ? 'text-[#991B1B]' : 'text-[#FCA5A5]';

  return (
    <>
      <header className="pointer-events-none fixed top-0 left-0 right-0 z-20 p-3 md:p-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between tabular-nums">
        {/* Top-left floating gallery pill */}
        <div
          className={`pointer-events-auto inline-flex items-center gap-2.5 self-start max-w-full rounded-full backdrop-blur-md px-3.5 py-2 border-l-[3px] border-[#DC2626] transition-colors duration-300 ${surfaceCls}`}
        >
          <span className="text-[11px] font-semibold tracking-[0.14em] uppercase whitespace-nowrap shrink-0">
            BABEL · 20F
          </span>
          <span
            className={`w-px h-3.5 shrink-0 ${isLight ? 'bg-[#18181B]/[0.18]' : 'bg-white/[0.22]'}`}
            aria-hidden="true"
          />
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="flex items-baseline gap-1.5 min-w-0 truncate">
              <span className={`text-[11px] font-bold tracking-[0.04em] shrink-0 ${floorIdAccentCls}`}>
                {floor.id}
              </span>
              <span className="text-[13px] font-semibold whitespace-nowrap truncate">
                {floor.title}
              </span>
            </span>
            <span
              className={`hidden sm:inline text-[11px] font-medium whitespace-nowrap shrink-0 ${mutedTextCls}`}
            >
              {styleLabel}
            </span>
          </div>
        </div>

        {/* Top-right compact pill row */}
        <nav
          aria-label="视图控制"
          className={`pointer-events-auto flex items-center gap-1 flex-nowrap overflow-x-auto no-scrollbar max-w-full self-start sm:self-auto rounded-full backdrop-blur-md p-1 transition-colors duration-300 ${surfaceCls}`}
        >
          <button
            type="button"
            data-testid="camera-mode-toggle"
            onClick={() => setCameraMode(cameraMode === 'pilgrim' ? 'free' : 'pilgrim')}
            aria-pressed={cameraMode === 'pilgrim'}
            aria-label={cameraMode === 'pilgrim' ? '切换为自由环视' : '切换为跟随旅人'}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              cameraMode === 'pilgrim' ? activeModeBtnCls : idleBtnCls
            }`}
          >
            {cameraMode === 'pilgrim' ? <IconFootprints /> : <IconOrbit />}
            <span>{cameraMode === 'pilgrim' ? '跟随旅人' : '自由环视'}</span>
          </button>

          <button
            type="button"
            onClick={() => toggleAutoClimb()}
            aria-pressed={autoClimb}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              autoClimb ? activeClimbBtnCls : idleBtnCls
            }`}
          >
            <IconClimb />
            <span>自动攀登</span>
          </button>

          <button
            type="button"
            onClick={toggleSound}
            aria-pressed={soundEnabled}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              soundEnabled ? activeSoundBtnCls : idleBtnCls
            }`}
          >
            <IconSound on={soundEnabled} />
            <span>{soundEnabled ? '音效 开' : '音效 关'}</span>
          </button>
        </nav>
      </header>

      {/* Bottom-left desktop dismissible control hint */}
      {!hintDismissed && (
        <div
          className={`hidden md:flex fixed bottom-4 left-4 z-20 items-center gap-2.5 rounded-full backdrop-blur-md px-3.5 py-1.5 text-[11px] font-medium tabular-nums transition-colors duration-300 ${surfaceCls}`}
        >
          <span className={mutedTextCls}>滚轮 / ↑↓ 逐级登阶 · 拖拽 环视 · 点击书脊 翻阅</span>
          <button
            type="button"
            onClick={() => setHintDismissed(true)}
            aria-label="隐藏操作提示"
            className={`p-0.5 rounded-full cursor-pointer transition-colors ${idleBtnCls}`}
          >
            <IconClose />
          </button>
        </div>
      )}

      {/* Bottom-center restrained epigraph strip */}
      <footer className="pointer-events-none fixed bottom-3 md:bottom-4 left-3 right-14 md:left-1/2 md:right-auto md:-translate-x-1/2 z-20 flex justify-center md:max-w-[min(640px,calc(100vw-25rem))] tabular-nums">
        <div
          className={`rounded-2xl backdrop-blur-md px-4 py-2 text-center border-l-[3px] border-[#DC2626] transition-colors duration-300 ${surfaceCls}`}
        >
          <div className="flex items-center justify-center gap-2 text-[10px] font-semibold tracking-[0.08em] uppercase mb-0.5">
            <span className={floorIdAccentCls}>
              {floor.actTitle}
            </span>
            <span className={mutedTextCls}>·</span>
            <span className={mutedTextCls}>{floor.region}</span>
          </div>
          <p className="text-[12px] md:text-[13px] font-medium leading-snug line-clamp-2 md:line-clamp-1">
            {floor.epigraph}
          </p>
        </div>
      </footer>

      {/* Floating hovered-book tooltip */}
      {hoveredBook && (
        <div
          role="tooltip"
          style={{
            left: Math.min(
              typeof window !== 'undefined' ? window.innerWidth - 220 : hoveredBook.x + 14,
              hoveredBook.x + 14
            ),
            top: Math.max(12, hoveredBook.y - 54),
          }}
          className="pointer-events-none fixed z-30 rounded-lg bg-[#0F141D]/[0.92] text-white backdrop-blur-md px-3 py-2 border-l-[3px] border-[#DC2626] shadow-[0_10px_24px_rgba(0,0,0,0.32)] tabular-nums max-w-[210px]"
        >
          <div className="text-[12px] font-semibold leading-tight truncate">
            《{hoveredBook.title}》
          </div>
          <div className="text-[10px] text-[#CBD5E1] mt-0.5 truncate">
            {hoveredBook.author} · {hoveredBook.floorIndex + 1}F
          </div>
        </div>
      )}
    </>
  );
};
