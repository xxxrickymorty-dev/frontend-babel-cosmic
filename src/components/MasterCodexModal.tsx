import { useMemo } from 'react';
import { acoustics } from '../audio/acoustics';
import { BAYS } from '../data/bays';
import { BOOKS } from '../data/books';
import { useLibraryStore } from '../store/useLibraryStore';

export function MasterCodexModal() {
  const activeModal = useLibraryStore((s) => s.activeModal);
  const calibrated = useLibraryStore((s) => s.calibrated);
  const codexBays = useLibraryStore((s) => s.codexBays);
  const codexBooks = useLibraryStore((s) => s.codexBooks);
  const codexFmt = useLibraryStore((s) => s.codexFmt);

  const setCodexFmt = useLibraryStore((s) => s.setCodexFmt);
  const collectAllCodex = useLibraryStore((s) => s.collectAllCodex);
  const toggleBayCodex = useLibraryStore((s) => s.toggleBayCodex);
  const closeAllModals = useLibraryStore((s) => s.closeAllModals);
  const showToast = useLibraryStore((s) => s.showToast);

  const ascCount = BAYS.filter((b) => Boolean(calibrated[b.id])).length;

  const compiledText = useMemo(() => {
    const isCursor = codexFmt === 'cursor';
    const header = isCursor
      ? [
          '# .cursorrules — Compiled from Frontend Babel (10-Tier Cosmic 27-Volume Codex)',
          '# Aesthetic Constitution: Soft-Matte Gallery (#F5F4F0 / #FFFFFF) · 1px Hairlines · Zero Card-in-Card · No Emojis',
          '',
        ]
      : [
          '# CLAUDE.md — Frontend Architecture & Design Directive',
          '',
          '> Compiled from **Frontend Babel · 10F Heaven Sanctuary**. Enforce P0 → P1 → P2 order on every UI implementation.',
          '',
        ];

    const selectedBays = BAYS.filter((b) => codexBays.includes(b.id));
    const groups = Array.from(new Set(selectedBays.map((b) => b.exportGroup)));

    const sections: string[] = [...header];

    if (selectedBays.length === 0 && codexBooks.length === 0) {
      sections.push(
        '## Status: Pending Calibration',
        '- Complete floating specimens (1F–9F) or click "一键收录全部 27 卷典籍" to compile engineering directives.'
      );
      return sections.join('\n');
    }

    for (const grp of groups) {
      sections.push(grp);
      const grpBays = selectedBays.filter((b) => b.exportGroup === grp);
      for (const bay of grpBays) {
        sections.push(`### [${bay.codeIndex}] ${bay.id} · ${bay.title}`);
        for (const sw of bay.switches) {
          sections.push(`- **${sw.tier} (${sw.label})**: ${sw.ruleSnippet}`);
        }
        sections.push(`- *Boundary*: ${bay.principles['03_boundary']}`);
        sections.push('');
      }
    }

    const selectedBooks = BOOKS.filter((bk) => codexBooks.includes(bk.id));
    if (selectedBooks.length > 0) {
      sections.push('## Collected Dictionary Directives');
      for (const bk of selectedBooks) {
        sections.push(
          `- **${bk.index} ${bk.term}** (\`${bk.primitive}\`): ${bk.promptDirective}`
        );
      }
      sections.push('');
    }

    return sections.join('\n');
  }, [codexFmt, codexBays, codexBooks]);

  if (activeModal !== 'codex') return null;

  const handleCopy = () => {
    void navigator.clipboard?.writeText(compiledText).catch(() => {});
    acoustics.playSwitch(true);
    showToast('已复制 27 卷法典全文');
  };

  const handleDownload = () => {
    acoustics.playSwitch(true);
    const blob = new Blob([compiledText], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = codexFmt === 'cursor' ? '.cursorrules' : 'CLAUDE.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(
      `已下载 ${codexFmt === 'cursor' ? '.cursorrules' : 'CLAUDE.md'}`
    );
  };

  return (
    <div className="fixed inset-0 z-40 bg-zinc-950/45 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-5">
      <div className="bg-white border-t-[3px] border-zinc-900 rounded-lg shadow-[0_20px_40px_rgba(15,23,42,0.2)] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden tabular-nums">
        <div className="px-5 py-3.5 bg-[#F5F4F0] border-b border-zinc-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-zinc-900 text-white shrink-0">
              10F 天堂圣殿
            </span>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-zinc-900 truncate">
                我的个人前端设计法典 · 27 卷飞升圣殿
              </h2>
              <p className="text-[11px] text-zinc-500 truncate">
                每校准 1 座标本，对应实体典籍即飞升入驻 10F 圣殿并编译进 9 大工程规则分组
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAllModals}
            className="text-xs font-mono px-2.5 py-1.5 rounded border border-zinc-300 bg-white hover:bg-zinc-900 hover:text-white text-zinc-700 cursor-pointer shrink-0"
          >
            Esc ×
          </button>
        </div>

        {/* 27-Volume Ascension Status Grid */}
        <div className="px-5 py-3 bg-white border-b border-zinc-200 shrink-0 max-h-[34vh] overflow-y-auto custom-scroll">
          <div className="flex items-center justify-between mb-2">
            <span className="font-mono text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
              27 卷典籍飞升状态（点击可切换是否编译导出）
            </span>
            <span className="font-mono text-[11px] text-zinc-600">
              {ascCount} / 27 已校准 · {codexBays.length} 卷已收录 ·{' '}
              {codexBooks.length} 本字典收录
            </span>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-9 gap-1.5">
            {BAYS.map((bay) => {
              const isCal = Boolean(calibrated[bay.id]);
              const isIncluded = codexBays.includes(bay.id);
              return (
                <button
                  key={bay.id}
                  type="button"
                  onClick={() => toggleBayCodex(bay.id)}
                  className={`text-left px-2 py-1.5 rounded border text-[11px] transition-colors cursor-pointer ${
                    isIncluded
                      ? isCal
                        ? 'bg-[#F0FDF4] border-green-300 text-[#166534]'
                        : 'bg-[#F5F4F0] border-zinc-400 text-zinc-900'
                      : 'bg-white border-dashed border-zinc-300 text-zinc-500 hover:border-zinc-400'
                  }`}
                >
                  <div className="flex items-center justify-between font-mono text-[10px] font-bold">
                    <span>
                      {bay.codeIndex} {bay.id}
                    </span>
                    <span>{isCal ? '✓' : isIncluded ? '•' : '○'}</span>
                  </div>
                  <div className="truncate mt-0.5 font-medium">{bay.title}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="px-5 py-2.5 border-b border-zinc-200 flex flex-wrap items-center justify-between gap-2 bg-[#F5F4F0] shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCodexFmt('cursor')}
              className={`font-mono text-xs px-3 py-1 rounded border cursor-pointer ${
                codexFmt === 'cursor'
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-white text-zinc-700 border-zinc-300'
              }`}
            >
              .cursorrules
            </button>
            <button
              type="button"
              onClick={() => setCodexFmt('claude')}
              className={`font-mono text-xs px-3 py-1 rounded border cursor-pointer ${
                codexFmt === 'claude'
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-white text-zinc-700 border-zinc-300'
              }`}
            >
              CLAUDE.md
            </button>
          </div>
          <button
            type="button"
            onClick={collectAllCodex}
            className="text-xs font-medium px-3 py-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-800 cursor-pointer"
          >
            一键收录全部 27 卷典籍
          </button>
        </div>

        <div className="p-4 flex-1 min-h-[200px] overflow-hidden flex flex-col bg-[#F5F4F0]">
          <textarea
            readOnly
            value={compiledText}
            className="w-full flex-1 min-h-[200px] font-mono text-xs leading-relaxed p-4 bg-white border border-zinc-200 rounded text-zinc-800 resize-none focus:outline-none custom-scroll"
          />
        </div>

        <div className="px-5 py-3 bg-white border-t border-zinc-200 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="text-xs font-medium px-4 py-2 rounded border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-800 cursor-pointer"
          >
            复制法典全文
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="text-xs font-medium px-4 py-2 rounded border border-zinc-900 bg-zinc-900 hover:bg-zinc-800 text-white cursor-pointer"
          >
            下载 {codexFmt === 'cursor' ? '.cursorrules' : 'CLAUDE.md'}
          </button>
        </div>
      </div>
    </div>
  );
}
