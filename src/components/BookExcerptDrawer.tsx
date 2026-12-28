import React, { useEffect, useState } from 'react';
import { ART_STYLE_LABELS } from '../world/contracts';
import { findBookById } from '../world/literature20f';
import { useWorldStore } from '../store/useWorldStore';

/** Picks high-contrast ink (#0F172A or #FFFFFF) for any book spine badge color. */
function getBadgeInkColor(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#FFFFFF';
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return lum > 0.56 ? '#0F172A' : '#FFFFFF';
}

const IconClose: React.FC = () => (
  <svg
    width="16"
    height="16"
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

export const BookExcerptDrawer: React.FC = () => {
  const activeBookId = useWorldStore((s) => s.activeBookId);
  const worldPack = useWorldStore((s) => s.worldPack);
  const closeBook = useWorldStore((s) => s.closeBook);
  const jumpToFloor = useWorldStore((s) => s.jumpToFloor);

  const book = findBookById(activeBookId);
  const floor = book ? worldPack.floors[book.floorIndex] : undefined;
  const [entered, setEntered] = useState(false);

  useEffect(() => {
    if (!activeBookId) {
      setEntered(false);
      return;
    }
    const rafId = window.requestAnimationFrame(() => setEntered(true));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeBook();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [activeBookId, closeBook]);

  if (!book || !floor) return null;

  const badgeInk = getBadgeInkColor(book.spineColor);

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <button
        type="button"
        aria-label="关闭典籍抽屉"
        onClick={closeBook}
        className={`absolute inset-0 bg-[#0F141D]/[0.42] backdrop-blur-[2px] cursor-pointer transition-opacity duration-200 ${
          entered ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Slide-over archival museum-catalogue drawer */}
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-excerpt-title"
        style={{ borderLeftColor: book.spineColor }}
        className={`relative z-10 w-full max-w-[420px] h-full bg-[#F6F2E9] text-[#181512] border-l-[3px] shadow-[-16px_0_40px_rgba(15,23,42,0.16)] flex flex-col tabular-nums transition-transform duration-200 ease-out ${
          entered ? 'translate-x-0' : 'translate-x-8'
        }`}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-5 flex items-start justify-between gap-4 border-b border-[#181512]/12 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[10px] font-medium tracking-[0.14em] uppercase text-[#575046] mb-2">
              <span
                style={{ backgroundColor: book.spineColor, color: badgeInk }}
                className="inline-block px-1.5 py-0.5 text-[9.5px] font-bold"
              >
                {floor.id}
              </span>
              <span className="truncate">{floor.title}</span>
              <span aria-hidden="true">/</span>
              <span className="shrink-0">{ART_STYLE_LABELS[floor.artStyle]}</span>
            </div>
            <h2
              id="book-excerpt-title"
              className="editorial-title-display text-[22px] font-semibold text-[#181512] leading-tight"
            >
              《{book.title}》
            </h2>
            <div className="text-[12.5px] tracking-[0.04em] text-[#575046] mt-1">
              {book.author}
            </div>
          </div>

          <button
            type="button"
            onClick={closeBook}
            aria-label="关闭"
            className="p-1.5 text-[#575046] hover:text-[#181512] transition-colors cursor-pointer shrink-0 bg-transparent border-0"
          >
            <IconClose />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6 custom-scroll">
          {/* Ruled archival metadata key-value grid */}
          <dl className="grid grid-cols-2 gap-x-5 gap-y-4 text-[12px] pb-5 border-b border-[#181512]/12">
            <div>
              <dt className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#6B6257]">
                原名
              </dt>
              <dd className="mt-1 font-medium text-[#181512] line-clamp-2 break-words leading-snug" title={book.work}>
                {book.work}
              </dd>
            </div>
            <div>
              <dt className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#6B6257]">
                年代
              </dt>
              <dd className="mt-1 font-medium text-[#181512]">{book.era}</dd>
            </div>
            <div>
              <dt className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#6B6257]">
                地域
              </dt>
              <dd className="mt-1 font-medium text-[#181512]">{book.region}</dd>
            </div>
            <div>
              <dt className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-[#6B6257]">
                幕次
              </dt>
              <dd className="mt-1 font-medium text-[#181512] truncate">
                {floor.actTitle}
              </dd>
            </div>
          </dl>

          {/* Editorial serif excerpt blockquote */}
          <div>
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#6B6257] mb-2.5">
              典籍摘录
            </div>
            <blockquote
              style={{ borderLeftColor: book.spineColor }}
              className="m-0 pl-4 py-1 border-l-[2px] editorial-quote-cjk text-[16px] leading-[1.78] text-[#181512]"
            >
              “{book.excerpt}”
            </blockquote>
          </div>

          {/* Editorial note */}
          <div>
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.18em] text-[#6B6257] mb-2">
              策展注记
            </div>
            <p className="text-[13px] leading-[1.75] text-[#3D3730]">{book.note}</p>
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-6 py-4 border-t border-[#181512]/12 flex items-center gap-3 shrink-0 bg-[#EFEAE0]">
          <button
            type="button"
            onClick={() => {
              jumpToFloor(book.floorIndex);
              closeBook();
            }}
            className="flex-1 py-2.5 px-4 bg-[#181512] hover:bg-[#2E2924] text-[#F6F2E9] text-[12px] tracking-[0.08em] font-medium transition-colors cursor-pointer border-0"
          >
            前往 {floor.id} · {floor.title}
          </button>
          <button
            type="button"
            onClick={closeBook}
            className="py-2.5 px-4 bg-transparent border border-[#181512]/25 text-[#3D3730] hover:text-[#181512] hover:border-[#181512]/60 text-[12px] tracking-[0.08em] font-medium transition-colors cursor-pointer"
          >
            返回
          </button>
        </div>
      </section>
    </div>
  );
};
