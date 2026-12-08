import { useState } from 'react';
import { SandboxProps } from './Floor1Sandboxes';

/** 3F-A · 消灭假遥测与呼吸绿点（Fake Telemetry） */
export function Sandbox3FA({ p0, p1, p2, xrayId }: SandboxProps) {
  const [degraded, setDegraded] = useState(false);

  const showStaticBadge = xrayId === '3F-A-P0';
  const showPulse = xrayId === '3F-A-P1';
  const showSemantic = xrayId === '3F-A-P2';

  return (
    <div className="relative w-full max-w-md sm:mr-20 space-y-3">
      {showStaticBadge && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border flex items-center justify-between ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>永真静态遥测标签审计</span>
          <span className="font-bold">
            {p0 ? '已剔除假 99.99% ONLINE ✓' : '硬编码 4 枚假在线徽章 ×'}
          </span>
        </div>
      )}

      {showPulse && (
        <div
          className={`hidden sm:block absolute top-14 -right-24 w-20 font-mono text-[10px] pl-2 border-l-2 ${
            p1
              ? 'border-[#15803D] text-[#15803D]'
              : 'border-[#DC2626] text-[#DC2626]'
          }`}
        >
          <div className="font-bold">{p1 ? '静默无闪烁' : 'animate-ping!'}</div>
          <div className="text-[9px] mt-0.5">{p1 ? '零伪雷达' : '持续抢注意力'}</div>
        </div>
      )}

      {/* Toggle actual degraded state to demonstrate P2 semantic convergence */}
      <div className="flex items-center justify-between bg-white border border-zinc-200 rounded px-3 py-2 text-[11px]">
        <span className="text-zinc-600">模拟真实网络状态（仅异常时点亮单点）:</span>
        <button
          type="button"
          onClick={() => setDegraded((v) => !v)}
          className={`font-mono text-[10px] px-2 py-0.5 rounded border cursor-pointer ${
            degraded
              ? 'bg-[#FEF2F2] border-[#DC2626] text-[#991B1B] font-bold'
              : 'bg-[#F5F4F0] border-zinc-300 text-zinc-700'
          }`}
        >
          {degraded ? '模拟故障中 (502)' : '一切正常 (静默态)'}
        </button>
      </div>

      <div className="bg-white border border-zinc-200 rounded-md p-5 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-zinc-200">
          <div>
            <h3 className="text-sm font-bold text-zinc-900">文档归档与导出控制台</h3>
            <p className="text-[11px] text-zinc-500 mt-0.5">最近同步于 14:20</p>
          </div>
          {!p0 && (
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[#166534] font-mono text-[10px] font-semibold">
                <span className="relative flex h-2 w-2">
                  {!p1 && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-500 opacity-75" />
                  )}
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-600" />
                </span>
                99.99% ONLINE
              </span>
            </div>
          )}
          {p0 && (degraded || !p2) && (
            <span
              className={`font-mono text-[10px] px-2 py-0.5 rounded flex items-center gap-1.5 ${
                degraded
                  ? 'bg-[#FEF2F2] text-[#991B1B] font-semibold'
                  : 'bg-[#F0FDF4] text-[#166534]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  degraded ? 'bg-[#DC2626]' : 'bg-[#15803D]'
                }`}
              />
              {degraded ? '导出服务中断 · 需重试' : '系统正常'}
            </span>
          )}
        </div>

        <div className="space-y-2 text-xs">
          {[
            { name: '工作区成员目录', desc: '共 42 名成员，上次编辑于今天' },
            { name: '季度财务凭证归档', desc: '2026 Q4 已锁定只读快照' },
          ].map((row) => (
            <div
              key={row.name}
              className="flex items-center justify-between px-3 py-2.5 rounded bg-[#F5F4F0]"
            >
              <div>
                <div className="font-medium text-zinc-900">{row.name}</div>
                <div className="text-[11px] text-zinc-500">{row.desc}</div>
              </div>
              {!p0 && (
                <span className="font-mono text-[10px] text-[#166534] bg-[#F0FDF4] px-2 py-0.5 rounded flex items-center gap-1">
                  {!p1 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                  LIVE
                </span>
              )}
              {p0 && (
                <span className="font-mono text-[10px] text-zinc-500">就绪</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {showSemantic && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border ${
            p2
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          {p2
            ? '✓ 正常态保持静默，异常色仅在故障时作为真信号出现'
            : '× 到处挂着绿灯“系统正常”，真正告警时已麻木'}
        </div>
      )}
    </div>
  );
}

/** 3F-B · 清理上下文泄漏文案（Context Leakage） */
export function Sandbox3FB({ p0, p1, p2, xrayId }: SandboxProps) {
  const showLeak = xrayId === '3F-B-P0';
  const showQueue = xrayId === '3F-B-P1';
  const showFiller = xrayId === '3F-B-P2';

  return (
    <div className="relative w-full max-w-md sm:mr-20 space-y-3">
      {showLeak && (
        <div
          className={`hidden sm:block absolute top-10 -right-24 w-20 font-mono text-[10px] pl-2 border-l-2 ${
            p0
              ? 'border-[#15803D] text-[#15803D]'
              : 'border-[#DC2626] text-[#DC2626]'
          }`}
        >
          <div className="font-bold">{p0 ? '术语零泄漏' : '内部栈自白!'}</div>
          <div className="text-[9px] mt-0.5">
            {p0 ? '面向用户语言' : '暴露 Redis/v2'}
          </div>
        </div>
      )}

      <div className="bg-white border border-zinc-200 rounded-md p-5 space-y-4">
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-zinc-200">
          <div>
            <h3 className="text-sm font-bold text-zinc-900">
              {p0 ? '合同文本智能校验' : 'NLP Pipeline v2.4 (React 18 + Redis)'}
            </h3>
            {!p2 && (
              <p className="text-[11px] text-[#DC2626] mt-0.5 font-mono">
                请点击下方“上传合同”按钮上传您的合同文件以开始智能分析。
              </p>
            )}
          </div>
          {!p0 && (
            <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#991B1B] shrink-0">
              BUILD #8421
            </span>
          )}
        </div>

        {/* Queue Status Translation */}
        <div
          className={`px-3 py-2.5 rounded text-xs flex items-center justify-between ${
            p1 ? 'bg-[#F5F4F0] text-zinc-800' : 'bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <div>
            <div className="font-semibold">
              {p1 ? '正在为您解析条款（约需 8 秒）' : 'Worker_Queue_03: PENDING_ACK (offset=4912)'}
            </div>
            {showQueue && (
              <div className="font-mono text-[10px] mt-0.5 opacity-80">
                {p1 ? '✓ 已转译为用户可感知的时间预期' : '× 暴露消息队列内部状态码'}
              </div>
            )}
          </div>
          <span className="font-mono text-[11px] font-semibold">
            {p1 ? '65%' : 'TTL=45s'}
          </span>
        </div>

        {/* Action + Zero Redundant Filler */}
        <div className="pt-2 border-t border-zinc-200 flex items-center justify-between gap-3">
          <div className="text-[11px] text-zinc-500">
            {p2 ? '支持 PDF / DOCX（最大 20MB）' : '点击按钮即可把文件发送到后端 API 接口处理'}
          </div>
          <button
            type="button"
            className="px-3.5 py-1.5 rounded bg-zinc-900 text-white text-xs font-medium shrink-0 cursor-pointer"
          >
            上传合同
          </button>
        </div>

        {showFiller && (
          <div
            className={`font-mono text-[10px] px-2 py-1 rounded ${
              p2
                ? 'bg-[#F0FDF4] text-[#166534]'
                : 'bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            {p2
              ? '✓ 仅保留文件格式与体积约束，零自说自话复读'
              : '× 按钮旁附带“点击按钮即可发送…”的冗余说明废话'}
          </div>
        )}
      </div>
    </div>
  );
}

/** 3F-C · 去表演型营销废话与伪硬核战术眉标 */
export function Sandbox3FC({ p0, p1, p2, xrayId }: SandboxProps) {
  const showEyebrow = xrayId === '3F-C-P0';
  const showBuzz = xrayId === '3F-C-P1';
  const showClean = xrayId === '3F-C-P2';

  return (
    <div className="relative w-full max-w-md space-y-3">
      {showEyebrow && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border flex items-center justify-between ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>装饰性战术眉标审计</span>
          <span className="font-bold">
            {p0 ? '已清理 // SYS_OPS 伪码 ✓' : '充斥无信息量赛博前缀 ×'}
          </span>
        </div>
      )}

      <div className="bg-white border border-zinc-200 rounded-md p-6 space-y-4">
        {!p0 && (
          <div className="font-mono text-[10px] text-[#DC2626] tracking-widest uppercase">
            // SYS_INIT · QUANTUM_WORKSPACE_PROTOCOL_V9
          </div>
        )}

        <div>
          <h3 className="text-lg font-bold tracking-tight text-zinc-900">
            {p1
              ? '登录你的团队账单工作台'
              : '以次世代 AI 超级引擎重塑企业财务范式'}
          </h3>
          <p className="text-xs text-zinc-600 mt-1.5 leading-relaxed">
            {p1
              ? '集中查看月度发票、设置用量上限并导出对账报表。'
              : '全维度赋能数字化转型，打造无与伦比的极速协同体验与颠覆式生产力闭环！'}
          </p>
        </div>

        {showBuzz && (
          <div
            className={`font-mono text-[10px] px-2 py-1 rounded ${
              p1
                ? 'bg-[#F0FDF4] text-[#166534]'
                : 'bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            {p1
              ? '✓ 具体动词 + 真实产物（发票 / 上限 / 报表）'
              : '× 空洞套话：赋能 / 重塑范式 / 颠覆式闭环'}
          </div>
        )}

        <div className="space-y-2.5 pt-2 border-t border-zinc-200">
          <div>
            <label className="block text-[11px] font-medium text-zinc-700 mb-1">
              工作邮箱
            </label>
            <input
              type="email"
              readOnly
              value="lin@acme-studio.com"
              className="w-full px-3 py-1.5 rounded border border-zinc-300 text-xs text-zinc-900 bg-[#FAF9F5]"
            />
          </div>
          <button
            type="button"
            className="w-full py-2 rounded bg-zinc-900 text-white text-xs font-medium cursor-pointer"
          >
            发送一次性登录码
          </button>
          {!p2 && (
            <div className="text-center font-mono text-[10px] text-zinc-400">
              POWERED BY NEURAL MESH · ZERO LATENCY · ENTERPRISE GRADE · ISO-99999
            </div>
          )}
        </div>
      </div>

      {showClean && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border ${
            p2
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          {p2
            ? '✓ 砍掉底部无意义的口号条，界面直达登录动作'
            : '× 登录框下方堆砌自夸口号，分散操作焦点'}
        </div>
      )}
    </div>
  );
}
