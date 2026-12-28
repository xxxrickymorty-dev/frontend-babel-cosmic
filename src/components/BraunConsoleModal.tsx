import { useEffect, useRef } from 'react';
import { acoustics } from '../audio/acoustics';
import { BAYS } from '../data/bays';
import { FLOOR_BY_ID } from '../data/floors';
import { useLibraryStore } from '../store/useLibraryStore';
import { BaySandbox } from './sandboxes/BaySandbox';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function BraunConsoleModal() {
  const activeModal = useLibraryStore((s) => s.activeModal);
  const activeBayId = useLibraryStore((s) => s.activeBayId);
  const activeXrayId = useLibraryStore((s) => s.activeXrayId);
  const switches = useLibraryStore((s) => s.switches);
  const codexBays = useLibraryStore((s) => s.codexBays);

  const toggleSwitch = useLibraryStore((s) => s.toggleSwitch);
  const resetBay = useLibraryStore((s) => s.resetBay);
  const toggleBayCodex = useLibraryStore((s) => s.toggleBayCodex);
  const setActiveXrayId = useLibraryStore((s) => s.setActiveXrayId);
  const closeAllModals = useLibraryStore((s) => s.closeAllModals);
  const showToast = useLibraryStore((s) => s.showToast);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const isOpen = activeModal === 'bay' && Boolean(activeBayId);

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
  }, [isOpen, activeBayId]);

  if (!isOpen || !activeBayId) return null;

  const bay = BAYS.find((b) => b.id === activeBayId);
  if (!bay) return null;

  const floorMeta = FLOOR_BY_ID[bay.floor];

  const p0 = Boolean(switches[bay.switches[0].id]);
  const p1 = Boolean(switches[bay.switches[1].id]);
  const p2 = Boolean(switches[bay.switches[2].id]);
  const onCount = [p0, p1, p2].filter(Boolean).length;

  const activeXraySwitch = activeXrayId
    ? bay.switches.find((sw) => sw.id === activeXrayId) ?? null
    : null;
  const activeXrayOn = activeXraySwitch
    ? Boolean(switches[activeXraySwitch.id])
    : false;

  const isInCodex = codexBays.includes(bay.id);

  const handleCopyPrompt = () => {
    const lines = [
      `# Refactoring Directive · ${bay.codeIndex} ${bay.id} (${bay.title})`,
      `Target Smell: ${bay.smellTarget}`,
      '',
      ...bay.switches.map(
        (sw) =>
          `- [${sw.tier}] ${sw.label} (${sw.tailwindPrimitives.join(', ')}): ${sw.ruleSnippet}`
      ),
      '',
      `Boundary Condition: ${bay.principles['03_boundary']}`,
    ];
    void navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    acoustics.playSwitch(true);
    showToast(`已复制 ${bay.id} 分步重构 Prompt`);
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
        aria-labelledby="braun-console-modal-title"
        onClick={(e) => e.stopPropagation()}
        className="bg-white border-t-[3px] border-zinc-900 rounded-lg shadow-[0_24px_48px_rgba(15,23,42,0.22)] w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden tabular-nums"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#F5F4F0] border-b border-zinc-200 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="font-mono text-xs font-bold px-2 py-1 rounded bg-zinc-900 text-white shrink-0">
              {bay.codeIndex} · {bay.id}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2
                  id="braun-console-modal-title"
                  className="text-base font-bold text-zinc-900 truncate"
                >
                  {bay.title}
                </h2>
                <span className="text-[11px] font-medium text-zinc-700 bg-white px-2 py-0.5 rounded shadow-[0_1px_2px_rgba(15,23,42,0.05)]">
                  {bay.floor} · {floorMeta?.orbitTitle} · {floorMeta?.biomeTitle}
                </span>
              </div>
              <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                AI 病灶：{bay.smellTarget}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => resetBay(bay.id)}
              className="text-xs font-medium px-3 py-1.5 rounded border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-700 cursor-pointer"
            >
              重置为反面教材
            </button>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={closeAllModals}
              aria-label="关闭标本调音台"
              className="text-xs font-mono px-2.5 py-1.5 rounded border border-zinc-300 bg-white hover:bg-zinc-900 hover:text-white text-zinc-700 cursor-pointer"
            >
              Esc ×
            </button>
          </div>
        </div>

        {/* Main 12-Col Split */}
        <div className="flex flex-col lg:grid lg:grid-cols-12 flex-1 min-h-0 overflow-y-auto lg:overflow-hidden custom-scroll">
          {/* LEFT: Live HTML/Tailwind Specimen + Drafting Red X-Ray */}
          <div className="lg:col-span-7 bg-[#F5F4F0] border-b lg:border-b-0 lg:border-r border-zinc-200 flex flex-col min-h-[300px] lg:min-h-0 lg:overflow-hidden shrink-0">
            <div className="px-4 py-2 bg-white border-b border-zinc-200 flex items-center justify-between text-[11px] shrink-0">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2 h-2 rounded-full ${
                    onCount === 0
                      ? 'bg-[#DC2626]'
                      : onCount < 3
                      ? 'bg-zinc-500'
                      : 'bg-[#15803D]'
                  }`}
                />
                <span className="font-medium text-zinc-800">
                  {onCount === 0
                    ? '待校准 · AI 模板病灶'
                    : onCount < 3
                    ? `校准中 (${onCount}/3)`
                    : '生产级达标 · 典籍已飞升至 10F 天堂圣殿'}
                </span>
              </div>
              <span className="font-mono text-[10px] text-zinc-500">
                LIVE SPECIMEN · SYNCED TO 3D ORBIT
              </span>
            </div>

            {activeXraySwitch && (
              <div className="px-4 py-2 bg-[#FEF2F2] border-b border-red-200 flex items-center justify-between gap-2 text-xs shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[10px] font-bold uppercase px-1.5 py-0.5 bg-[#DC2626] text-white rounded-sm shrink-0">
                    X光 · {activeXraySwitch.tier}
                  </span>
                  <span className="font-semibold text-[#991B1B] truncate">
                    {activeXraySwitch.xrayAnnotation}
                  </span>
                  <span
                    className={`font-mono text-[11px] font-semibold shrink-0 ${
                      activeXrayOn ? 'text-[#166534]' : 'text-[#991B1B]'
                    }`}
                  >
                    [{activeXrayOn ? '已校准 ✓' : '待修复 ×'}]
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveXrayId(null)}
                  className="text-[11px] font-medium text-zinc-700 hover:text-zinc-900 border border-zinc-300 bg-white px-2 py-0.5 rounded shrink-0 cursor-pointer"
                >
                  关闭 X 光
                </button>
              </div>
            )}

            {/* Generously padded stage so external X-ray rulers never collide with borders */}
            <div className="flex-1 overflow-auto custom-scroll p-8 sm:p-14 flex items-center justify-center">
              <BaySandbox
                bayId={bay.id}
                p0={p0}
                p1={p1}
                p2={p2}
                xrayId={activeXrayId}
              />
            </div>
          </div>

          {/* RIGHT: Braun Tactile Switches + Recessed 3-Stage Principle Drawer */}
          <div className="lg:col-span-5 bg-white flex flex-col min-h-[340px] lg:min-h-0 lg:overflow-hidden shrink-0">
            <div className="px-5 py-2.5 border-b border-zinc-200 flex items-center justify-between text-[11px] text-zinc-500 shrink-0">
              <span className="font-semibold text-zinc-800">
                Braun 物理调音台 · 按需透视原理
              </span>
              <span className="font-mono">P0 骨架 → P1 层级 → P2 细节</span>
            </div>

            <div className="flex-1 overflow-y-auto custom-scroll divide-y divide-zinc-200">
              {bay.switches.map((sw) => {
                const isOn = Boolean(switches[sw.id]);
                const isXr = activeXrayId === sw.id;
                return (
                  <div key={sw.id}>
                    <div className="px-5 py-3.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              sw.tier === 'P0'
                                ? 'bg-zinc-900 text-white'
                                : 'bg-[#F5F4F0] text-zinc-700'
                            }`}
                          >
                            {sw.tier}
                          </span>
                          <span className="text-xs font-semibold text-zinc-900">
                            {sw.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {sw.tailwindPrimitives.map((prim) => (
                            <span
                              key={prim}
                              className="font-mono text-[10px] text-zinc-600 bg-[#F5F4F0] px-1.5 py-0.5 rounded"
                            >
                              {prim}
                            </span>
                          ))}
                        </div>
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={() =>
                              setActiveXrayId(isXr ? null : sw.id)
                            }
                            className={`text-[11px] font-medium px-2.5 py-1 rounded border cursor-pointer transition-colors ${
                              isXr
                                ? 'bg-zinc-900 text-white border-zinc-900'
                                : 'bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-100'
                            }`}
                          >
                            {isXr ? '收起原理 / X光' : '原理 / X光'}
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSwitch(bay.id, sw.id)}
                        className="braun-switch mt-1 cursor-pointer"
                        data-on={isOn ? 'true' : 'false'}
                        aria-label={`切换 ${sw.label}`}
                      />
                    </div>

                    {isXr && (
                      <div className="px-5 py-3.5 bg-[#F5F4F0] border-t border-zinc-200 space-y-2.5 text-xs">
                        <div>
                          <div className="font-mono text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                            01 认知机制
                          </div>
                          <p className="text-zinc-700 leading-relaxed mt-0.5 max-w-prose">
                            {bay.principles['01_cognition']}
                          </p>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
                            02 书库坐标
                          </div>
                          <p className="text-zinc-700 leading-relaxed mt-0.5">
                            {bay.principles['02_source']}
                          </p>
                        </div>
                        <div>
                          <div className="font-mono text-[10px] font-bold text-[#DC2626] uppercase tracking-wider">
                            03 反教条边界
                          </div>
                          <p className="text-zinc-700 leading-relaxed mt-0.5 max-w-prose">
                            {bay.principles['03_boundary']}
                          </p>
                        </div>
                        <div className="pt-2 border-t border-zinc-200/80">
                          <div className="font-mono text-[10px] text-[#52525B] mb-1">
                            RULE SNIPPET ({sw.tier})
                          </div>
                          <div className="font-mono text-[11px] bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)] rounded p-2 text-zinc-800">
                            {sw.ruleSnippet}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Footer */}
            <div className="px-5 py-3.5 bg-[#F5F4F0] border-t border-zinc-200 space-y-2.5 shrink-0">
              <div className="text-[11px] text-zinc-600 leading-relaxed font-mono">
                <span className="text-[#DC2626] font-semibold">× SLOP:</span>{' '}
                {bay.sculptureMorph.slopState}
                <span className="mx-1.5 text-zinc-400">→</span>
                <span className="text-[#15803D] font-semibold">✓ CORE:</span>{' '}
                {bay.sculptureMorph.calibratedState}
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="flex-1 text-xs font-medium py-2 px-3 rounded border border-zinc-300 bg-white hover:bg-zinc-100 text-zinc-800 cursor-pointer transition-colors"
                >
                  复制分步 Prompt
                </button>
                <button
                  type="button"
                  onClick={() => toggleBayCodex(bay.id)}
                  className="flex-1 text-xs font-medium py-2 px-3 rounded border border-zinc-900 bg-zinc-900 hover:bg-zinc-800 text-white cursor-pointer transition-colors"
                >
                  {isInCodex ? '已收录至法典 ✓' : '+ 收录至法典'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
