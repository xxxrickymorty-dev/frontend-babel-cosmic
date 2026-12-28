import { acoustics } from '../audio/acoustics';
import { BOOKS } from '../data/books';
import { useLibraryStore } from '../store/useLibraryStore';

export function BookDrawer() {
  const activeDrawerBookId = useLibraryStore((s) => s.activeDrawerBookId);
  const codexBooks = useLibraryStore((s) => s.codexBooks);
  const closeBookDrawer = useLibraryStore((s) => s.closeBookDrawer);
  const toggleBookCodex = useLibraryStore((s) => s.toggleBookCodex);
  const showToast = useLibraryStore((s) => s.showToast);

  const book = activeDrawerBookId
    ? BOOKS.find((b) => b.id === activeDrawerBookId) ?? null
    : null;

  const isCollected = book ? codexBooks.includes(book.id) : false;

  const copyString = (txt: string, msg: string) => {
    void navigator.clipboard?.writeText(txt).catch(() => {});
    acoustics.playSwitch(true);
    showToast(msg);
  };

  return (
    <aside
      aria-label={book ? `10秒前端字典：${book.term}` : '10秒前端字典'}
      aria-hidden={!book}
      className={`fixed top-24 right-4 md:right-48 z-30 w-[92vw] sm:w-96 bg-white border-t-[3px] border-zinc-900 rounded-lg shadow-[0_12px_28px_rgba(15,23,42,0.14),0_2px_6px_rgba(15,23,42,0.06)] transition-all duration-200 flex flex-col max-h-[calc(100vh-8rem)] overflow-hidden tabular-nums ${
        book
          ? 'translate-x-0 opacity-100 pointer-events-auto'
          : 'translate-x-[130%] opacity-0 pointer-events-none'
      }`}
    >
      {book && (
        <>
          <div className="px-4 py-3 bg-[#F5F4F0] border-b border-zinc-200 flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded bg-zinc-900 text-white">
                  {book.floor} · {book.index}
                </span>
                <span className="font-mono text-[10px] text-zinc-500">
                  10秒前端字典
                </span>
              </div>
              <h3 id="book-drawer-title" className="text-sm font-bold text-zinc-900 mt-1 truncate">
                {book.term}
              </h3>
            </div>
            <button
              type="button"
              onClick={closeBookDrawer}
              aria-label="关闭字典抽屉"
              className="font-mono text-xs px-2 py-1 rounded border border-zinc-300 bg-white hover:bg-zinc-900 hover:text-white text-zinc-700 cursor-pointer shrink-0"
            >
              ×
            </button>
          </div>

          <div className="p-4 overflow-y-auto custom-scroll space-y-3.5 text-xs">
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="font-mono text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                  01 原语 / TOKEN
                </span>
                <button
                  type="button"
                  onClick={() =>
                    copyString(book.primitive, `已复制 ${book.term} 原语`)
                  }
                  className="font-mono text-[10px] text-zinc-700 hover:text-zinc-900 underline cursor-pointer"
                >
                  复制原语
                </button>
              </div>
              <pre className="font-mono text-[11px] bg-[#18181B] text-zinc-100 p-2.5 rounded overflow-x-auto leading-relaxed whitespace-pre-wrap break-words">
                {book.primitive}
              </pre>
            </div>

            <div className="p-3 rounded bg-[#FEF2F2]">
              <div className="font-mono text-[10px] font-bold text-[#991B1B] uppercase tracking-wider">
                02 反模式 (AVOID)
              </div>
              <p className="text-[#991B1B] leading-relaxed mt-1">
                {book.antiPattern}
              </p>
            </div>

            <div className="p-3 rounded bg-[#F0FDF4]">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-[#166534] uppercase tracking-wider">
                  03 给 AI 的精准指令 (PROMPT)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    copyString(
                      book.promptDirective,
                      `已复制 ${book.term} Prompt 指令`
                    )
                  }
                  className="font-mono text-[10px] text-[#166534] underline cursor-pointer"
                >
                  复制指令
                </button>
              </div>
              <p className="text-[#166534] leading-relaxed mt-1">
                {book.promptDirective}
              </p>
            </div>

            <div className="pt-2 border-t border-zinc-200 flex items-center justify-between gap-2">
              <span className="font-mono text-[10px] text-zinc-500 truncate">
                {book.bookSource}
              </span>
              <button
                type="button"
                onClick={() => toggleBookCodex(book.id)}
                className="text-[11px] font-medium px-2.5 py-1 rounded bg-zinc-900 text-white hover:bg-zinc-800 cursor-pointer shrink-0"
              >
                {isCollected ? '已收录至法典 ✓' : '收录至 10F 法典'}
              </button>
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
