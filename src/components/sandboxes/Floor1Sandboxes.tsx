import { useState } from 'react';

export interface SandboxProps {
  p0: boolean;
  p1: boolean;
  p2: boolean;
  xrayId: string | null;
}

/** 1F-A · 去 Card-in-Card 与语义骨架 */
export function Sandbox1FA({ p0, p1, p2, xrayId }: SandboxProps) {
  const showDepth = xrayId === '1F-A-P0';
  const showContrast = xrayId === '1F-A-P1';
  const showNoise = xrayId === '1F-A-P2';

  const items = [
    { k: '计费周期与套餐', v: 'Enterprise Annual · $1,240/mo', s: '自动续费' },
    { k: '默认结算卡号', v: 'Visa •••• 4242', s: '09/2028' },
    { k: '发票抄送邮箱', v: 'finance@acme-cloud.io', s: '每月 1 日' },
  ];

  const outerCls = p2
    ? 'bg-white border border-zinc-200 rounded-sm text-zinc-900 shadow-none'
    : 'bg-gradient-to-br from-[#7C3AED] to-[#2563EB] border-2 border-purple-300 rounded-2xl shadow-[0_24px_48px_-8px_rgba(124,58,237,0.45)] text-white';

  return (
    <div className="relative w-full max-w-sm sm:mr-20">
      {/* External Right Nesting Depth Gauge (Zero Text Overlap) */}
      {showDepth && (
        <div className="hidden sm:flex flex-col justify-center absolute top-8 bottom-4 -right-24 w-20 font-mono text-[10px]">
          <div
            className={`border-y border-r border-current pl-2 py-2 ${
              p0 ? 'text-[#15803D]' : 'text-[#DC2626]'
            }`}
          >
            <div className="font-bold">{p0 ? '深度 1 层' : '深度 3 层!'}</div>
            <div className="text-[9px] mt-0.5">
              {p0 ? '<dl> 平嵌' : 'Card套卡'}
            </div>
          </div>
        </div>
      )}

      {/* External Left Key/Value Contrast Axis */}
      {showContrast && (
        <div className="hidden sm:flex flex-col justify-center gap-3 absolute top-14 -left-20 w-16 font-mono text-[10px] text-right pr-2">
          <div className={p1 ? 'text-[#15803D]' : 'text-[#DC2626]'}>
            <div>dt: {p1 ? '11px' : '12px'}</div>
            <div className="font-bold">dd: {p1 ? '14px' : '12px'}</div>
            <div className="text-[9px] mt-0.5">{p1 ? '主次分明' : '无落差!'}</div>
          </div>
        </div>
      )}

      <div className={`relative ${outerCls}`}>
        {showNoise && !p2 && (
          <div className="pointer-events-none absolute inset-0 rounded-2xl xray-hatch ring-2 ring-[#DC2626] z-10">
            <span className="absolute -top-6 right-0 font-mono text-[10px] bg-[#DC2626] text-white px-1.5 py-0.5 rounded-sm">
              GRADIENT &amp; SHADOW NOISE
            </span>
          </div>
        )}

        <div
          className={`px-5 py-3.5 border-b flex items-center justify-between ${
            p2 ? 'border-zinc-200' : 'border-white/25'
          }`}
        >
          <div>
            <div className="text-sm font-semibold">工作区计费设置</div>
            <div
              className={`text-[11px] font-mono ${
                p2 ? 'text-zinc-500' : 'text-purple-100'
              }`}
            >
              BILLING · WORKSPACE
            </div>
          </div>
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded-sm ${
              p2
                ? 'bg-zinc-100 text-zinc-700 border border-zinc-200'
                : 'bg-white/20 text-white'
            }`}
          >
            PRO
          </span>
        </div>

        {p0 ? (
          <dl
            className={`divide-y ${
              p2 ? 'divide-zinc-200' : 'divide-white/20'
            }`}
          >
            {items.map((it) => (
              <div
                key={it.k}
                className={`${p2 ? 'px-5 py-3.5' : 'px-4 py-3'} flex flex-col gap-1`}
              >
                <dt
                  className={
                    p1
                      ? `text-xs uppercase tracking-wider ${
                          p2 ? 'text-zinc-500' : 'text-purple-100'
                        }`
                      : `text-xs ${p2 ? 'text-zinc-700' : 'text-white'}`
                  }
                >
                  {it.k}
                </dt>
                <dd className="flex items-center justify-between gap-2">
                  <span
                    className={
                      p1
                        ? `text-sm font-medium ${
                            p2 ? 'text-zinc-900' : 'text-white'
                          }`
                        : `text-xs font-normal ${
                            p2 ? 'text-zinc-700' : 'text-white'
                          }`
                    }
                  >
                    {it.v}
                  </span>
                  <span
                    className={`text-[11px] font-mono ${
                      p2 ? 'text-zinc-500' : 'text-purple-100'
                    }`}
                  >
                    {it.s}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <div className="p-3">
            <div
              className={`p-3 rounded-xl space-y-2.5 ${
                p2
                  ? 'bg-zinc-50 border border-zinc-300'
                  : 'bg-indigo-950/35 border-2 border-white/35'
              } ${
                showDepth ? 'outline outline-2 outline-dashed outline-[#DC2626]' : ''
              }`}
            >
              {items.map((it) => (
                <div
                  key={it.k}
                  className={`p-2 rounded-lg ${
                    p2
                      ? 'bg-white border border-zinc-300 shadow-sm'
                      : 'bg-white/15 border border-white/40'
                  } ${
                    showDepth
                      ? 'outline outline-1 outline-dashed outline-[#DC2626]'
                      : ''
                  }`}
                >
                  <div
                    className={`p-2 rounded flex flex-col gap-1 ${
                      p2
                        ? 'bg-zinc-50 border border-zinc-200'
                        : 'bg-black/20 border border-white/25'
                    }`}
                  >
                    <div
                      className={
                        p1
                          ? `text-xs uppercase tracking-wider ${
                              p2 ? 'text-zinc-500' : 'text-purple-100'
                            }`
                          : `text-xs ${p2 ? 'text-zinc-700' : 'text-white'}`
                      }
                    >
                      {it.k}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={
                          p1
                            ? `text-sm font-medium ${
                                p2 ? 'text-zinc-900' : 'text-white'
                              }`
                            : `text-xs ${p2 ? 'text-zinc-700' : 'text-white'}`
                        }
                      >
                        {it.v}
                      </span>
                      <span
                        className={`text-[10px] font-mono ${
                          p2 ? 'text-zinc-500' : 'text-purple-100'
                        }`}
                      >
                        {it.s}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** 1F-B · 容器原语匹配（Drawer / Modal / Popover） */
export function Sandbox1FB({ p0, p1, p2, xrayId }: SandboxProps) {
  const [inspectOpen, setInspectOpen] = useState(true);
  const [filterOpen, setFilterOpen] = useState(true);

  const showMaskRuler = xrayId === '1F-B-P0';
  const showFitts = xrayId === '1F-B-P1';
  const showFocus = xrayId === '1F-B-P2';

  const rows = [
    { id: 'REQ-401', route: '/v1/chat/completions', ms: '184ms' },
    { id: 'REQ-402', route: '/v1/embeddings', ms: '62ms' },
    { id: 'REQ-403', route: '/v1/audio/speech', ms: '310ms' },
  ];

  return (
    <div className="relative w-full max-w-lg">
      {showMaskRuler && (
        <div
          className={`mb-2 font-mono text-[10px] flex items-center justify-between px-2 py-1 rounded border ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>
            {p0
              ? '✓ 非阻塞 Drawer：左侧列表 100% 保持可见'
              : '× 全屏居中 Modal：遮罩强行阻断主画布上下文'}
          </span>
          <span>CONTEXT: {p0 ? 'OPEN' : 'BLOCKED'}</span>
        </div>
      )}

      <div className="relative bg-white border border-zinc-200 rounded-md overflow-hidden h-64 flex flex-col">
        <div className="px-4 py-2.5 bg-[#FAF9F5] border-b border-zinc-200 flex items-center justify-between text-xs shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-mono font-bold text-zinc-900">网关日志</span>
            <span className="text-[11px] text-zinc-500">点击左侧条目或筛选</span>
          </div>
          <div className="relative flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFilterOpen((v) => !v)}
              className={`px-2 py-1 rounded border text-[11px] font-medium cursor-pointer ${
                p2
                  ? 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900'
                  : 'focus:outline-none'
              } ${
                showFocus
                  ? p2
                    ? 'ring-2 ring-[#15803D] border-[#15803D]'
                    : 'ring-2 ring-[#DC2626] border-[#DC2626]'
                  : 'border-zinc-300 bg-white text-zinc-700'
              }`}
            >
              状态筛选 ▾
            </button>

            {filterOpen && p1 && (
              <div className="absolute right-0 top-8 z-20 w-44 bg-white border border-zinc-200 rounded shadow-md p-2.5 text-[11px]">
                <div className="font-mono text-[10px] text-zinc-500 mb-1.5 flex items-center justify-between">
                  <span>POPOVER 锚定</span>
                  {showFitts && (
                    <span className="text-[#15803D] font-bold">12px</span>
                  )}
                </div>
                <label className="flex items-center gap-1.5 text-zinc-800">
                  <input type="checkbox" defaultChecked readOnly /> 仅显示 200 OK
                </label>
              </div>
            )}
          </div>
        </div>

        <div className="relative flex-1 flex min-h-0">
          <div className="flex-1 divide-y divide-zinc-200 p-3 text-xs">
            {rows.map((r) => (
              <div
                key={r.id}
                onClick={() => setInspectOpen(true)}
                className="py-2 flex items-center justify-between gap-2 cursor-pointer hover:bg-zinc-50 px-1.5 rounded"
              >
                <span className="font-mono font-semibold text-zinc-900">
                  {r.id}
                </span>
                <span className="text-zinc-600 truncate">{r.route}</span>
                <span className="font-mono text-zinc-500">{r.ms}</span>
              </div>
            ))}
          </div>

          {p0 && inspectOpen && (
            <div className="w-48 border-l border-zinc-200 bg-[#FAF9F5] p-3 flex flex-col justify-between text-xs shrink-0">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold text-zinc-500">
                    DRAWER 详情
                  </span>
                  <button
                    type="button"
                    onClick={() => setInspectOpen(false)}
                    className="font-mono text-[10px] px-1.5 py-0.5 rounded border border-zinc-300 bg-white text-zinc-700 cursor-pointer"
                  >
                    {p2 ? 'Esc ×' : '×'}
                  </button>
                </div>
                <div className="font-mono font-bold text-zinc-900 mt-2">
                  REQ-401
                </div>
                <p className="text-[11px] text-zinc-600 mt-1 leading-relaxed">
                  非阻塞附页允许同步对照左侧其它路由延迟。
                </p>
              </div>
              <div
                className={`font-mono text-[10px] ${
                  p2 ? 'text-[#15803D]' : 'text-[#DC2626]'
                }`}
              >
                {p2 ? '✓ Esc & 焦点回退就绪' : '× 缺少 Esc 焦点返回'}
              </div>
            </div>
          )}

          {(!p0 || (!p1 && filterOpen)) && inspectOpen && (
            <div className="absolute inset-0 bg-zinc-950/60 flex items-center justify-center p-4 z-10">
              <div
                className={`w-64 bg-white rounded-lg p-4 shadow-xl border ${
                  showMaskRuler ? 'border-2 border-[#DC2626]' : 'border-zinc-200'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-900">
                    {!p1 && filterOpen ? '全屏筛选模态框' : '全屏详情 Modal'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setInspectOpen(false);
                      setFilterOpen(false);
                    }}
                    className="text-xs text-zinc-500 cursor-pointer"
                  >
                    关闭
                  </button>
                </div>
                <p className="text-[11px] text-zinc-600 mt-2 leading-relaxed">
                  {!p1 && filterOpen
                    ? '仅为了勾一个筛选复选框就弹出整屏遮罩，费茨路径过长。'
                    : '黑底遮罩彻底挡住了背后的表格列表，无法横向比对。'}
                </p>
                {showFitts && !p1 && (
                  <div className="mt-2 font-mono text-[10px] text-[#DC2626]">
                    Fitts 路径: 420px (过长!)
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {showFocus && (
        <div
          className={`mt-2 font-mono text-[10px] px-2 py-1 rounded border ${
            p2
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          {p2
            ? 'role="dialog" + Esc 关闭 + 焦点返回触发按钮 (无障碍闭环)'
            : '键盘焦点丢失：关闭浮层后 Tab 光标重置回页面顶部'}
        </div>
      )}
    </div>
  );
}

/** 1F-C · 生产态四联（Loading / Empty / Error / Overflow） */
export function Sandbox1FC({ p0, p1, p2, xrayId }: SandboxProps) {
  const [viewState, setViewState] = useState<'full' | 'loading' | 'empty' | 'error'>('full');

  const showMatrix = xrayId === '1F-C-P0';
  const showCls = xrayId === '1F-C-P1';
  const showOverflow = xrayId === '1F-C-P2';

  const longEmail = 'alexandra.enterprise.billing.2026@corp-global-infrastructure.io';

  return (
    <div className="relative w-full max-w-md space-y-3">
      <div className="flex flex-wrap items-center gap-1.5 bg-white border border-zinc-200 rounded p-1.5 text-[11px]">
        <span className="font-mono text-[10px] text-zinc-500 px-1.5">
          生产态切换:
        </span>
        {(
          [
            ['full', '满数据 + 溢出'],
            ['loading', '加载中'],
            ['empty', '空状态'],
            ['error', '异常态'],
          ] as const
        ).map(([key, lbl]) => (
          <button
            key={key}
            type="button"
            onClick={() => setViewState(key)}
            className={`px-2 py-1 rounded font-medium cursor-pointer transition-colors ${
              viewState === key
                ? 'bg-zinc-900 text-white'
                : 'bg-[#F5F4F0] text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {showMatrix && (
        <div className="grid grid-cols-4 gap-1 font-mono text-[10px]">
          <div className="px-1.5 py-1 rounded border border-green-300 bg-[#F0FDF4] text-[#166534] text-center">
            FULL ✓
          </div>
          <div
            className={`px-1.5 py-1 rounded border text-center ${
              p1
                ? 'border-green-300 bg-[#F0FDF4] text-[#166534]'
                : 'border-red-300 bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            LOAD {p1 ? '✓' : '×'}
          </div>
          <div
            className={`px-1.5 py-1 rounded border text-center ${
              p0
                ? 'border-green-300 bg-[#F0FDF4] text-[#166534]'
                : 'border-red-300 bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            EMPTY {p0 ? '✓' : '×'}
          </div>
          <div
            className={`px-1.5 py-1 rounded border text-center ${
              p0
                ? 'border-green-300 bg-[#F0FDF4] text-[#166534]'
                : 'border-red-300 bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            ERR {p0 ? '✓' : '×'}
          </div>
        </div>
      )}

      <div className="relative bg-white border border-zinc-200 rounded-md p-4">
        {showOverflow && (
          <div
            className={`pointer-events-none absolute top-0 bottom-0 right-0 w-0.5 z-20 ${
              p2 ? 'bg-[#15803D]' : 'bg-[#DC2626]'
            }`}
          >
            <span
              className={`absolute -top-5 right-0 font-mono text-[9px] text-white px-1 rounded-sm ${
                p2 ? 'bg-[#15803D]' : 'bg-[#DC2626]'
              }`}
            >
              {p2 ? 'CLIPPED ✓' : 'OVERFLOW ×'}
            </span>
          </div>
        )}

        {viewState === 'loading' && (
          <div>
            {p1 ? (
              <div className="space-y-2.5 animate-pulse">
                <div className="h-4 w-1/3 bg-zinc-200 rounded" />
                <div className="h-10 bg-zinc-200/70 rounded" />
                <div className="h-10 bg-zinc-200/70 rounded" />
              </div>
            ) : (
              <div className="h-28 flex flex-col items-center justify-center text-xs text-zinc-500">
                <div className="w-5 h-5 border-2 border-zinc-300 border-t-zinc-900 rounded-full animate-spin mb-2" />
                <span>Loading...</span>
                {showCls && (
                  <span className="font-mono text-[10px] text-[#DC2626] mt-1">
                    CLS 布局抖动: 0.28 (内容高度未对齐!)
                  </span>
                )}
              </div>
            )}
          </div>
        )}

        {viewState === 'empty' && (
          <div>
            {p0 ? (
              <div className="py-6 text-center">
                <div className="text-xs font-semibold text-zinc-900">
                  暂无待审批账单
                </div>
                <p className="text-[11px] text-zinc-500 mt-1">
                  你可以新建一条账单或重置当前筛选条件
                </p>
                <button
                  type="button"
                  onClick={() => setViewState('full')}
                  className="mt-3 px-3 py-1.5 bg-zinc-900 text-white text-[11px] rounded font-medium cursor-pointer"
                >
                  新建账单
                </button>
              </div>
            ) : (
              <div className="h-28 flex items-center justify-center text-xs text-zinc-500 border border-dashed border-zinc-300 rounded">
                No Data (无引导与操作出口的死胡同)
              </div>
            )}
          </div>
        )}

        {viewState === 'error' && (
          <div>
            {p0 ? (
              <div className="p-3 rounded bg-[#FEF2F2] border border-red-200 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-semibold text-[#991B1B]">
                    账单服务响应超时 (504)
                  </div>
                  <div className="text-[11px] text-[#991B1B] mt-0.5">
                    请检查网络连接后重试
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewState('full')}
                  className="px-2.5 py-1 bg-[#DC2626] text-white text-[11px] rounded font-medium shrink-0 cursor-pointer"
                >
                  立即重试
                </button>
              </div>
            ) : (
              <div className="h-28 flex items-center justify-center font-mono text-xs text-zinc-500">
                Uncaught TypeError: Cannot read properties of undefined
              </div>
            )}
          </div>
        )}

        {viewState === 'full' && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-200">
              <span className="text-xs font-semibold text-zinc-900 shrink-0">
                企业审计联系人
              </span>
              <span
                title={longEmail}
                className={`font-mono text-xs ${
                  p2
                    ? 'min-w-0 truncate text-zinc-700'
                    : 'whitespace-nowrap text-[#DC2626]'
                }`}
              >
                {longEmail}
              </span>
            </div>
            <p
              className={`text-xs text-zinc-600 leading-relaxed ${
                p2 ? 'line-clamp-2' : ''
              }`}
            >
              备注：客户财务部要求季度账单结算前 7 个工作日抄送东京审计邮箱，并附上完整 SOC2 合规声明与分部门消耗明细，如遇法定节假日则顺延至下一个工作日处理完毕。
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
