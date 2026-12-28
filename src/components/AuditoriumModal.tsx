import { useEffect, useRef, useState } from 'react';
import { acoustics } from '../audio/acoustics';
import { AUDITORIUM_BY_FLOOR } from '../data/auditoriums';
import { useLibraryStore } from '../store/useLibraryStore';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function AuditoriumModal() {
  const activeModal = useLibraryStore((s) => s.activeModal);
  const activeAudFloor = useLibraryStore((s) => s.activeAudFloor);
  const audPassed = useLibraryStore((s) => s.audPassed);
  const passAuditorium = useLibraryStore((s) => s.passAuditorium);
  const closeAllModals = useLibraryStore((s) => s.closeAllModals);

  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const isOpen = activeModal === 'aud' && Boolean(activeAudFloor);

  useEffect(() => {
    setSelectedIdx(null);
  }, [activeAudFloor, activeModal]);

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
  }, [isOpen, activeAudFloor]);

  if (!isOpen || !activeAudFloor) return null;
  const aud = AUDITORIUM_BY_FLOOR[activeAudFloor];
  if (!aud) return null;

  const passed = Boolean(audPassed[aud.floor]);
  const isCorrect =
    selectedIdx !== null && selectedIdx === aud.rebutQuiz.correctIndex;

  const handleChoose = (idx: number) => {
    setSelectedIdx(idx);
    if (idx === aud.rebutQuiz.correctIndex) {
      passAuditorium(aud.floor);
    } else {
      acoustics.playSwitch(false);
    }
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
        aria-labelledby="auditorium-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white border-t-[3px] border-zinc-900 rounded-lg shadow-[0_20px_40px_rgba(15,23,42,0.18)] w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden tabular-nums"
      >
        <div className="px-5 py-3.5 bg-[#F5F4F0] border-b border-zinc-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-zinc-900 text-white shrink-0">
              {aud.id}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="auditorium-modal-title"
                  className="text-base font-bold text-zinc-900 truncate"
                >
                  {aud.floor} 星轨观象台 · {aud.title}
                </h2>
                {passed && (
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-[#F0FDF4] text-[#166534] font-bold">
                    AUDITOR PASSED
                  </span>
                )}
              </div>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={closeAllModals}
            aria-label="关闭观象台"
            className="text-xs font-mono px-2.5 py-1.5 rounded border border-zinc-300 bg-white hover:bg-zinc-900 hover:text-white text-zinc-700 cursor-pointer shrink-0"
          >
            Esc ×
          </button>
        </div>

        <div className="p-5 overflow-y-auto custom-scroll space-y-5 text-xs">
          <div className="p-4 rounded bg-[#F5F4F0]">
            <div className="font-mono text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
              01 本层核心脉络 · 3 分钟地图
            </div>
            <p className="text-zinc-800 leading-relaxed mt-1.5 max-w-prose">
              {aud.coreThesis}
            </p>
          </div>

          <div>
            <div className="font-mono text-[10px] font-bold text-zinc-500 uppercase tracking-wider mb-2">
              02 AI 常见误区三联对照
            </div>
            <div className="rounded overflow-hidden divide-y divide-zinc-200/80 bg-[#F5F4F0]/40">
              {aud.triptychMistakes.map((m, idx) => (
                <div
                  key={idx}
                  className="p-3 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white"
                >
                  <div>
                    <div className="font-mono text-[10px] font-bold text-[#DC2626]">
                      × AI 误区 0{idx + 1}
                    </div>
                    <div className="text-zinc-700 mt-0.5">{m.aiMyth}</div>
                  </div>
                  <div>
                    <div className="font-mono text-[10px] font-bold text-[#15803D]">
                      ✓ 设计总监修正
                    </div>
                    <div className="text-zinc-900 font-medium mt-0.5">
                      {m.directorFix}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded p-4 space-y-3 bg-[#F5F4F0]">
            <div className="font-mono text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
              03 5 秒「反驳 AI」概念快问快答
            </div>
            <div className="p-3 bg-white rounded text-zinc-800 leading-relaxed shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
              <span className="font-mono text-[10px] font-bold text-[#DC2626] mr-1.5">
                AI 辩解:
              </span>
              “{aud.rebutQuiz.aiClaim}”
            </div>
            <div className="space-y-1.5">
              {aud.rebutQuiz.options.map((opt, idx) => {
                const chosen = selectedIdx === idx;
                const right = idx === aud.rebutQuiz.correctIndex;
                let cls =
                  'bg-white hover:bg-zinc-100 text-zinc-800 border border-zinc-200';
                if (chosen) {
                  cls = right
                    ? 'border border-[#15803D] bg-[#F0FDF4] text-[#166534] font-semibold'
                    : 'border border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]';
                }
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleChoose(idx)}
                    className={`w-full text-left p-2.5 rounded text-xs transition-colors cursor-pointer ${cls}`}
                  >
                    <span className="font-mono font-bold mr-2">
                      0{idx + 1}
                    </span>
                    {opt}
                  </button>
                );
              })}
            </div>

            {selectedIdx !== null && (
              <div
                className={`p-3 rounded text-xs leading-relaxed ${
                  isCorrect
                    ? 'bg-[#F0FDF4] text-[#166534]'
                    : 'bg-[#FEF2F2] text-[#991B1B]'
                }`}
              >
                <strong>{isCorrect ? '反驳精准：' : '反驳力度不足：'}</strong>
                {aud.rebutQuiz.rationale}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
