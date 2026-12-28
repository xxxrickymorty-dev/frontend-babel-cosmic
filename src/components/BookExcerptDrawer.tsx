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

      {/* Slide-over drawer */}
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="book-excerpt-title"
        style={{ borderLeftColor: book.spineColor }}
        className={`relative z-10 w-full max-w-[420px] h-full bg-[#FAF9F5] text-[#18181B] border-l-[4px] shadow-[-12px_0_32px_rgba(15,23,42,0.18)] flex flex-col tabular-nums transition-transform duration-200 ease-out ${
          entered ? 'translate-x-0' : 'translate-x-8'
        }`}
      >
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex items-start justify-between gap-4 border-b border-[#18181B]/10 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-semibold text-[#52525B] mb-1.5">
              <span
                style={{ backgroundColor: book.spineColor, color: badgeInk }}
                className="inline-block px-2 py-0.5 rounded text-[10px] font-bold"
              >
                {floor.id}
              </span>
              <span className="truncate">{floor.title}</span>
              <span aria-hidden="true">·</span>
              <span className="shrink-0">{ART_STYLE_LABELS[floor.artStyle]}</span>
            </div>
            <h2
              id="book-excerpt-title"
              className="text-[22px] font-bold tracking-tight text-[#0F172A] leading-tight"
            >
              《{book.title}》
            </h2>
            <div className="text-[13px] font-medium text-[#475569] mt-1">
              {book.author}
            </div>
          </div>

          <button
            type="button"
            onClick={closeBook}
            aria-label="关闭"
            className="p-2 rounded-full text-[#475569] hover:text-[#0F172A] hover:bg-[#18181B]/[0.08] transition-colors cursor-pointer shrink-0"
          >
            <IconClose />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Metadata key-value chunk */}
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-[12px] bg-[#F1F0EA] rounded-xl p-4">
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                原名
              </dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A] line-clamp-2 break-words leading-snug" title={book.work}>
                {book.work}
              </dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                年代
              </dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">{book.era}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                地域
              </dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A]">{book.region}</dd>
            </div>
            <div>
              <dt className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                幕次
              </dt>
              <dd className="mt-0.5 font-semibold text-[#0F172A] truncate">
                {floor.actTitle}
              </dd>
            </div>
          </dl>

          {/* Excerpt blockquote */}
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] mb-2">
              典籍摘录
            </div>
            <blockquote
              style={{ borderLeftColor: book.spineColor }}
              className="pl-4 py-1 border-l-[3px] text-[15px] font-medium leading-[1.75] text-[#0F172A]"
            >
              “{book.excerpt}”
            </blockquote>
          </div>

          {/* Editorial note */}
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#64748B] mb-2">
              策展注记
            </div>
            <p className="text-[13.5px] leading-[1.7] text-[#475569]">{book.note}</p>
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-6 py-4 border-t border-[#18181B]/10 flex items-center gap-2.5 shrink-0 bg-[#F5F4F0]">
          <button
            type="button"
            onClick={() => {
              jumpToFloor(book.floorIndex);
              closeBook();
            }}
            className="flex-1 py-2.5 px-4 rounded-lg bg-[#0F172A] hover:bg-[#1E293B] text-white text-[13px] font-semibold transition-colors cursor-pointer"
          >
            前往 {floor.id} · {floor.title}
          </button>
          <button
            type="button"
            onClick={closeBook}
            className="py-2.5 px-4 rounded-lg bg-white text-[#475569] hover:text-[#0F172A] text-[13px] font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.08)] transition-colors cursor-pointer"
          >
            返回塔身
          </button>
        </div>
      </section>
    </div>
  );
};
