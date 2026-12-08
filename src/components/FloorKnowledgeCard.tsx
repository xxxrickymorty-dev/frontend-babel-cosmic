import { useState } from 'react';
import { AUDITORIUM_BY_FLOOR } from '../data/auditoriums';
import { BAYS, BAYS_BY_FLOOR } from '../data/bays';
import { BOOKS_BY_FLOOR } from '../data/books';
import { FLOOR_BY_INDEX, FLOORS, floorIndexToContentId } from '../data/floors';
import { useLibraryStore } from '../store/useLibraryStore';

export function FloorKnowledgeCard() {
  const [collapsed, setCollapsed] = useState(false);

  const activeModal = useLibraryStore((s) => s.activeModal);
  const currentFloorIndex = useLibraryStore((s) => s.currentFloorIndex);
  const calibrated = useLibraryStore((s) => s.calibrated);
  const audPassed = useLibraryStore((s) => s.audPassed);

  const flyToBay = useLibraryStore((s) => s.flyToBay);
  const flyToAud = useLibraryStore((s) => s.flyToAud);
  const flyToBook = useLibraryStore((s) => s.flyToBook);
  const openBayModal = useLibraryStore((s) => s.openBayModal);
  const openAudModal = useLibraryStore((s) => s.openAudModal);
  const openBookDrawer = useLibraryStore((s) => s.openBookDrawer);
  const openCodexModal = useLibraryStore((s) => s.openCodexModal);

  if (activeModal !== null) return null;

  const floorMeta = FLOOR_BY_INDEX[currentFloorIndex] ?? FLOORS[0];
  const contentFloorId = floorIndexToContentId(currentFloorIndex);
  const audMeta = contentFloorId ? AUDITORIUM_BY_FLOOR[contentFloorId] : null;
  const floorBays = contentFloorId ? BAYS_BY_FLOOR[contentFloorId] : [];
  const floorBooks = contentFloorId ? BOOKS_BY_FLOOR[contentFloorId] : [];
  const ascCount = BAYS.filter((b) => Boolean(calibrated[b.id])).length;

  if (collapsed) {
    return (
      <div className="fixed bottom-14 left-4 z-20 tabular-nums">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="bg-[#FAF9F5]/95 backdrop-blur border-l-[3px] border-zinc-900 ring-1 ring-zinc-900/10 shadow-[0_6px_16px_rgba(15,23,42,0.12),0_1px_3px_rgba(15,23,42,0.06)] rounded-md px-3 py-2 text-xs font-medium text-zinc-900 hover:bg-white transition-colors cursor-pointer flex items-center gap-2"
        >
          <span className="font-mono font-bold text-zinc-900">{floorMeta.id}</span>
          <span>本层知识点 · 展开</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="当前楼层前端知识点导览"
      className="fixed bottom-14 left-4 z-20 w-[332px] max-w-[calc(100vw-2rem)] bg-[#FAF9F5]/95 backdrop-blur border-l-[3px] border-zinc-900 ring-1 ring-zinc-900/10 shadow-[0_6px_16px_rgba(15,23,42,0.12),0_1px_3px_rgba(15,23,42,0.06)] rounded-md overflow-hidden tabular-nums"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-[#F5F4F0] border-b border-zinc-200/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-bold text-zinc-900 truncate">
            {floorMeta.id} · {floorMeta.orbitTitle}
          </span>
          <span className="font-mono text-[10px] text-zinc-500 bg-white px-1.5 py-0.5 rounded shrink-0">
            {floorMeta.biomeTitle}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="text-[11px] font-medium text-zinc-500 hover:text-zinc-900 cursor-pointer px-1.5 py-0.5 rounded hover:bg-zinc-200/60 transition-colors shrink-0"
        >
          收起
        </button>
      </div>

      {/* Thesis */}
      <div className="px-3.5 py-2.5 bg-white border-b border-zinc-200/80">
        {contentFloorId && audMeta ? (
          <>
            <h2 className="text-[12px] font-semibold text-zinc-900 leading-snug">
              {audMeta.title}
            </h2>
            <p className="mt-1 text-[11px] text-zinc-600 leading-relaxed line-clamp-3">
              {audMeta.coreThesis}
            </p>
          </>
        ) : (
          <>
            <h2 className="text-[12px] font-semibold text-zinc-900 leading-snug">
              27 卷前端设计法典总成
            </h2>
            <p className="mt-1 text-[11px] text-zinc-600 leading-relaxed line-clamp-3">
              汇聚 1F–9F 已校准的结构骨架、视觉秩序、认知减负、数据诚实度与光影精度条款，可一键装配并导出为 .cursorrules 与 CLAUDE.md。
            </p>
          </>
        )}
      </div>

      {/* Scannable Specimen Knowledge Rows */}
      <div className="bg-white divide-y divide-zinc-200/70">
        {contentFloorId ? (
          floorBays.map((bay) => {
            const isCal = Boolean(calibrated[bay.id]);
            return (
              <button
                key={bay.id}
                type="button"
                onClick={() => flyToBay(bay.id, () => openBayModal(bay.id))}
                className="w-full text-left px-3.5 py-2 hover:bg-[#F5F4F0] transition-colors cursor-pointer flex items-start gap-2"
              >
                <span
                  className={`mt-1.5 w-1.5 h-1.5 rounded-full shrink-0 ${
                    isCal ? 'bg-[#15803D]' : 'bg-[#DC2626]'
                  }`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold text-zinc-500 shrink-0">
                      {bay.codeIndex}
                    </span>
                    <span className="text-[11px] font-semibold text-zinc-900 truncate">
                      {bay.title}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-500 truncate mt-0.5">
                    {bay.smellTarget}
                  </div>
                </div>
              </button>
            );
          })
        ) : (
          <>
            <div className="px-3.5 py-2 flex items-center justify-between text-[11px]">
              <span className="text-zinc-600">全塔校准飞升进度</span>
              <span
                className={`font-mono font-bold ${
                  ascCount === 27 ? 'text-[#15803D]' : 'text-zinc-900'
                }`}
              >
                {ascCount}/27 已校准飞升
              </span>
            </div>
            <div className="px-3.5 py-2 text-[11px] flex items-center justify-between">
              <span className="font-medium text-zinc-900">01–09 工程规范分组</span>
              <span className="text-zinc-500 text-[10px]">按建筑层级自动编排</span>
            </div>
            <div className="px-3.5 py-2 text-[11px] flex items-center justify-between">
              <span className="font-medium text-zinc-900">.cursorrules &amp; CLAUDE.md</span>
              <span className="text-zinc-500 text-[10px]">双格式工程法典导出</span>
            </div>
            <div className="px-3.5 py-2 text-[11px] flex items-center justify-between">
              <span className="font-medium text-zinc-900">72 本前端词条字典</span>
              <span className="text-zinc-500 text-[10px]">全塔书带词条按需收录</span>
            </div>
          </>
        )}
      </div>

      {/* Footer Actions */}
      <div className="px-3.5 py-2 bg-[#F5F4F0] border-t border-zinc-200/80 flex items-center gap-2">
        {contentFloorId ? (
          <>
            <button
              type="button"
              onClick={() =>
                flyToAud(contentFloorId, () => openAudModal(contentFloorId))
              }
              className="flex-1 text-[11px] font-medium px-2.5 py-1.5 rounded bg-white hover:bg-zinc-900 hover:text-white text-zinc-900 shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-colors cursor-pointer flex items-center justify-center gap-1.5"
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  audPassed[contentFloorId] ? 'bg-[#15803D]' : 'bg-zinc-400'
                }`}
              />
              <span>本层观象台 (3分钟导览)</span>
            </button>
            {floorBooks.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  flyToBook(floorBooks[0].id, () =>
                    openBookDrawer(floorBooks[0].id)
                  )
                }
                className="text-[11px] font-medium px-2.5 py-1.5 rounded bg-white hover:bg-zinc-200/70 text-zinc-700 shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition-colors cursor-pointer shrink-0"
              >
                本层 {floorBooks.length} 本字典
              </button>
            )}
          </>
        ) : (
          <button
            type="button"
            onClick={openCodexModal}
            className="w-full text-[11px] font-medium px-3 py-1.5 rounded bg-zinc-900 hover:bg-zinc-800 text-white transition-colors cursor-pointer text-center"
          >
            打开《27 卷天堂设计法典》
          </button>
        )}
      </div>
    </aside>
  );
}
