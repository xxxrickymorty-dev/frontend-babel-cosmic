import { SandboxProps } from './Floor1Sandboxes';

/** 7F-A · 削减 Chartjunk 与灰底单色前注意 */
export function Sandbox7FA({ p0, p1, p2, xrayId }: SandboxProps) {
  const showDataInk = xrayId === '7F-A-P0';
  const showPreattentive = xrayId === '7F-A-P1';
  const showBaseline = xrayId === '7F-A-P2';

  const days = [
    { d: 'Mon', v: 124, c: '#3B82F6' },
    { d: 'Tue', v: 138, c: '#10B981' },
    { d: 'Wed', v: 118, c: '#A855F7' },
    { d: 'Thu', v: 268, c: '#EC4899', an: true },
    { d: 'Fri', v: 146, c: '#EAB308' },
    { d: 'Sat', v: 131, c: '#06B6D4' },
    { d: 'Sun', v: 129, c: '#6366F1' },
  ];

  const minVal = p2 ? 0 : 100;
  const maxVal = p2 ? 300 : 280;

  return (
    <div className="relative w-full max-w-md space-y-3">
      {showPreattentive && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border flex items-center justify-between ${
            p1
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>前注意弹出视觉捕获耗时</span>
          <span className="font-bold">
            {p1 ? '200ms 锁定单色异常 ✓' : '2,300ms 彩虹串行搜索 ×'}
          </span>
        </div>
      )}

      <div
        className={`bg-white p-4 ${
          p0
            ? 'border border-zinc-200 rounded-md'
            : 'border-4 border-zinc-900 rounded shadow-lg'
        }`}
      >
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-bold text-zinc-900">
            7 日 API 网关 p95 延迟 (ms)
          </span>
          {showDataInk && (
            <span
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                p0
                  ? 'bg-[#F0FDF4] text-[#166534]'
                  : 'bg-[#FEF2F2] text-[#991B1B]'
              }`}
            >
              Data-Ink: {p0 ? '86%' : '32%'}
            </span>
          )}
        </div>

        <div
          className={`relative px-2 pt-5 pb-1 flex items-end gap-1.5 ${
            !p0
              ? `bg-zinc-100 border-2 border-zinc-800 ${
                  showDataInk ? 'xray-hatch' : ''
                }`
              : 'border-b border-zinc-300'
          }`}
        >
          {p2 && (
            <div
              className="pointer-events-none absolute left-2 right-2 border-t border-dashed border-zinc-400 flex justify-end"
              style={{
                bottom: `${Math.round(((200 - minVal) / (maxVal - minVal)) * 116) + 20}px`,
              }}
            >
              <span className="font-mono text-[9px] text-zinc-500 -mt-3.5 bg-white/80 px-1">
                SLA 200ms
              </span>
            </div>
          )}

          {days.map((it) => {
            const norm = Math.max(0.04, (it.v - minVal) / (maxVal - minVal));
            const h = Math.round(norm * 116);
            const bg = p1 ? (it.an ? '#DC2626' : '#D4D4D8') : it.c;

            return (
              <div
                key={it.d}
                className="flex-1 flex flex-col items-center justify-end h-36 relative"
              >
                {p0 && (
                  <span
                    className={`font-mono text-[10px] mb-1 ${
                      it.an
                        ? 'font-bold text-[#DC2626]'
                        : 'text-zinc-500'
                    }`}
                  >
                    {it.v}
                  </span>
                )}
                <div
                  style={{ height: `${h}px`, backgroundColor: bg }}
                  className={`w-6 rounded-t ${
                    !p0 ? 'shadow-[3px_3px_0_rgba(24,24,27,0.25)]' : ''
                  }`}
                />
                <span className="font-mono text-[10px] mt-1 text-zinc-500">
                  {it.d}
                </span>
              </div>
            );
          })}
        </div>

        {!p0 && (
          <div className="mt-2.5 p-1.5 bg-zinc-100 border border-zinc-300 rounded flex justify-between text-[9px] font-mono text-zinc-600">
            {days.map((it) => (
              <span key={it.d} className="flex items-center gap-1">
                <span
                  className="w-2 h-2 rounded-full inline-block"
                  style={{ backgroundColor: it.c }}
                />
                {it.d}
              </span>
            ))}
          </div>
        )}

        <div className="mt-2 flex items-center justify-between font-mono text-[10px]">
          <span
            className={
              showBaseline
                ? p2
                  ? 'text-[#15803D] font-bold'
                  : 'text-[#DC2626] font-bold'
                : 'text-zinc-500'
            }
          >
            Y-Axis Baseline: {p2 ? '0ms (诚实比例)' : '100ms (截断夸大落差!)'}
          </span>
        </div>
      </div>
    </div>
  );
}

/** 7F-B · KPI 收敛、对比语境与 Tabular Nums */
export function Sandbox7FB({ p0, p1, p2, xrayId }: SandboxProps) {
  const showTabular = xrayId === '7F-B-P0';
  const showContext = xrayId === '7F-B-P1';
  const showRound = xrayId === '7F-B-P2';

  const kpis = p0
    ? [
        { k: '月度经常性收入', v: '$128.4k', d: '+14.2%', t: '目标 $120k' },
        { k: '可用性 SLA', v: p2 ? '99.9%' : '99.9418%', d: '+0.04%', t: '目标 99.9%' },
        { k: '活跃工作区', v: '1,482', d: '+86', t: '环比 30d' },
        { k: 'p95 延迟', v: p2 ? '96ms' : '96.3821ms', d: '-18ms', t: '目标 <120ms' },
      ]
    : [
        { k: 'MRR', v: '$128,412.48', d: '+14.2%', t: '' },
        { k: 'SLA', v: '99.9418%', d: '+0.04%', t: '' },
        { k: 'Workspaces', v: '1,482', d: '+86', t: '' },
        { k: 'p95', v: '96.3821ms', d: '-18ms', t: '' },
        { k: 'Clicks', v: '94,210', d: '+2%', t: '' },
        { k: 'Bounce', v: '31.42%', d: '-1%', t: '' },
        { k: 'Tokens', v: '4.81M', d: '+19%', t: '' },
        { k: 'Cache Hit', v: '88.12%', d: '+3%', t: '' },
      ];

  const tableRows = [
    { plan: 'Acme Enterprise', amt: p2 ? '$1,111.5' : '$1,111.5019', delta: '+14.2%' },
    { plan: 'Indie Starter', amt: p2 ? '$98.0' : '$98.0042', delta: '+2.4%' },
    { plan: 'Global Corp Plan', amt: p2 ? '$48,880.3' : '$48,880.2511', delta: '+8.6%' },
  ];

  return (
    <div className="relative w-full max-w-lg space-y-3">
      {p0 ? (
        <div className="bg-white border border-zinc-200 rounded-md grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-zinc-200">
          {kpis.map((it) => (
            <div key={it.k} className="p-3">
              <div className="text-[11px] text-zinc-500 truncate">{it.k}</div>
              <div className="text-base font-bold text-zinc-900 font-mono tabular-nums mt-0.5">
                {it.v}
              </div>
              {p1 ? (
                <div className="mt-1 flex items-center justify-between font-mono text-[10px]">
                  <span className="text-[#15803D] font-semibold">{it.d}</span>
                  <span className="text-zinc-500">{it.t}</span>
                </div>
              ) : (
                showContext && (
                  <div className="mt-1 font-mono text-[10px] text-[#DC2626]">
                    缺少目标与周期锚点
                  </div>
                )
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-4 gap-1.5">
          {kpis.map((it, idx) => (
            <div
              key={it.k}
              className="p-2 rounded-lg text-white shadow bg-gradient-to-br from-indigo-600 to-purple-600"
            >
              <div className="text-[9px] text-purple-100 truncate">
                #{idx + 1} {it.k}
              </div>
              <div className="text-xs font-serif font-bold mt-0.5 truncate">
                {it.v}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="relative bg-white border border-zinc-200 rounded-md overflow-hidden">
        {(showTabular || showRound) && (
          <div
            className={`pointer-events-none absolute top-0 bottom-0 right-[118px] w-px z-10 ${
              p0 && p2 ? 'bg-[#15803D]' : 'bg-[#DC2626]'
            }`}
          >
            <span
              className={`absolute top-1 -left-16 font-mono text-[9px] text-white px-1 rounded-sm ${
                p0 && p2 ? 'bg-[#15803D]' : 'bg-[#DC2626]'
              }`}
            >
              {p0 && p2 ? 'DECIMAL ALIGNED' : 'MISALIGNED'}
            </span>
          </div>
        )}

        <table className="w-full text-xs">
          <thead className="bg-[#F5F4F0] border-b border-zinc-200 text-zinc-500">
            <tr>
              <th className="text-left px-3 py-2 font-medium">客户计划</th>
              <th
                className={`${
                  p2 ? 'text-right' : 'text-left'
                } px-3 py-2 font-medium`}
              >
                月结金额
              </th>
              <th className="text-right px-3 py-2 font-medium">环比</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zinc-200">
            {tableRows.map((r) => (
              <tr key={r.plan}>
                <td className="px-3 py-2 text-zinc-800">{r.plan}</td>
                <td
                  className={`px-3 py-2 font-semibold text-zinc-900 ${
                    p2
                      ? 'text-right font-mono tabular-nums'
                      : 'text-left font-serif'
                  }`}
                >
                  {r.amt}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-[11px] text-[#15803D]">
                  {r.delta}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** 7F-C · 零基线诚实与破除二维面积失真 */
export function Sandbox7FC({ p0, p1, p2, xrayId }: SandboxProps) {
  const showZero = xrayId === '7F-C-P0';
  const showWidth = xrayId === '7F-C-P1';
  const showRadial = xrayId === '7F-C-P2';

  const compareData = [
    { label: 'Q1', val: 100, w: p1 ? 28 : 18 },
    { label: 'Q2', val: 112, w: p1 ? 28 : 26 },
    { label: 'Q3', val: 120, w: p1 ? 28 : 42 },
  ];
  const minBase = p0 ? 0 : 95;
  const maxTop = 130;

  const mixData = [
    { name: 'SaaS 订阅', pct: 46 },
    { name: '用量计费', pct: 31 },
    { name: '企业支持', pct: 23 },
  ];

  return (
    <div className="relative w-full max-w-md space-y-3">
      <div className="bg-white border border-zinc-200 rounded-md p-4 space-y-4">
        {/* P0 & P1: Zero-baseline + Uniform Width Bar Chart */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-zinc-900">
              季度营收增长诚实检验 (万 USD)
            </span>
            {(showZero || showWidth) && (
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                  p0 && p1
                    ? 'bg-[#F0FDF4] text-[#166534]'
                    : 'bg-[#FEF2F2] text-[#991B1B]'
                }`}
              >
                {showZero
                  ? p0
                    ? '0 基线诚实 ✓'
                    : '95 起跳放大 5× ×'
                  : p1
                  ? '等宽矩形条 ✓'
                  : '变宽面积平方失真 ×'}
              </span>
            )}
          </div>

          <div className="flex items-end justify-around h-28 border-b border-zinc-300 px-6 pt-4">
            {compareData.map((d) => {
              const h = Math.round(((d.val - minBase) / (maxTop - minBase)) * 84);
              return (
                <div key={d.label} className="flex flex-col items-center justify-end h-full">
                  <span className="font-mono text-[10px] text-zinc-700 mb-1">
                    {d.val}
                  </span>
                  <div
                    style={{ height: `${h}px`, width: `${d.w}px` }}
                    className={`rounded-t ${
                      d.label === 'Q3' ? 'bg-zinc-900' : 'bg-zinc-400'
                    }`}
                  />
                  <span className="font-mono text-[10px] text-zinc-500 mt-1">
                    {d.label}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="mt-1 font-mono text-[10px] text-zinc-500">
            Baseline: {minBase} ({p0 ? '真实比例 +20%' : '视觉误导暴涨 500%'})
          </div>
        </div>

        {/* P2: Linear Horizontal Bars vs 3D Pie / Concentric Rings */}
        <div className="pt-3 border-t border-zinc-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-zinc-900">
              收入构成占比
            </span>
            {showRadial && (
              <span
                className={`font-mono text-[10px] ${
                  p2 ? 'text-[#15803D] font-bold' : 'text-[#DC2626] font-bold'
                }`}
              >
                {p2 ? '水平条形图精确对比 ✓' : '环形/透视面积误导 ×'}
              </span>
            )}
          </div>

          {p2 ? (
            <div className="space-y-2">
              {mixData.map((m) => (
                <div key={m.name} className="flex items-center gap-2 text-xs">
                  <span className="w-16 text-zinc-600 shrink-0">{m.name}</span>
                  <div className="flex-1 h-3 bg-[#F5F4F0] rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-zinc-900"
                      style={{ width: `${m.pct}%` }}
                    />
                  </div>
                  <span className="w-10 text-right font-mono tabular-nums font-semibold text-zinc-900">
                    {m.pct}%
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <div className="flex items-center justify-center gap-5 py-2">
              <svg width="84" height="60" viewBox="0 0 84 60">
                <ellipse cx="42" cy="36" rx="34" ry="18" fill="#52525B" />
                <ellipse cx="42" cy="28" rx="34" ry="18" fill="#A1A1AA" />
                <path d="M42,28 L42,10 A34,18 0 0,1 76,28 Z" fill="#18181B" />
              </svg>
              <div className="text-[11px] font-mono text-[#DC2626]">
                3D 倾斜透视饼图：前景扇区被人为拉大
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
