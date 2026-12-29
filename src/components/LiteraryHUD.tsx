import React, { useEffect, useState } from 'react';
import { ART_STYLE_LABELS, type LiteraryPassage, pilgrimTelemetry } from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';
import { enterBabelVR } from '../xr/xrStore';

const ROMAN_NUMERALS = ['I', 'II', 'III'] as const;

const IconSound: React.FC<{ on: boolean }> = ({ on }) => (
  <svg
    width="13"
    height="13"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.6"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
    {on ? (
      <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
    ) : (
      <>
        <line x1="22" y1="9" x2="16" y2="15" />
        <line x1="16" y1="9" x2="22" y2="15" />
      </>
    )}
  </svg>
);

const IconClose: React.FC = () => (
  <svg
    width="11"
    height="11"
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

function splitAuthorAndMotif(title: string): { author: string; motif: string } {
  const parts = title.split('·').map((s) => s.trim());
  if (parts.length >= 2) {
    return { author: parts[0], motif: parts.slice(1).join(' · ') };
  }
  return { author: title, motif: '' };
}

export const LiteraryHUD: React.FC = () => {
  const [hintDismissed, setHintDismissed] = useState(false);
  const [autoPassageIdx, setAutoPassageIdx] = useState(0);
  const [manualPassageIdx, setManualPassageIdx] = useState<number | null>(null);
  const [vrNotice, setVrNotice] = useState<string | null>(null);
  const [vrPending, setVrPending] = useState(false);

  const worldPack = useWorldStore((s) => s.worldPack);
  const currentFloorIndex = useWorldStore((s) => s.currentFloorIndex);
  const cameraMode = useWorldStore((s) => s.cameraMode);
  const autoClimb = useWorldStore((s) => s.autoClimb);
  const soundEnabled = useWorldStore((s) => s.soundEnabled);
  const indexDrawerOpen = useWorldStore((s) => s.indexDrawerOpen);
  const artStyleOverride = useWorldStore((s) => s.artStyleOverride);
  const hoveredBook = useWorldStore((s) => s.hoveredBook);
  const xrSessionActive = useWorldStore((s) => s.xrSessionActive);

  const setCameraMode = useWorldStore((s) => s.setCameraMode);
  const toggleAutoClimb = useWorldStore((s) => s.toggleAutoClimb);
  const toggleSound = useWorldStore((s) => s.toggleSound);
  const toggleIndexDrawer = useWorldStore((s) => s.toggleIndexDrawer);

  const floor = worldPack.floors[currentFloorIndex] ?? worldPack.floors[0];
  const isLight = floor.atmosphere.isLightBg;
  const activeStyle = artStyleOverride === 'auto' ? floor.artStyle : artStyleOverride;
  const styleLabel = ART_STYLE_LABELS[activeStyle];
  const { author, motif } = splitAuthorAndMotif(floor.title);
  const padNum = String(floor.index + 1).padStart(2, '0');

  const passages: LiteraryPassage[] =
    floor.passages && floor.passages.length > 0
      ? floor.passages
      : [
          {
            lines: [floor.originalQuote ?? floor.epigraph],
            citation: floor.originalCitation ?? floor.region,
          },
        ];

  // Reset manual passage choice whenever the user changes floor
  useEffect(() => {
    setManualPassageIdx(null);
    setAutoPassageIdx(0);
  }, [currentFloorIndex]);

  useEffect(() => {
    if (!vrNotice) return;
    const timer = window.setTimeout(() => setVrNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [vrNotice]);

  const handleEnterVR = async () => {
    if (vrPending) return;
    setVrPending(true);
    try {
      const res = await enterBabelVR();
      if (!res.ok && res.message) {
        setVrNotice(res.message);
      }
    } finally {
      setVrPending(false);
    }
  };

  // Choreograph passage I -> II -> III automatically as the Pilgrim climbs across each floor
  useEffect(() => {
    let lastBucket = -1;
    const unsub = pilgrimTelemetry.subscribe((progressFloors, _altY, floorIdx) => {
      const local = Math.max(0, Math.min(0.999, progressFloors - floorIdx));
      const bucket = Math.min(passages.length - 1, Math.floor(local * passages.length));
      if (bucket !== lastBucket) {
        lastBucket = bucket;
        setAutoPassageIdx(bucket);
      }
    });
    return unsub;
  }, [passages.length]);

  const activePassageIdx = Math.min(
    passages.length - 1,
    manualPassageIdx !== null ? manualPassageIdx : autoPassageIdx
  );
  const activePassage = passages[activePassageIdx];

  const isCJK = floor.originalLang === 'zh' || floor.originalLang === 'ja';
  const primaryInk = isLight ? 'text-[#181512]' : 'text-[#F6F1E6]';
  const secondaryInk = isLight ? 'text-[#29241E]' : 'text-[#DDD5C7]';
  const mutedInk = isLight ? 'text-[#423C34]' : 'text-[#BEB6A6]';
  const accentInk = isLight ? 'text-[#991B1B]' : 'text-[#E2C285]';
  const ruleBg = isLight ? 'bg-[#181512]/25' : 'bg-[#F6F1E6]/28';
  const accentRuleBg = isLight ? 'bg-[#991B1B]/75' : 'bg-[#D6B97C]/80';

  const textShadowCls = isLight
    ? '[text-shadow:0_1px_16px_rgba(255,253,247,0.92),0_0_28px_rgba(255,253,247,0.72)]'
    : '[text-shadow:0_2px_20px_rgba(0,0,0,0.76),0_1px_4px_rgba(0,0,0,0.88)]';

  // Soft borderless radial optical scrim (zero visible box edge) ensuring crisp contrast on any sky or dome ribs
  const scrimStyle: React.CSSProperties = isLight
    ? {
        background:
          'radial-gradient(ellipse 62% 76% at 16% 24%, rgba(247, 244, 236, 0.78) 0%, rgba(247, 244, 236, 0.40) 38%, rgba(247, 244, 236, 0) 70%)',
      }
    : {
        background:
          'radial-gradient(ellipse 56% 72% at 14% 12%, rgba(8, 11, 18, 0.62) 0%, rgba(8, 11, 18, 0.28) 38%, rgba(8, 11, 18, 0) 70%)',
      };

  // Ultra-soft localized borderless radial veil behind the passage block (melts bright 20F ribs without any card edge)
  const passageScrimStyle: React.CSSProperties = isLight
    ? {
        background:
          'radial-gradient(ellipse 68% 66% at 40% 46%, rgba(247, 244, 236, 0.78) 0%, rgba(247, 244, 236, 0.44) 44%, rgba(247, 244, 236, 0) 76%)',
      }
    : {
        background:
          'radial-gradient(ellipse 68% 66% at 40% 46%, rgba(8, 11, 18, 0.46) 0%, rgba(8, 11, 18, 0.18) 48%, rgba(8, 11, 18, 0) 76%)',
      };

  const footnoteScrimStyle: React.CSSProperties = isLight
    ? {
        background:
          'radial-gradient(ellipse at 12% 88%, rgba(246, 242, 233, 0.84) 0%, rgba(246, 242, 233, 0.48) 42%, rgba(246, 242, 233, 0) 74%)',
      }
    : {
        background:
          'radial-gradient(ellipse at 12% 88%, rgba(8, 11, 18, 0.66) 0%, rgba(8, 11, 18, 0.28) 44%, rgba(8, 11, 18, 0) 74%)',
      };

  // Precompute staggered character timing across all lines of the active passage
  const allCharsCount = Math.max(
    1,
    activePassage.lines.reduce(
      (sum, line) => sum + Array.from(line.replace(/\s+/g, '')).length,
      0
    )
  );
  const maxCascadeMs = 1500;
  const rawStepMs = isCJK ? 46 : 20;
  const stepMs = Math.min(rawStepMs, maxCascadeMs / allCharsCount);
  const citeDelayMs = Math.round(allCharsCount * stepMs + 140);
  let charCounter = 0;

  const navScrimStyle: React.CSSProperties = isLight
    ? {
        background:
          'radial-gradient(ellipse 68% 72% at 88% 12%, rgba(246, 242, 233, 0.72) 0%, rgba(246, 242, 233, 0.30) 44%, rgba(246, 242, 233, 0) 76%)',
      }
    : {
        background:
          'radial-gradient(ellipse 68% 72% at 88% 12%, rgba(8, 11, 18, 0.68) 0%, rgba(8, 11, 18, 0.32) 46%, rgba(8, 11, 18, 0) 78%)',
      };

  if (xrSessionActive) return null;

  return (
    <>
      {/* Borderless optical sky scrim behind top-left masthead & literary passages */}
      <div
        aria-hidden="true"
        style={scrimStyle}
        className="pointer-events-none fixed top-0 left-0 w-[min(920px,100vw)] h-[440px] z-10 transition-opacity duration-500"
      />
      {/* Borderless optical sky scrim behind top-right navigation controls */}
      <div
        aria-hidden="true"
        style={navScrimStyle}
        className="pointer-events-none fixed top-0 right-0 w-[min(460px,70vw)] h-[140px] z-10 transition-opacity duration-500"
      />

      {/* Frameless Exhibition Masthead & Minimal Text Navigation */}
      <header
        className={`pointer-events-none fixed top-0 left-0 right-0 z-20 px-4 sm:px-6 md:px-8 pt-4 md:pt-6 flex items-start justify-between gap-3 tabular-nums ${textShadowCls}`}
      >
        {/* Top-left architectural masthead (zero pill/card box) */}
        <div className="min-w-0 max-w-[60vw] sm:max-w-[52vw]">
          <div className={`flex items-center gap-2 text-[9.5px] md:text-[10px] font-medium tracking-[0.22em] uppercase ${mutedInk}`}>
            <span className={primaryInk}>BABEL</span>
            <span aria-hidden="true" className="opacity-45">/</span>
            <span className={`font-semibold ${accentInk}`}>{padNum} · 20</span>
            <span aria-hidden="true" className="hidden sm:inline opacity-45">/</span>
            <span className="hidden sm:inline whitespace-nowrap">{styleLabel}</span>
          </div>
          <div className={`mt-1 flex items-baseline gap-2.5 min-w-0 ${primaryInk}`}>
            <h1 className="m-0 editorial-title-display text-[20px] sm:text-[23px] md:text-[27px] font-semibold leading-none whitespace-nowrap">
              {author}
            </h1>
            {motif && (
              <span className={`hidden sm:inline text-[12px] md:text-[13px] tracking-[0.06em] whitespace-nowrap truncate ${secondaryInk}`}>
                {motif}
              </span>
            )}
          </div>
        </div>

        {/* Top-right bare typographic controls (zero rounded pills) */}
        <nav
          aria-label="视图控制"
          className={`pointer-events-auto flex items-center gap-2.5 sm:gap-3.5 md:gap-4 shrink-0 pt-0.5 text-[11px] font-medium tracking-[0.14em] ${primaryInk}`}
        >
          <button
            type="button"
            data-testid="camera-mode-toggle"
            data-active={cameraMode === 'pilgrim'}
            onClick={() => setCameraMode(cameraMode === 'pilgrim' ? 'free' : 'pilgrim')}
            aria-pressed={cameraMode === 'pilgrim'}
            aria-label={cameraMode === 'pilgrim' ? '切换为自由环视' : '切换为跟随旅人'}
            className="gallery-nav-btn inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer bg-transparent border-0 p-0 text-inherit"
          >
            <span
              className={`inline-block w-[5px] h-[5px] rounded-full transition-colors ${
                cameraMode === 'pilgrim'
                  ? 'bg-[#DC2626]'
                  : isLight
                  ? 'border border-[#181512]/55 bg-transparent'
                  : 'border border-[#F6F1E6]/60 bg-transparent'
              }`}
              aria-hidden="true"
            />
            <span>{cameraMode === 'pilgrim' ? '跟随' : '环视'}</span>
          </button>

          <span className={`w-px h-2.5 shrink-0 ${ruleBg}`} aria-hidden="true" />

          <button
            type="button"
            data-active={autoClimb}
            onClick={() => toggleAutoClimb()}
            aria-pressed={autoClimb}
            className="gallery-nav-btn inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer bg-transparent border-0 p-0 text-inherit"
          >
            <span
              className={`inline-block w-[5px] h-[5px] rounded-full transition-colors ${
                autoClimb
                  ? 'bg-[#059669]'
                  : isLight
                  ? 'border border-[#181512]/40 bg-transparent'
                  : 'border border-[#F6F1E6]/45 bg-transparent'
              }`}
              aria-hidden="true"
            />
            <span>漫游</span>
          </button>

          <span className={`w-px h-2.5 shrink-0 ${ruleBg}`} aria-hidden="true" />

          <button
            type="button"
            data-active={soundEnabled}
            onClick={toggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? '关闭音效' : '开启音效'}
            className={`gallery-nav-btn inline-flex items-center gap-1 whitespace-nowrap cursor-pointer bg-transparent border-0 p-0 ${
              soundEnabled ? primaryInk : `${mutedInk} opacity-65`
            }`}
          >
            <IconSound on={soundEnabled} />
            <span className="hidden sm:inline">声景</span>
          </button>

          <span className={`inline-block w-px h-2.5 shrink-0 ${ruleBg}`} aria-hidden="true" />

          <button
            type="button"
            data-testid="index-drawer-toggle"
            data-active={indexDrawerOpen}
            onClick={toggleIndexDrawer}
            aria-expanded={indexDrawerOpen}
            className="inline-flex gallery-nav-btn items-center whitespace-nowrap cursor-pointer bg-transparent border-0 p-0 text-inherit"
          >
            <span>目录</span>
          </button>

          <span className={`inline-block w-px h-2.5 shrink-0 ${ruleBg}`} aria-hidden="true" />

          <button
            type="button"
            data-testid="enter-vr-btn"
            onClick={handleEnterVR}
            disabled={vrPending}
            aria-label="进入 VR 模式（Apple Vision Pro WebXR）"
            className="inline-flex gallery-nav-btn items-center whitespace-nowrap cursor-pointer bg-transparent border-0 p-0 text-inherit disabled:opacity-50"
          >
            <span>VR</span>
          </button>
        </nav>
      </header>

      {/* Top-left multi-passage kinetic original-language inscription */}
      <section
        key={`${floor.id}-${activePassageIdx}`}
        aria-label="文学原文"
        lang={floor.originalLang}
        className="pointer-events-none fixed top-[74px] sm:top-[84px] md:top-[96px] left-4 sm:left-6 md:left-8 z-20 max-w-[min(330px,calc(100vw-68px))] sm:max-w-[min(420px,54vw)] md:max-w-[min(460px,42vw)]"
      >
        <div
          aria-hidden="true"
          style={passageScrimStyle}
          className="pointer-events-none absolute -top-7 -right-14 -bottom-9 -left-8 -z-10"
        />
        <div className={`w-10 h-px mb-3 md:mb-3.5 ${accentRuleBg}`} aria-hidden="true" />

        <blockquote
          className={`m-0 space-y-1 md:space-y-1.5 ${primaryInk} ${textShadowCls} ${
            isCJK
              ? 'editorial-quote-cjk text-[18px] sm:text-[21px] md:text-[25px] leading-[1.48]'
              : 'editorial-quote-latin text-[16.5px] sm:text-[19px] md:text-[22px] leading-[1.38] tracking-[0.01em]'
          }`}
        >
          {activePassage.lines.map((line, li) => {
            const tokens = line.split(/(\s+)/);
            return (
              <div key={`line-${li}`} className="block">
                {tokens.map((tok, ti) => {
                  if (/^\s+$/.test(tok)) {
                    return <React.Fragment key={`sp-${li}-${ti}`}>{tok}</React.Fragment>;
                  }
                  const chars = Array.from(tok);
                  return (
                    <span key={`w-${li}-${ti}`} className="inline-block whitespace-nowrap">
                      {chars.map((ch, ci) => {
                        const delay = Math.round(charCounter * stepMs);
                        charCounter += 1;
                        return (
                          <span
                            key={`c-${li}-${ti}-${ci}`}
                            className="editorial-char-drop"
                            style={{ animationDelay: `${delay}ms` }}
                          >
                            {ch}
                          </span>
                        );
                      })}
                    </span>
                  );
                })}
              </div>
            );
          })}
        </blockquote>

        {activePassage.translation && (
          <p
            style={{ animationDelay: `${Math.max(120, citeDelayMs - 80)}ms` }}
            className={`editorial-cite-fade mt-2 md:mt-2.5 text-[11.5px] md:text-[12.5px] leading-[1.55] tracking-[0.02em] ${secondaryInk} ${textShadowCls}`}
          >
            {activePassage.translation}
          </p>
        )}

        {/* Whisper citation + interactive hairline Roman numeral stanza switcher (I · II · III) */}
        <div
          style={{ animationDelay: `${citeDelayMs}ms` }}
          className={`editorial-cite-fade mt-2.5 md:mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] md:text-[11px] tracking-[0.14em] ${mutedInk} ${textShadowCls}`}
        >
          <span>— {activePassage.citation}</span>
          {passages.length > 1 && (
            <div
              className="pointer-events-auto inline-flex items-center gap-2.5 tabular-nums"
              role="group"
              aria-label="切换原文段落"
            >
              {passages.map((_, pi) => {
                const isActive = pi === activePassageIdx;
                return (
                  <button
                    key={pi}
                    type="button"
                    onClick={() => setManualPassageIdx(pi)}
                    aria-pressed={isActive}
                    aria-label={`第 ${pi + 1} 段原文`}
                    className={`cursor-pointer bg-transparent border-0 p-0 pb-[2px] text-[10px] tracking-[0.16em] transition-colors ${
                      isActive
                        ? `${primaryInk} border-b border-current font-semibold`
                        : `${mutedInk} opacity-60 hover:opacity-100`
                    }`}
                  >
                    {ROMAN_NUMERALS[pi] ?? pi + 1}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Bottom-left whisper-quiet footnote hint (zero pill box) */}
      {!hintDismissed && (
        <>
          <div
            aria-hidden="true"
            style={footnoteScrimStyle}
            className="hidden md:block pointer-events-none fixed bottom-0 left-0 w-[440px] h-[96px] z-10"
          />
          <div
            className={`hidden md:flex fixed bottom-5 left-8 z-20 items-center gap-3 text-[9.5px] font-medium tracking-[0.18em] uppercase tabular-nums ${
              isLight ? 'text-[#2D261F]' : 'text-[#E7E0D2]'
            } ${textShadowCls}`}
          >
            <span>SCROLL 登阶 · DRAG 环视 · CLICK 翻阅</span>
            <button
              type="button"
              onClick={() => setHintDismissed(true)}
              aria-label="隐藏操作提示"
              className="opacity-65 hover:opacity-100 transition-opacity cursor-pointer bg-transparent border-0 p-0 text-inherit"
            >
              <IconClose />
            </button>
          </div>
        </>
      )}

      {/* Non-blocking WebXR fallback notice when clicked outside headset/HTTPS */}
      {vrNotice && (
        <div
          role="status"
          data-testid="vr-notice-toast"
          className={`fixed bottom-12 md:bottom-8 left-1/2 -translate-x-1/2 z-40 px-4 py-2 text-[11px] tracking-[0.06em] whitespace-nowrap max-w-[calc(100vw-32px)] truncate ${
            isLight
              ? 'bg-[#F7F4EC]/[0.94] text-[#181512] border-l-2 border-[#991B1B]'
              : 'bg-[#0C0F14]/[0.92] text-[#F6F1E6] border-l-2 border-[#D6B97C]'
          } backdrop-blur-sm shadow-[0_6px_20px_rgba(0,0,0,0.18)]`}
        >
          {vrNotice}
        </div>
      )}

      {/* Minimal sharp-corner hovered-book catalogue tooltip */}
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
          className="pointer-events-none fixed z-30 bg-[#0C0F14]/[0.92] text-[#F6F1E6] backdrop-blur-sm px-3 py-2 border-l-[2px] border-[#D6B97C] tabular-nums max-w-[210px]"
        >
          <div className="text-[12px] font-semibold leading-tight truncate">
            《{hoveredBook.title}》
          </div>
          <div className="text-[10px] tracking-[0.06em] text-[#BEB6A6] mt-0.5 truncate">
            {hoveredBook.author}
          </div>
        </div>
      )}
    </>
  );
};
