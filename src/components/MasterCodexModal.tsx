import { type ChangeEvent, useEffect, useMemo, useRef } from 'react';
import { acoustics } from '../audio/acoustics';
import { BAYS } from '../data/bays';
import { BOOKS } from '../data/books';
import { type CodexFormat, useLibraryStore } from '../store/useLibraryStore';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

const CODEX_FILENAME: Record<CodexFormat, string> = {
  cursor: '.cursorrules',
  claude: 'CLAUDE.md',
  agents: 'AGENTS.md',
};

const CODEX_FORMATS: readonly CodexFormat[] = ['cursor', 'claude', 'agents'];

export function MasterCodexModal() {
  const activeModal = useLibraryStore((s) => s.activeModal);
  const switches = useLibraryStore((s) => s.switches);
  const calibrated = useLibraryStore((s) => s.calibrated);
  const codexBays = useLibraryStore((s) => s.codexBays);
  const codexBooks = useLibraryStore((s) => s.codexBooks);
  const audPassed = useLibraryStore((s) => s.audPassed);
  const strictClimb = useLibraryStore((s) => s.strictClimb);
  const soundEnabled = useLibraryStore((s) => s.soundEnabled);
  const codexFmt = useLibraryStore((s) => s.codexFmt);

  const setCodexFmt = useLibraryStore((s) => s.setCodexFmt);
  const collectAllCodex = useLibraryStore((s) => s.collectAllCodex);
  const toggleBayCodex = useLibraryStore((s) => s.toggleBayCodex);
  const importProgress = useLibraryStore((s) => s.importProgress);
  const closeAllModals = useLibraryStore((s) => s.closeAllModals);
  const showToast = useLibraryStore((s) => s.showToast);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isOpen = activeModal === 'codex';

  useEffect(() => {
    if (!isOpen) return;
    const prevFocused = document.activeElement as HTMLElement | null;
    closeBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || !dialogRef.current) return;
      const focusables = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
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

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (prevFocused && prevFocused.isConnected) {
        prevFocused.focus();
      }
    };
  }, [isOpen]);

  const ascCount = BAYS.filter((b) => Boolean(calibrated[b.id])).length;
  const targetFilename = CODEX_FILENAME[codexFmt];

  const compiledText = useMemo(() => {
    const header =
      codexFmt === 'cursor'
        ? [
            '# .cursorrules — Compiled from Frontend Babel (10-Tier Cosmic 27-Volume Codex)',
            '# Aesthetic Constitution: Soft-Matte Gallery (#F5F4F0 / #FFFFFF) · Hairline Dividers · Zero Card-in-Card · No Emojis',
            '',
          ]
        : codexFmt === 'claude'
        ? [
            '# CLAUDE.md — Frontend Architecture & Design Directive',
            '',
            '> Compiled from **Frontend Babel · 10F Heaven Sanctuary**. Enforce P0 → P1 → P2 order on every UI implementation.',
            '',
          ]
        : [
            '# AGENTS.md — Repository Frontend Design & Engineering Rules',
            '',
            '> Compiled from **Frontend Babel · 10F Heaven Sanctuary**. Apply these P0 → P1 → P2 constraints across all agent edits and UI reviews.',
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

  if (!isOpen) return null;

  const handleCopy = () => {
    void navigator.clipboard?.writeText(compiledText).catch(() => {});
    acoustics.playSwitch(true);
    showToast(`已复制 ${targetFilename} 法典全文`);
  };

  const handleDownload = () => {
    acoustics.playSwitch(true);
    const blob = new Blob([compiledText], {
      type: 'text/markdown;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = targetFilename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`已下载 ${targetFilename}`);
  };

  const handleExportProgress = () => {
    acoustics.playSwitch(true);
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      switches,
      calibrated,
      codexBays,
      codexBooks,
      audPassed,
      strictClimb,
      soundEnabled,
      codexFmt,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'frontend-babel-progress.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('已导出进度备份 frontend-babel-progress.json');
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 1024 * 1024) {
      acoustics.playSwitch(false);
      showToast('导入失败：JSON 文件超过 1 MB 上限');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed: unknown = JSON.parse(String(reader.result ?? ''));
        const res = importProgress(parsed);
        if (!res.ok) {
          acoustics.playSwitch(false);
          showToast(`导入失败：${res.error ?? '格式无效'}`);
          return;
        }
        showToast(
          `已恢复进度：${res.calibratedCount ?? 0}/27 已校准 · ${res.codexCount ?? 0} 卷收录`
        );
      } catch {
        acoustics.playSwitch(false);
        showToast('导入失败：无法解析 JSON 文件');
      }
    };
    reader.onerror = () => {
      acoustics.playSwitch(false);
      showToast('导入失败：文件读取错误');
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-zinc-950/45 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-5"
      onClick={closeAllModals}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="master-codex-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white border-t-[3px] border-zinc-900 rounded-lg shadow-[0_20px_40px_rgba(15,23,42,0.2)] w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden tabular-nums"
      >
        <div className="px-5 py-3.5 bg-[#F5F4F0] border-b border-zinc-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-zinc-900 text-white shrink-0">
              10F 天堂圣殿
            </span>
            <div className="min-w-0">
              <h2
                id="master-codex-modal-title"
                className="text-base font-bold text-zinc-900 truncate"
              >
                我的个人前端设计法典 · 27 卷飞升圣殿
              </h2>
              <p className="text-[11px] text-zinc-500 truncate">
                每校准 1 座标本，对应实体典籍即飞升入驻 10F 圣殿并编译进 9 大工程规则分组
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={closeAllModals}
            aria-label="关闭法典圣殿"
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
            {CODEX_FORMATS.map((fmt) => (
              <button
                key={fmt}
                type="button"
                onClick={() => setCodexFmt(fmt)}
                className={`font-mono text-xs px-3 py-1 rounded border cursor-pointer transition-colors ${
                  codexFmt === fmt
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                }`}
              >
                {CODEX_FILENAME[fmt]}
              </button>
            ))}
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
            aria-label={`${targetFilename} 编译预览`}
            value={compiledText}
            className="w-full flex-1 min-h-[200px] font-mono text-xs leading-relaxed p-4 bg-white border border-zinc-200 rounded text-zinc-800 resize-none focus:outline-none custom-scroll"
          />
        </div>

        <div className="px-5 py-3 bg-white border-t border-zinc-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportFile}
              className="hidden"
              aria-hidden="true"
              tabIndex={-1}
            />
            <button
              type="button"
              onClick={handleExportProgress}
              className="text-xs font-medium px-3 py-2 rounded border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-800 cursor-pointer"
            >
              导出进度 JSON
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="text-xs font-medium px-3 py-2 rounded border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-800 cursor-pointer"
            >
              导入进度 JSON
            </button>
          </div>
          <div className="flex items-center gap-2">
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
              下载 {targetFilename}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
