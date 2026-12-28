import { useEffect, useMemo, useRef, useState } from 'react';
import { AUDITORIUMS } from '../data/auditoriums';
import { BAYS } from '../data/bays';
import { BOOKS } from '../data/books';
import type { ContentFloorId } from '../data/types';
import { useLibraryStore } from '../store/useLibraryStore';

interface SearchEntry {
  key: string;
  type: 'bay' | 'book' | 'aud' | 'codex';
  floorLabel: string;
  title: string;
  subtitle: string;
  searchText: string;
  bayId?: string;
  bookId?: string;
  audFloor?: ContentFloorId;
}

export function SpotlightSearch() {
  const activeModal = useLibraryStore((s) => s.activeModal);
  const closeAllModals = useLibraryStore((s) => s.closeAllModals);
  const flyToBay = useLibraryStore((s) => s.flyToBay);
  const flyToBook = useLibraryStore((s) => s.flyToBook);
  const flyToAud = useLibraryStore((s) => s.flyToAud);
  const flyToSanctuary = useLibraryStore((s) => s.flyToSanctuary);
  const openBayModal = useLibraryStore((s) => s.openBayModal);
  const openBookDrawer = useLibraryStore((s) => s.openBookDrawer);
  const openAudModal = useLibraryStore((s) => s.openAudModal);
  const openCodexModal = useLibraryStore((s) => s.openCodexModal);

  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const allEntries = useMemo<SearchEntry[]>(() => {
    const entries: SearchEntry[] = [];

    for (const bay of BAYS) {
      const switchWords = bay.switches
        .map((s) => `${s.label} ${s.tailwindPrimitives.join(' ')}`)
        .join(' ');
      entries.push({
        key: `bay-${bay.id}`,
        type: 'bay',
        floorLabel: `${bay.floor} 标本`,
        title: `${bay.codeIndex} · ${bay.id} ${bay.title}`,
        subtitle: bay.smellTarget,
        searchText: `${bay.id} ${bay.codeIndex} ${bay.title} ${bay.orbitTitle} ${bay.smellTarget} ${switchWords} 标本`.toLowerCase(),
        bayId: bay.id,
      });
    }

    for (const bk of BOOKS) {
      entries.push({
        key: `book-${bk.id}`,
        type: 'book',
        floorLabel: `${bk.floor} 字典`,
        title: `${bk.index} · ${bk.term}`,
        subtitle: `${bk.primitive} · ${bk.bookSource}`,
        searchText: `${bk.index} ${bk.term} ${bk.primitive} ${bk.promptDirective} ${bk.antiPattern} ${bk.bookSource} 字典 抽书`.toLowerCase(),
        bookId: bk.id,
      });
    }

    for (const aud of AUDITORIUMS) {
      entries.push({
        key: `aud-${aud.id}`,
        type: 'aud',
        floorLabel: `${aud.floor} 观象台`,
        title: `${aud.id} · ${aud.title}`,
        subtitle: aud.coreThesis.slice(0, 68) + '...',
        searchText: `${aud.id} ${aud.title} ${aud.coreThesis} 观象台 星轨观象台 讲堂`.toLowerCase(),
        audFloor: aud.floor,
      });
    }

    entries.push({
      key: 'codex-10F',
      type: 'codex',
      floorLabel: '10F 圣殿',
      title: '我的个人前端设计法典 · 27 卷飞升圣殿',
      subtitle: '导出 .cursorrules / CLAUDE.md 工程规范',
      searchText: '10f 天堂 圣殿 法典 cursorrules claude export 导出'.toLowerCase(),
    });

    return entries;
  }, []);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allEntries.slice(0, 28);
    return allEntries.filter((e) => e.searchText.includes(q));
  }, [allEntries, query]);

  useEffect(() => {
    if (activeModal !== 'dict') return;
    const prevFocused = document.activeElement as HTMLElement | null;
    setQuery('');
    setCursor(0);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);

    const handleTab = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null);
      if (focusables.length === 0) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey) {
        if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          last.focus();
        }
      } else if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleTab);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', handleTab);
      if (prevFocused && prevFocused.isConnected) {
        prevFocused.focus();
      }
    };
  }, [activeModal]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  if (activeModal !== 'dict') return null;

  const selectEntry = (entry: SearchEntry) => {
    closeAllModals();
    if (entry.type === 'bay' && entry.bayId) {
      const id = entry.bayId;
      flyToBay(id, () => openBayModal(id));
    } else if (entry.type === 'book' && entry.bookId) {
      const id = entry.bookId;
      flyToBook(id, () => openBookDrawer(id));
    } else if (entry.type === 'aud' && entry.audFloor) {
      const fl = entry.audFloor;
      flyToAud(fl, () => openAudModal(fl));
    } else if (entry.type === 'codex') {
      flyToSanctuary(() => openCodexModal());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setCursor((c) => Math.min(results.length - 1, c + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
    } else if (e.key === 'Enter' && results[cursor]) {
      e.preventDefault();
      selectEntry(results[cursor]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeAllModals();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/45 backdrop-blur-[2px] flex items-start justify-center pt-[9vh] p-3"
      onClick={closeAllModals}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="spotlight-search-title"
        className="bg-white border-t-[3px] border-zinc-900 rounded-lg shadow-[0_20px_40px_rgba(15,23,42,0.2)] w-full max-w-2xl max-h-[78vh] flex flex-col overflow-hidden tabular-nums"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="spotlight-search-title" className="sr-only">
          全局检索
        </h2>
        <div className="px-4 py-3 border-b border-zinc-200 flex items-center gap-2.5 bg-[#F5F4F0]">
          <svg
            className="w-4 h-4 text-zinc-500 shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            autoComplete="off"
            placeholder="搜索 27 座悬浮标本、72 本抽书字典、9 座星轨观象台或 Tailwind Token..."
            className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={closeAllModals}
            className="font-mono text-[11px] px-2 py-0.5 rounded border border-zinc-300 bg-white text-zinc-600 cursor-pointer shrink-0"
          >
            Esc
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll divide-y divide-zinc-200">
          {results.length === 0 ? (
            <div className="p-8 text-center text-xs text-zinc-500">
              未找到匹配词条，可尝试搜索 `tabular-nums`、`Fake Telemetry`、`Tesler`、`GLSL`、`8F`
            </div>
          ) : (
            results.map((item, idx) => (
              <button
                key={item.key}
                type="button"
                onClick={() => selectEntry(item)}
                className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                  idx === cursor ? 'bg-[#F5F4F0]' : 'bg-white hover:bg-zinc-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-700 shrink-0">
                      {item.floorLabel}
                    </span>
                    <span className="text-xs font-semibold text-zinc-900 truncate">
                      {item.title}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500 truncate mt-0.5">
                    {item.subtitle}
                  </div>
                </div>
                <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                  飞抵 ↵
                </span>
              </button>
            ))
          )}
        </div>

        <div className="px-4 py-2 bg-[#F5F4F0] border-t border-zinc-200 flex items-center justify-between text-[11px] text-zinc-500">
          <span>点击或按 Enter 沿螺旋星轨平滑飞抵该标本或书脊</span>
          <span className="font-mono">{results.length} / {allEntries.length} 条索引</span>
        </div>
      </div>
    </div>
  );
}
