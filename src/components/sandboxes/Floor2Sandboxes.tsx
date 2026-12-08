import { SandboxProps } from './Floor1Sandboxes';

/** 2F-A · 排版节奏与阅读行宽（Max-W-Prose） */
export function Sandbox2FA({ p0, p1, p2, xrayId }: SandboxProps) {
  const showMeasure = xrayId === '2F-A-P0';
  const showLeading = xrayId === '2F-A-P1';
  const showFPattern = xrayId === '2F-A-P2';

  return (
    <div
      className={`relative w-full ${p0 ? 'max-w-md' : 'max-w-xl'} ${
        showFPattern ? 'ml-6' : ''
      }`}
    >
      {showMeasure && (
        <div
          className={`mb-2 border-b-2 border-dashed pb-1 flex items-center justify-between font-mono text-[10px] ${
            p0
              ? 'border-[#15803D] text-[#15803D]'
              : 'border-[#DC2626] text-[#DC2626]'
          }`}
        >
          <span>← {p0 ? '65ch 黄金行宽' : '105ch 过宽易串行!'} →</span>
          <span>{p0 ? 'max-w-prose' : 'FULL WIDTH'}</span>
        </div>
      )}

      {showFPattern && (
        <svg
          className="pointer-events-none absolute top-4 bottom-4 -left-8 w-6 h-[calc(100%-2rem)]"
          viewBox="0 0 24 200"
          preserveAspectRatio="none"
        >
          {p2 ? (
            <>
              <line
                x1="12"
                y1="8"
                x2="12"
                y2="192"
                stroke="#15803D"
                strokeWidth="2"
                strokeDasharray="4 4"
              />
              <circle cx="12" cy="18" r="3.5" fill="#15803D" />
              <circle cx="12" cy="70" r="3.5" fill="#15803D" />
              <circle cx="12" cy="132" r="3.5" fill="#15803D" />
              <circle cx="12" cy="178" r="3.5" fill="#15803D" />
            </>
          ) : (
            <>
              <polyline
                points="20,18 4,60 20,108 4,152 18,184"
                fill="none"
                stroke="#DC2626"
                strokeWidth="2"
                strokeDasharray="4 3"
              />
              <circle cx="20" cy="18" r="3" fill="#DC2626" />
              <circle cx="4" cy="60" r="3" fill="#DC2626" />
              <circle cx="20" cy="108" r="3" fill="#DC2626" />
              <circle cx="4" cy="152" r="3" fill="#DC2626" />
            </>
          )}
        </svg>
      )}

      {showLeading && (
        <div
          className={`hidden sm:block absolute top-4 -left-24 w-20 font-mono text-[10px] text-right pr-2 ${
            p1 ? 'text-[#15803D]' : 'text-[#DC2626]'
          }`}
        >
          <div className="font-bold">
            {p1 ? 'tight 1.2' : 'loose 1.75!'}
          </div>
          <div className="text-[9px] mt-0.5">
            {p1 ? 'tracking-tight' : '松垮字距'}
          </div>
        </div>
      )}

      <div
        className={`bg-white border border-zinc-200 rounded-md p-6 ${
          p2 ? 'space-y-3' : 'space-y-1.5'
        }`}
      >
        <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500">
          RELEASE · v2.14.0
        </div>
        <h3
          className={
            p1
              ? 'text-2xl font-semibold tracking-tight leading-tight text-zinc-900'
              : 'text-xl font-normal tracking-widest leading-loose text-zinc-700'
          }
        >
          边缘节点路由策略正式发布
        </h3>

        {p2 ? (
          <div
            className={`text-xs text-zinc-600 ${
              p0 ? 'max-w-prose leading-relaxed' : 'leading-tight'
            } space-y-2.5`}
          >
            <p>
              <strong className="text-zinc-900 font-semibold">性能提升：</strong>
              亚太区 API p95 尾延迟由 <span className="font-mono">142ms</span>{' '}
              压低至 <span className="font-mono">96ms</span>（降幅 32%）。
            </p>
            <p>
              <strong className="text-zinc-900 font-semibold">无损回滚：</strong>
              发布后保留前序镜像快照，支持 30 秒内一键回退至稳定版本。
            </p>
          </div>
        ) : (
          <p
            className={`text-xs text-zinc-600 ${
              p0 ? 'max-w-prose leading-relaxed' : 'leading-[1.2]'
            }`}
          >
            本次构建已经通过了全部一百二十八项端到端回归测试，预计将亚太区 API p95 尾延迟从一百四十二毫秒压低至九十六毫秒（整体降幅达到百分之三十二），同时在发布之后系统将会保留前序镜像快照以支持三十秒内一键无损回滚至此前验证过的稳定版本且无需人工干预。
          </p>
        )}
      </div>
    </div>
  );
}

/** 2F-B · 三级墨水对比与眯眼测试（Squint Test） */
export function Sandbox2FB({ p0, p1, p2, xrayId }: SandboxProps) {
  const showContrast = xrayId === '2F-B-P0';
  const showAccent = xrayId === '2F-B-P1';
  const showFocus = xrayId === '2F-B-P2';

  const t1 = p0 ? 'text-zinc-900 font-bold text-lg' : 'text-zinc-500 font-normal text-sm';
  const t2 = p0 ? 'text-zinc-600 text-xs leading-relaxed' : 'text-zinc-400 text-xs';
  const t3 = p0 ? 'text-zinc-500 font-mono text-[11px]' : 'text-zinc-300 text-xs';

  return (
    <div className="relative w-full max-w-md sm:mr-20">
      {showContrast && (
        <div className="hidden sm:flex flex-col gap-2 absolute top-6 -right-24 w-20 font-mono text-[10px]">
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3 bg-zinc-900 inline-block" />
            <span>#18181B</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-3.5 h-3 bg-zinc-600 inline-block" />
            <span>#52525B</span>
          </div>
          <div
            className={`font-bold mt-1 ${
              p0 ? 'text-[#15803D]' : 'text-[#DC2626]'
            }`}
          >
            {p0 ? 'AA 4.8:1 ✓' : '1.9:1 FAIL'}
          </div>
        </div>
      )}

      {showAccent && (
        <div
          className={`mb-2 font-mono text-[10px] px-2 py-1 rounded border flex items-center justify-between ${
            p1
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>强调色面积预算 (Red/Green &lt; 5%)</span>
          <span className="font-bold">{p1 ? '2.4% ✓' : '54.0% ×'}</span>
        </div>
      )}

      <div
        className={`bg-white border border-zinc-200 rounded-md p-6 space-y-3 ${
          showContrast ? 'xray-squint' : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className={t3}>CHANGELOG · 2026-12-07</span>
          {p1 ? (
            <span className="font-mono text-[10px] font-semibold px-2 py-0.5 rounded bg-[#F0FDF4] text-[#166534] border border-green-200">
              ✓ VERIFIED
            </span>
          ) : (
            <div className="flex items-center gap-1">
              <span className="px-2 py-0.5 rounded-full bg-purple-600 text-white text-[10px] font-bold">
                AI
              </span>
              <span className="px-2 py-0.5 rounded-full bg-cyan-500 text-slate-950 text-[10px] font-bold">
                NEW
              </span>
              <span className="px-2 py-0.5 rounded-full bg-pink-500 text-white text-[10px] font-bold">
                HOT
              </span>
            </div>
          )}
        </div>

        <h3 className={t1}>分布式缓存一致性协议升级完成</h3>
        <p className={t2}>
          本次更新将跨区域读副本同步延迟压低至 12ms 以内，同时在节点故障切换期间保持零丢包。
        </p>

        <div className="pt-3 border-t border-zinc-200 flex items-center justify-between gap-2">
          <span className={t3}>Core Infra Team</span>
          <button
            type="button"
            className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
              p1
                ? 'bg-zinc-900 text-white'
                : 'bg-gradient-to-r from-fuchsia-600 to-cyan-500 text-white font-bold'
            } ${
              p2
                ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900 focus-visible:ring-offset-2'
                : 'focus:outline-none'
            } ${
              showFocus
                ? p2
                  ? 'ring-2 ring-offset-2 ring-[#15803D]'
                  : 'ring-2 ring-offset-2 ring-[#DC2626]'
                : ''
            }`}
          >
            查看完整报告
          </button>
        </div>
      </div>

      {showFocus && (
        <div
          className={`mt-2 font-mono text-[10px] ${
            p2 ? 'text-[#15803D]' : 'text-[#DC2626]'
          }`}
        >
          {p2
            ? '✓ focus-visible:ring-2 键盘可达焦点环就绪'
            : '× 裸删 outline：键盘 Tab 导航彻底不可见'}
        </div>
      )}
    </div>
  );
}

/** 2F-C · 8px 空间模数与接近性分组 */
export function Sandbox2FC({ p0, p1, p2, xrayId }: SandboxProps) {
  const showGrid8 = xrayId === '2F-C-P0';
  const showProximity = xrayId === '2F-C-P1';
  const showBorders = xrayId === '2F-C-P2';

  return (
    <div className="relative w-full max-w-md sm:mr-20">
      {showProximity && (
        <div
          className={`hidden sm:flex flex-col justify-center absolute top-10 bottom-8 -right-24 w-20 font-mono text-[10px] ${
            p1 ? 'text-[#15803D]' : 'text-[#DC2626]'
          }`}
        >
          <div className="border-y border-r border-current h-6 pl-1.5 flex items-center">
            {p1 ? '内 8px' : '内 12px'}
          </div>
          <div
            className={`border-y border-r border-current mt-2 pl-1.5 flex items-center font-bold ${
              p1 ? 'h-8' : 'h-5'
            }`}
          >
            {p1 ? '间 24px ✓' : '间 12px!'}
          </div>
        </div>
      )}

      {showBorders && (
        <div
          className={`mb-2 font-mono text-[10px] px-2 py-1 rounded border flex items-center justify-between ${
            p2
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>留白分组 vs 冗余分割线</span>
          <span className="font-bold">
            {p2 ? '0 条冗余线 ✓' : '5 条密集分割线 ×'}
          </span>
        </div>
      )}

      <div
        className={`bg-white border border-zinc-200 rounded-md ${
          p0 ? 'p-6' : 'p-[19px]'
        } ${showGrid8 ? 'xray-grid-8' : ''}`}
      >
        <div className={p1 ? 'space-y-6' : 'space-y-3'}>
          <div
            className={`${p1 ? 'space-y-2' : 'space-y-3'} ${
              showProximity
                ? 'outline outline-1 outline-dashed outline-[#DC2626] p-1 -m-1 rounded'
                : ''
            }`}
          >
            <div className="font-mono text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
              群落 A · 安全与凭据
            </div>
            <div
              className={`flex items-center justify-between text-xs px-3 py-2 rounded ${
                p2
                  ? 'bg-[#F5F4F0]'
                  : 'bg-[#F5F4F0] border border-zinc-300 border-b-2'
              }`}
            >
              <span className="text-zinc-700">双因素认证 (2FA)</span>
              <span className="font-mono font-medium text-[#15803D]">
                已开启
              </span>
            </div>
            <div
              className={`flex items-center justify-between text-xs px-3 py-2 rounded ${
                p2
                  ? 'bg-[#F5F4F0]'
                  : 'bg-[#F5F4F0] border border-zinc-300 border-b-2'
              }`}
            >
              <span className="text-zinc-700">API Key 轮换周期</span>
              <span className="font-mono text-zinc-900">90 天</span>
            </div>
          </div>

          {!p2 && <hr className="border-zinc-400 border-dashed" />}

          <div
            className={`${p1 ? 'space-y-2' : 'space-y-3'} ${
              showProximity
                ? 'outline outline-1 outline-dashed outline-[#DC2626] p-1 -m-1 rounded'
                : ''
            }`}
          >
            <div className="font-mono text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
              群落 B · 告警与通知
            </div>
            <div
              className={`flex items-center justify-between text-xs px-3 py-2 rounded ${
                p2
                  ? 'bg-[#F5F4F0]'
                  : 'bg-[#F5F4F0] border border-zinc-300 border-b-2'
              }`}
            >
              <span className="text-zinc-700">延迟超限推送</span>
              <span className="font-mono text-zinc-900">Slack + 邮件</span>
            </div>
            <div
              className={`flex items-center justify-between text-xs px-3 py-2 rounded ${
                p2
                  ? 'bg-[#F5F4F0]'
                  : 'bg-[#F5F4F0] border border-zinc-300 border-b-2'
              }`}
            >
              <span className="text-zinc-700">周报发送时间</span>
              <span className="font-mono text-zinc-900">周一 09:00</span>
            </div>
          </div>
        </div>
      </div>

      {showGrid8 && (
        <div
          className={`mt-2 font-mono text-[10px] ${
            p0 ? 'text-[#15803D]' : 'text-[#DC2626]'
          }`}
        >
          {p0
            ? '✓ padding: 24px (p-6), gap: 8px / 24px 全数对齐 8px 网格'
            : '× padding: 19px 偏离 8px 模数基线'}
        </div>
      )}
    </div>
  );
}
