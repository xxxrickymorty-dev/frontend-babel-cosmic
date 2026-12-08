import { useState } from 'react';
import { SandboxProps } from './Floor1Sandboxes';

/** 8F-A · 洞察前置标题与 Bullet / Sparkline */
export function Sandbox8FA({ p0, p1, p2, xrayId }: SandboxProps) {
  const showTitle = xrayId === '8F-A-P0';
  const showBullet = xrayId === '8F-A-P1';
  const showCallout = xrayId === '8F-A-P2';

  const bulletMetrics = [
    { label: 'Q3 签约转化', actual: 84, target: 75, spark: '2,16 14,14 26,15 38,9 50,6 62,4' },
    { label: '续费留存率', actual: 91, target: 88, spark: '2,10 14,9 26,11 38,8 50,7 62,5' },
    { label: '工单首响率', actual: 62, target: 80, spark: '2,7 14,8 26,12 38,14 50,15 62,16', warn: true },
  ];

  return (
    <div className="relative w-full max-w-md space-y-3">
      {showTitle && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border flex items-center justify-between ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>F-Pattern 第一落眼点叙事效率</span>
          <span className="font-bold">
            {p0 ? '3 秒直达结论 ✓' : '无信息量中性标题 ×'}
          </span>
        </div>
      )}

      <div className="bg-white border border-zinc-200 rounded-md p-4 space-y-4">
        <div className="pb-3 border-b border-zinc-200">
          {p0 ? (
            <>
              <h3 className="text-sm font-bold text-zinc-900">
                Q3 签约与留存超目标，但工单首响率跌破 80% 警戒线
              </h3>
              <p className="font-mono text-[11px] text-zinc-500 mt-1">
                口径：2026 Q3 全量企业工作区 · 周度采样
              </p>
            </>
          ) : (
            <h3 className="text-sm font-semibold text-zinc-700">
              2026 Q3 业务核心指标统计汇总表
            </h3>
          )}
        </div>

        {p1 ? (
          <div className="space-y-3">
            {bulletMetrics.map((m) => (
              <div key={m.label} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-800">{m.label}</span>
                  <div className="flex items-center gap-3">
                    <svg
                      width="64"
                      height="20"
                      viewBox="0 0 64 20"
                      className="overflow-visible"
                    >
                      <polyline
                        fill="none"
                        stroke={m.warn ? '#DC2626' : '#18181B'}
                        strokeWidth="1.5"
                        points={m.spark}
                      />
                    </svg>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        m.warn ? 'text-[#DC2626]' : 'text-zinc-900'
                      }`}
                    >
                      {m.actual}%
                    </span>
                  </div>
                </div>
                <div className="relative h-4 bg-zinc-100 rounded-sm overflow-hidden flex">
                  <div className="w-[50%] h-full bg-zinc-200/80" />
                  <div className="w-[30%] h-full bg-zinc-200/40" />
                  <div
                    className={`absolute top-1 bottom-1 left-0 ${
                      m.warn ? 'bg-[#DC2626]' : 'bg-zinc-900'
                    }`}
                    style={{ width: `${m.actual}%` }}
                  />
                  <div
                    className="absolute top-0 bottom-0 w-0.5 bg-zinc-950"
                    style={{ left: `${m.target}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex flex-col items-center py-2">
            <svg width="180" height="100" viewBox="0 0 180 100">
              <path
                d="M 20 88 A 70 70 0 0 1 160 88"
                fill="none"
                stroke="#E4E4E7"
                strokeWidth="16"
                strokeLinecap="round"
              />
              <path
                d="M 20 88 A 70 70 0 0 1 132 36"
                fill="none"
                stroke="#7C3AED"
                strokeWidth="16"
                strokeLinecap="round"
              />
              <text
                x="90"
                y="82"
                textAnchor="middle"
                className="font-mono text-sm font-bold fill-zinc-900"
              >
                84%
              </text>
            </svg>
            <div className="font-mono text-[10px] text-zinc-500">
              巨大半圆仪表盘仅承载单一数字 (低密度!)
            </div>
          </div>
        )}

        {p2 ? (
          <div className="pt-2 border-t border-zinc-200 flex items-center gap-2 text-[11px]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#DC2626] shrink-0" />
            <span className="text-zinc-700">
              <strong className="text-zinc-900">拐点归因：</strong>W34 亚太节点扩容延迟导致工单首响率下滑 18%。
            </span>
          </div>
        ) : (
          showCallout && (
            <div className="pt-2 border-t border-zinc-200 font-mono text-[10px] text-[#DC2626]">
              × 缺少拐点归因注释，团队无法定位工单下降原因
            </div>
          )
        )}
      </div>

      {showBullet && (
        <div
          className={`font-mono text-[10px] ${
            p1 ? 'text-[#15803D]' : 'text-[#DC2626]'
          }`}
        >
          {p1
            ? '✓ Bullet + Sparkline 以 1/4 面积同步呈现实际值、目标线与 6 周趋势'
            : '× Gauge 圆弧占屏巨大且缺乏历史趋势与定性区间'}
        </div>
      )}
    </div>
  );
}

/** 8F-B · 破除数据碎片化（同屏并置与 Small Multiples） */
export function Sandbox8FB({ p0, p1, p2, xrayId }: SandboxProps) {
  const [tab, setTab] = useState(0);
  const showJux = xrayId === '8F-B-P0';
  const showScale = xrayId === '8F-B-P1';
  const showAlign = xrayId === '8F-B-P2';

  const regions = [
    { name: '亚太 AP', vals: [42, 58, 65, 92], peak: 92, selfMax: 100 },
    { name: '北美 US', vals: [28, 31, 34, 38], peak: 38, selfMax: 40 },
    { name: '欧洲 EU', vals: [18, 21, 24, 29], peak: 29, selfMax: 30 },
    { name: '南美 SA', vals: [8, 11, 14, 15], peak: 15, selfMax: 20 },
  ];

  const sharedMax = 100;

  return (
    <div className="relative w-full max-w-md space-y-3">
      {showJux && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border flex items-center justify-between ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>跨区域记忆负担监测</span>
          <span className="font-bold">
            {p0 ? '四区同屏 Small Multiples ✓' : 'Tab 切换迫使人脑背数字 ×'}
          </span>
        </div>
      )}

      <div className="bg-white border border-zinc-200 rounded-md p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-bold text-zinc-900">
            全球区域算力吞吐 (req/s)
          </span>
          {showScale && (
            <span
              className={`font-mono text-[10px] ${
                p1 ? 'text-[#15803D] font-bold' : 'text-[#DC2626] font-bold'
              }`}
            >
              {p1 ? '统一 Y 轴 0–100 ✓' : '各自缩放 Y 轴误导 ×'}
            </span>
          )}
        </div>

        {p0 ? (
          <div className={p2 ? 'space-y-2' : 'grid grid-cols-2 gap-2.5'}>
            {regions.map((reg) => {
              const denom = p1 ? sharedMax : reg.selfMax;
              return (
                <div
                  key={reg.name}
                  className="p-2.5 rounded bg-[#F5F4F0] flex items-center justify-between gap-3"
                >
                  <div className="w-16 shrink-0">
                    <div className="text-xs font-semibold text-zinc-900">
                      {reg.name}
                    </div>
                    <div className="font-mono text-[10px] text-zinc-500">
                      Ymax={denom}
                    </div>
                  </div>
                  <div className="flex-1 flex items-end gap-1.5 h-8">
                    {reg.vals.map((v, idx) => (
                      <div
                        key={idx}
                        style={{ height: `${Math.max(4, Math.round((v / denom) * 32))}px` }}
                        className="flex-1 bg-zinc-900 rounded-t-[1px]"
                      />
                    ))}
                  </div>
                  <span className="w-10 text-right font-mono text-xs font-bold text-zinc-900 tabular-nums">
                    {reg.peak}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex gap-1 bg-[#F5F4F0] p-1 rounded text-[11px]">
              {regions.map((r, i) => (
                <button
                  key={r.name}
                  type="button"
                  onClick={() => setTab(i)}
                  className={`flex-1 py-1 rounded cursor-pointer font-medium ${
                    tab === i ? 'bg-zinc-900 text-white' : 'text-zinc-600'
                  }`}
                >
                  {r.name}
                </button>
              ))}
            </div>
            <div className="p-4 rounded bg-[#F5F4F0] flex items-end justify-around h-24">
              {regions[tab].vals.map((v, i) => (
                <div
                  key={i}
                  style={{ height: `${Math.round((v / regions[tab].selfMax) * 64)}px` }}
                  className="w-7 bg-zinc-900 rounded-t"
                />
              ))}
            </div>
          </div>
        )}

        {showAlign && (
          <div
            className={`font-mono text-[10px] ${
              p2 ? 'text-[#15803D]' : 'text-[#DC2626]'
            }`}
          >
            {p2
              ? '✓ 上下垂直堆叠对齐，一眼扫清四区时序同频起伏'
              : '× 四图二×二并排，时间横轴无法上下垂直校准'}
          </div>
        )}
      </div>
    </div>
  );
}

/** 8F-C · 堆叠柱基线排序与异常拐点归因 */
export function Sandbox8FC({ p0, p1, p2, xrayId }: SandboxProps) {
  const [windowSpan, setWindowSpan] = useState<'7D' | '30D' | '90D'>('30D');

  const showBase = xrayId === '8F-C-P0';
  const showSpike = xrayId === '8F-C-P1';
  const showGran = xrayId === '8F-C-P2';

  const bars = [
    { d: 'W1', core: 34, other: 26 },
    { d: 'W2', core: 38, other: 28 },
    { d: 'W3', core: 58, other: 22, spike: true },
    { d: 'W4', core: 42, other: 24 },
  ];

  return (
    <div className="relative w-full max-w-md space-y-3">
      <div className="bg-white border border-zinc-200 rounded-md p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-zinc-900">
              付费核心用户 vs 免费流量构成
            </h3>
            {showBase && (
              <div
                className={`font-mono text-[10px] mt-0.5 ${
                  p0 ? 'text-[#15803D]' : 'text-[#DC2626]'
                }`}
              >
                {p0
                  ? '✓ 核心“付费”贴齐 0 基线，变化一目了然'
                  : '× 核心系列悬浮在“其他”上方，基线起伏无法对比'}
              </div>
            )}
          </div>

          {p2 && (
            <div
              className={`flex gap-1 bg-[#F5F4F0] p-0.5 rounded font-mono text-[10px] ${
                showGran ? 'ring-1 ring-[#15803D]' : ''
              }`}
            >
              {(['7D', '30D', '90D'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWindowSpan(w)}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    windowSpan === w ? 'bg-zinc-900 text-white' : 'text-zinc-600'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-end justify-around h-32 border-b border-zinc-300 px-4 pt-4">
          {bars.map((b) => {
            const topSeg = p0 ? b.other : b.core;
            const botSeg = p0 ? b.core : b.other;
            const topColor = p0 ? 'bg-zinc-300' : 'bg-zinc-900';
            const botColor = p0 ? 'bg-zinc-900' : 'bg-zinc-300';
            return (
              <div key={b.d} className="flex flex-col items-center">
                {b.spike && p1 && (
                  <span className="font-mono text-[9px] text-[#DC2626] font-bold mb-0.5">
                    +52% ↑
                  </span>
                )}
                <div className="w-8 flex flex-col">
                  <div style={{ height: `${topSeg}px` }} className={`${topColor} rounded-t-sm`} />
                  <div style={{ height: `${botSeg}px` }} className={botColor} />
                </div>
                <span className="font-mono text-[10px] text-zinc-500 mt-1">
                  {b.d}
                </span>
              </div>
            );
          })}
        </div>

        {p1 ? (
          <div
            className={`px-3 py-2 rounded bg-[#F5F4F0] text-[11px] text-zinc-700 border-l-[3px] border-l-[#DC2626] ${
              showSpike ? 'ring-1 ring-[#15803D]' : ''
            }`}
          >
            <strong className="text-zinc-900">W3 峰值归因（{windowSpan}）：</strong>
            企业年度续约批处理集中触发，核心付费请求抬升 52%。
          </div>
        ) : (
          showSpike && (
            <div className="font-mono text-[10px] text-[#DC2626]">
              × 异常尖峰旁无单句归因，读者只能猜测原因
            </div>
          )
        )}
      </div>
    </div>
  );
}
