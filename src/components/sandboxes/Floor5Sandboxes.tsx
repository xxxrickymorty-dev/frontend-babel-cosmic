import { useEffect, useState } from 'react';
import { SandboxProps } from './Floor1Sandboxes';

/** 5F-A · 边界与移动降级（44px 费茨靶区） */
export function Sandbox5FA({ p0, p1, p2, xrayId }: SandboxProps) {
  const showOverflow = xrayId === '5F-A-P0';
  const showTouch = xrayId === '5F-A-P1';
  const showSafeArea = xrayId === '5F-A-P2';

  const longEmail = 'alexandra.enterprise.billing.2026@corp-global-ops.io';
  const longToken = 'tok_live_99a81f2c4e8b7d60112233445566778899aabbcc';

  return (
    <div className="relative w-[320px] bg-[#F5F4F0] border-2 border-zinc-800 rounded-2xl p-3 shadow-md">
      {showOverflow && (
        <div
          className={`pointer-events-none absolute top-0 bottom-0 right-0 w-0.5 z-20 ${
            p0 ? 'bg-[#15803D]' : 'bg-[#DC2626]'
          }`}
        >
          <span
            className={`absolute -top-5 right-0 font-mono text-[9px] text-white px-1 rounded-sm ${
              p0 ? 'bg-[#15803D]' : 'bg-[#DC2626]'
            }`}
          >
            {p0 ? '360px FIT ✓' : 'OVERFLOW ×'}
          </span>
        </div>
      )}

      <div className="text-center font-mono text-[10px] text-zinc-500 pb-2 mb-2 border-b border-zinc-300">
        360px MOBILE VIEWPORT
      </div>

      {p0 ? (
        <div className="space-y-2.5">
          <div className="bg-white border border-zinc-200 rounded p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-mono font-semibold min-w-0 truncate text-zinc-900">
                {longEmail}
              </span>
              <span className="font-mono text-xs font-bold text-zinc-900 shrink-0">
                $1,240
              </span>
            </div>
            <div
              className={`font-mono text-[10px] text-zinc-500 ${
                p2 ? 'break-words' : 'whitespace-nowrap overflow-visible'
              }`}
            >
              {longToken}
            </div>
            <div className={`flex items-center ${p1 ? 'gap-3' : 'gap-1'}`}>
              <button
                type="button"
                className={`flex-1 bg-zinc-900 text-white rounded text-xs font-medium cursor-pointer ${
                  p1 ? 'min-h-[44px]' : 'h-6 text-[10px]'
                } ${
                  showTouch
                    ? p1
                      ? 'ring-2 ring-offset-1 ring-[#15803D]'
                      : 'ring-2 ring-offset-1 ring-[#DC2626]'
                    : ''
                }`}
              >
                审批账单 ({p1 ? '44px ✓' : '24px ×'})
              </button>
              <button
                type="button"
                className={`px-3 border border-zinc-300 bg-white text-zinc-700 rounded text-xs cursor-pointer ${
                  p1 ? 'min-h-[44px]' : 'h-6 text-[10px]'
                }`}
              >
                驳回
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="bg-white border border-[#DC2626] rounded p-2 text-[10px] font-mono whitespace-nowrap overflow-visible">
            <div className="text-zinc-500 pb-1 border-b border-zinc-200">
              ID · EMAIL · ROLE · AMT · ACTION
            </div>
            <div className="py-1.5 flex items-center gap-2">
              <span>USR-01</span>
              <span className="text-[#DC2626]">{longEmail}</span>
              <span>$1,240</span>
              <button
                type="button"
                className={`px-1.5 py-0.5 bg-zinc-900 text-white rounded text-[9px] ${
                  showTouch ? 'ring-2 ring-[#DC2626]' : ''
                }`}
              >
                审批 22px
              </button>
            </div>
          </div>
        </div>
      )}

      <div
        className={`mt-3 bg-white border-t border-zinc-300 rounded-b-xl px-3 pt-2 ${
          p2 ? 'pb-4' : 'pb-1'
        } flex items-center justify-between text-[10px] font-mono`}
      >
        <span className="text-zinc-600">底部操作栏</span>
        <span className={p2 ? 'text-[#15803D]' : 'text-[#DC2626]'}>
          {showSafeArea || !p2
            ? p2
              ? 'safe-area-inset ✓'
              : '被 Home Bar 遮挡 ×'
            : 'READY'}
        </span>
      </div>
    </div>
  );
}

/** 5F-B · 决策负荷与渐进披露（希克 / 米勒定律） */
export function Sandbox5FB({ p0, p1, p2, xrayId }: SandboxProps) {
  const [preset, setPreset] = useState<'strict' | 'balanced' | 'fast'>('balanced');

  const showCta = xrayId === '5F-B-P0';
  const showDisclosure = xrayId === '5F-B-P1';
  const showDefaults = xrayId === '5F-B-P2';

  const advancedFields = [
    'TCP Keep-Alive (60s)',
    'TLS 1.3 Early Data',
    'DNS Prefetch TTL',
    'Circuit Breaker Threshold',
    'Retry Backoff Jitter',
    'Header Canonicalization',
  ];

  return (
    <div className="relative w-full max-w-md sm:ml-16 sm:mr-16">
      {showCta && (
        <div
          className={`hidden sm:block absolute top-8 -left-24 w-20 font-mono text-[10px] text-right pr-2 ${
            p0 ? 'text-[#15803D]' : 'text-[#DC2626]'
          }`}
        >
          <div className="font-bold">{p0 ? '1 Primary' : '5 Primary!'}</div>
          <div className="text-[9px] mt-0.5">
            {p0 ? "Hick's OK" : '焦点冲突'}
          </div>
        </div>
      )}

      {showDisclosure && (
        <div
          className={`hidden sm:block absolute top-14 -right-24 w-20 font-mono text-[10px] pl-2 border-l-2 ${
            p1
              ? 'border-[#15803D] text-[#15803D]'
              : 'border-[#DC2626] text-[#DC2626]'
          }`}
        >
          <div className="font-bold">{p1 ? '3 核心项' : '9 项平铺!'}</div>
          <div className="text-[9px] mt-0.5">
            {p1 ? '5±2 组块' : '认知超载'}
          </div>
        </div>
      )}

      <div className="bg-white border border-zinc-200 rounded-md p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-sm font-bold text-zinc-900">新建边缘路由策略</div>
            <div className="text-[11px] text-zinc-500">
              {p2 ? '已选智能默认预设，可直接生效' : '请手动填写全部参数'}
            </div>
          </div>
          {showDefaults && (
            <span
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                p2
                  ? 'bg-[#F0FDF4] text-[#166534] border border-green-200'
                  : 'bg-[#FEF2F2] text-[#991B1B] border border-red-200'
              }`}
            >
              {p2 ? '3 PRESETS ✓' : 'BLANK SLATE ×'}
            </span>
          )}
        </div>

        {p2 && (
          <div className="grid grid-cols-3 gap-1.5 text-[11px]">
            {(
              [
                ['strict', '安全合规'],
                ['balanced', '推荐均衡'],
                ['fast', '极速低延迟'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPreset(k)}
                className={`py-1.5 px-2 rounded border font-medium cursor-pointer ${
                  preset === k
                    ? 'bg-zinc-900 text-white border-zinc-900'
                    : 'bg-[#F5F4F0] text-zinc-700 border-zinc-200'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        )}

        <div className="space-y-2 text-xs">
          <div className="flex items-center justify-between bg-[#F5F4F0] px-3 py-2 rounded">
            <span className="text-zinc-700">目标地区</span>
            <span className="font-mono text-zinc-900">
              {p2 ? 'Asia-Pacific (Auto)' : '未选择'}
            </span>
          </div>
          <div className="flex items-center justify-between bg-[#F5F4F0] px-3 py-2 rounded">
            <span className="text-zinc-700">超时阈值</span>
            <span className="font-mono text-zinc-900">
              {p2 ? (preset === 'fast' ? '800ms' : '2,000ms') : '—'}
            </span>
          </div>
        </div>

        {p1 ? (
          <details className="border border-zinc-200 rounded px-3 py-2 text-xs">
            <summary className="font-medium text-zinc-700 cursor-pointer select-none">
              高级网络参数 (6 项默认折叠)
            </summary>
            <div className="mt-2 pt-2 border-t border-zinc-200 grid grid-cols-2 gap-1.5 text-[11px] text-zinc-600">
              {advancedFields.map((f) => (
                <div key={f} className="truncate">
                  • {f}
                </div>
              ))}
            </div>
          </details>
        ) : (
          <div className="grid grid-cols-2 gap-1.5 text-[11px] bg-[#FEF2F2] border border-dashed border-[#DC2626] rounded p-2">
            {advancedFields.map((f) => (
              <div key={f} className="px-2 py-1 bg-white border border-zinc-200 rounded truncate text-zinc-700">
                {f}
              </div>
            ))}
          </div>
        )}

        <div className="pt-2 border-t border-zinc-200 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="px-3.5 py-1.5 rounded bg-zinc-900 text-white text-xs font-semibold cursor-pointer"
          >
            部署策略
          </button>
          <button
            type="button"
            className={
              p0
                ? 'px-3 py-1.5 rounded border border-zinc-300 bg-white text-zinc-700 text-xs font-medium cursor-pointer'
                : 'px-3 py-1.5 rounded bg-blue-600 text-white text-xs font-bold shadow cursor-pointer'
            }
          >
            保存草稿
          </button>
          <button
            type="button"
            className={
              p0
                ? 'px-2.5 py-1.5 text-zinc-600 hover:text-zinc-900 text-xs font-medium cursor-pointer'
                : 'px-3 py-1.5 rounded bg-emerald-600 text-white text-xs font-bold shadow cursor-pointer'
            }
          >
            测试连通
          </button>
          {!p0 && (
            <>
              <button
                type="button"
                className="px-3 py-1.5 rounded bg-purple-600 text-white text-xs font-bold shadow cursor-pointer"
              >
                克隆配置
              </button>
              <button
                type="button"
                className="px-3 py-1.5 rounded bg-rose-600 text-white text-xs font-bold shadow cursor-pointer"
              >
                重置全部
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/** 5F-C · 400ms 乐观更新与可逆 Undo 防错 */
export function Sandbox5FC({ p0, p1, p2, xrayId }: SandboxProps) {
  const [archived, setArchived] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [loadingSlow, setLoadingSlow] = useState(false);
  const [starred, setStarred] = useState(false);
  const [emailInput, setEmailInput] = useState('ops@invalid-domain');
  const [submittedErr, setSubmittedErr] = useState(true);

  const showUndo = xrayId === '5F-C-P0';
  const showDoherty = xrayId === '5F-C-P1';
  const showInline = xrayId === '5F-C-P2';

  useEffect(() => {
    if (!archived || !p0) return;
    const t = window.setTimeout(() => setArchived(false), 5000);
    return () => window.clearTimeout(t);
  }, [archived, p0]);

  const handleArchiveClick = () => {
    if (p0) {
      setArchived(true);
    } else {
      setConfirmOpen(true);
    }
  };

  const handleStarClick = () => {
    if (p1) {
      setStarred((s) => !s);
    } else {
      setLoadingSlow(true);
      window.setTimeout(() => {
        setStarred((s) => !s);
        setLoadingSlow(false);
      }, 1500);
    }
  };

  const handleValidate = () => {
    setSubmittedErr(true);
    if (!p2) {
      setEmailInput('');
    }
  };

  return (
    <div className="relative w-full max-w-md space-y-3">
      {showDoherty && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1.5 rounded border flex items-center justify-between ${
            p1
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>Doherty 阈值 (≤400ms)</span>
          <span className="font-bold">
            {p1 ? '180ms 乐观更新 ✓' : '1500ms 阻塞转圈 ×'}
          </span>
        </div>
      )}

      {showUndo && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1.5 rounded border flex items-center justify-between ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>可逆操作防错路径</span>
          <span className="font-bold">
            {p0 ? '立即执行 + 5s Undo ✓' : '弹窗确认盲点疲劳 ×'}
          </span>
        </div>
      )}

      <div className="relative bg-white border border-zinc-200 rounded-md p-4 space-y-3">
        {!archived ? (
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-zinc-900 truncate">
                规则集 #204 · 亚太限流策略
              </div>
              <div className="font-mono text-[10px] text-zinc-500">
                点击右侧归档或收藏测试反馈
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleStarClick}
                disabled={loadingSlow}
                className="px-2.5 py-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 text-[11px] font-medium cursor-pointer"
              >
                {loadingSlow ? '等待 1.5s...' : starred ? '★ 已星标' : '☆ 星标'}
              </button>
              <button
                type="button"
                onClick={handleArchiveClick}
                className="px-2.5 py-1 rounded border border-zinc-300 bg-white hover:bg-zinc-100 text-[11px] font-medium text-zinc-700 cursor-pointer"
              >
                归档
              </button>
            </div>
          </div>
        ) : (
          <div className="p-2.5 rounded bg-zinc-900 text-white text-xs flex items-center justify-between">
            <span>已归档规则集 #204</span>
            <button
              type="button"
              onClick={() => setArchived(false)}
              className="font-mono text-[11px] underline text-green-300 cursor-pointer"
            >
              撤销 Undo (5s)
            </button>
          </div>
        )}

        <div className="space-y-1.5">
          <label className="block text-[11px] font-medium text-zinc-700">
            告警接收邮箱
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className={`flex-1 px-2.5 py-1.5 text-xs rounded border bg-white focus:outline-none ${
                submittedErr && p2
                  ? 'border-[#DC2626] text-zinc-900'
                  : 'border-zinc-300 text-zinc-900'
              }`}
            />
            <button
              type="button"
              onClick={handleValidate}
              className="px-3 py-1.5 rounded bg-zinc-900 text-white text-xs font-medium cursor-pointer"
            >
              校验保存
            </button>
          </div>
          {submittedErr && p2 && (
            <div className="text-[11px] text-[#DC2626] font-medium">
              邮箱格式缺少顶级域名，已保留原输入内容便于就近修改。
            </div>
          )}
          {submittedErr && !p2 && (
            <div
              className={`text-[11px] font-mono ${
                showInline ? 'text-[#DC2626]' : 'text-zinc-500'
              }`}
            >
              {showInline
                ? '× 报错仅在顶部闪现并清空了用户已填表单!'
                : '表单提交失败'}
            </div>
          )}
        </div>

        {confirmOpen && !p0 && (
          <div className="absolute inset-0 bg-zinc-950/55 flex items-center justify-center p-4 rounded-md">
            <div className="bg-white border border-zinc-200 rounded p-4 w-56 shadow-lg">
              <div className="text-xs font-bold text-zinc-900">
                确定要归档吗？
              </div>
              <p className="text-[11px] text-zinc-600 mt-1">
                可逆普通归档也弹阻断框，长期会诱发盲点确定疲劳。
              </p>
              <div className="mt-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmOpen(false)}
                  className="px-2.5 py-1 rounded border border-zinc-300 text-[11px] cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmOpen(false);
                    setArchived(true);
                  }}
                  className="px-2.5 py-1 rounded bg-[#DC2626] text-white text-[11px] cursor-pointer"
                >
                  确定
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
