import { useState } from 'react';
import { SandboxProps } from './Floor1Sandboxes';

/** 6F-A · 泰斯勒复杂性守恒与波斯泰尔输入宽容 */
export function Sandbox6FA({ p0, p1, p2, xrayId }: SandboxProps) {
  const [phoneRaw, setPhoneRaw] = useState('138-0013 8000');
  const [envChoice, setEnvChoice] = useState<'prod' | 'staging' | 'dev'>('prod');

  const showTesler = xrayId === '6F-A-P0';
  const showPostel = xrayId === '6F-A-P1';
  const showConstrain = xrayId === '6F-A-P2';

  const normalizedPhone = phoneRaw.replace(/\D/g, '').replace(/^(\d{3})(\d{4})(\d{4})$/, '$1 $2 $3');
  const hasSpacesOrDashes = /[\s-]/.test(phoneRaw);

  return (
    <div className="relative w-full max-w-md sm:mr-20 space-y-3">
      {showTesler && (
        <div
          className={`hidden sm:block absolute top-10 -right-24 w-20 font-mono text-[10px] pl-2 border-l-2 ${
            p0
              ? 'border-[#15803D] text-[#15803D]'
              : 'border-[#DC2626] text-[#DC2626]'
          }`}
        >
          <div className="font-bold">{p0 ? '1 步直达' : '6 项手填!'}</div>
          <div className="text-[9px] mt-0.5">
            {p0 ? '系统吸收复杂度' : '甩锅用户'}
          </div>
        </div>
      )}

      <div className="bg-white border border-zinc-200 rounded-md p-5 space-y-4">
        <div className="pb-2.5 border-b border-zinc-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-zinc-900">部署网关快速接入</h3>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              {p0 ? '系统自动推导区域、TLS 与健康检查' : '请手动配置全部 6 项底层参数'}
            </p>
          </div>
          <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#F5F4F0] text-zinc-700">
            {p0 ? '1 STEP' : '6 STEPS'}
          </span>
        </div>

        {/* P0: System absorbs complexity vs forcing 6 manual inputs */}
        {p0 ? (
          <div className="p-3 rounded bg-[#F5F4F0] flex items-center justify-between text-xs">
            <span className="text-zinc-700">自动探测最优集群</span>
            <span className="font-mono font-semibold text-zinc-900">
              ap-east-1 · TLS 1.3 · HTTP/3
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            {[
              'CIDR 子网掩码',
              'DNS 记录权重',
              'TLS 密码套件',
              '连接池上限',
              '熔断半开阈值',
              '心跳探针间隔',
            ].map((f) => (
              <div
                key={f}
                className="px-2.5 py-1.5 rounded border border-dashed border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]"
              >
                {f}: 必填
              </div>
            ))}
          </div>
        )}

        {/* P1: Postel's Law tolerant input */}
        <div className="space-y-1.5">
          <label className="block text-[11px] font-semibold text-zinc-800">
            值班告警手机号（尝试带横杠或空格输入）
          </label>
          <input
            type="text"
            value={phoneRaw}
            onChange={(e) => setPhoneRaw(e.target.value)}
            className={`w-full px-2.5 py-1.5 rounded border text-xs font-mono bg-white ${
              !p1 && hasSpacesOrDashes
                ? 'border-[#DC2626] text-[#991B1B]'
                : 'border-zinc-300 text-zinc-900'
            }`}
          />
          {p1 ? (
            <div
              className={`text-[11px] font-mono ${
                showPostel ? 'text-[#15803D] font-semibold' : 'text-zinc-600'
              }`}
            >
              ✓ 自动清洗归一化输出: +86 {normalizedPhone || phoneRaw}
            </div>
          ) : (
            hasSpacesOrDashes && (
              <div className="text-[11px] font-mono text-[#DC2626]">
                × 格式错误：严禁包含空格或短横杠 “-”！
              </div>
            )
          )}
        </div>

        {/* P2: Constrained Segmented Control vs free-text enum */}
        <div className="space-y-1.5 pt-2 border-t border-zinc-200">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-zinc-800">
              目标运行环境
            </span>
            {showConstrain && (
              <span
                className={`font-mono text-[10px] ${
                  p2 ? 'text-[#15803D] font-bold' : 'text-[#DC2626] font-bold'
                }`}
              >
                {p2 ? '约束选择防错 ✓' : '自由盲填易拼错 ×'}
              </span>
            )}
          </div>
          {p2 ? (
            <div className="grid grid-cols-3 gap-1.5 text-xs">
              {(
                [
                  ['prod', '生产 Prod'],
                  ['staging', '预发 Staging'],
                  ['dev', '开发 Dev'],
                ] as const
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setEnvChoice(k)}
                  className={`py-1.5 rounded border font-medium cursor-pointer ${
                    envChoice === k
                      ? 'bg-zinc-900 text-white border-zinc-900'
                      : 'bg-[#F5F4F0] text-zinc-700 border-zinc-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          ) : (
            <input
              type="text"
              readOnly
              value="prodcution (手误拼错)"
              className="w-full px-2.5 py-1.5 rounded border border-[#DC2626] text-xs font-mono text-[#991B1B] bg-[#FEF2F2]"
            />
          )}
        </div>
      </div>
    </div>
  );
}

/** 6F-B · 主动用户悖论（零说明书沉浸引导） */
export function Sandbox6FB({ p0, p1, p2, xrayId }: SandboxProps) {
  const [tourOpen, setTourOpen] = useState(true);
  const [sampleLoaded, setSampleLoaded] = useState(false);

  const showTour = xrayId === '6F-B-P0';
  const showSample = xrayId === '6F-B-P1';
  const showKeys = xrayId === '6F-B-P2';

  return (
    <div className="relative w-full max-w-md space-y-3">
      {showTour && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border flex items-center justify-between ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>阻断式导览跳过率监测</span>
          <span className="font-bold">
            {p0 ? '直接进入工作画布 ✓' : '90% 用户秒关 5 步弹窗 ×'}
          </span>
        </div>
      )}

      <div className="relative bg-white border border-zinc-200 rounded-md p-5 space-y-4 min-h-[210px]">
        <div className="flex items-center justify-between pb-2.5 border-b border-zinc-200">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-zinc-900">SQL 查询工作台</span>
            {p2 && (
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded bg-[#F5F4F0] text-zinc-600 ${
                  showKeys ? 'ring-1 ring-[#15803D] text-[#166534] font-bold' : ''
                }`}
              >
                ⌘Enter 运行
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSampleLoaded(true)}
            className="px-2.5 py-1 rounded bg-zinc-900 text-white text-[11px] font-medium cursor-pointer"
          >
            {sampleLoaded ? '已加载示例 ✓' : '载入示例查询'}
          </button>
        </div>

        {/* Contextual non-blocking sample prompt */}
        {p1 && (
          <div
            className={`px-3 py-2 rounded bg-[#F5F4F0] text-xs flex items-center justify-between gap-2 ${
              showSample ? 'ring-1 ring-[#15803D]' : ''
            }`}
          >
            <span className="text-zinc-700">
              {sampleLoaded
                ? '已载入近 7 日慢查询模板，可直接运行检验。'
                : '初次使用？先点击“载入示例查询”跑通第一条分析。'}
            </span>
          </div>
        )}

        <div className="font-mono text-[11px] bg-[#18181B] text-zinc-100 p-3 rounded leading-relaxed">
          {sampleLoaded
            ? 'SELECT route, p95_ms FROM gateway_logs WHERE status >= 500 LIMIT 10;'
            : '-- 在此输入查询语句...'}
        </div>

        {/* P0 OFF: Blocking 5-step onboarding modal */}
        {!p0 && tourOpen && (
          <div className="absolute inset-0 bg-zinc-950/65 flex items-center justify-center p-4 rounded-md z-10">
            <div className="bg-white border border-zinc-200 rounded-md p-4 w-64 shadow-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-[#DC2626]">
                  步骤 1 / 5 · 欢迎导览
                </span>
                <button
                  type="button"
                  onClick={() => setTourOpen(false)}
                  className="text-[11px] text-zinc-500 cursor-pointer"
                >
                  跳过 ×
                </button>
              </div>
              <div className="text-xs font-bold text-zinc-900">
                这是我们的工具栏按钮！
              </div>
              <p className="text-[11px] text-zinc-600 leading-relaxed">
                请阅读这 5 页漫长说明书后再开始动手操作……
              </p>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setTourOpen(false)}
                  className="px-3 py-1 rounded bg-zinc-900 text-white text-[11px] cursor-pointer"
                >
                  下一步 (1/5)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** 6F-C · 系列位置、隔离效应与峰终定律 */
export function Sandbox6FC({ p0, p1, p2, xrayId }: SandboxProps) {
  const showSerial = xrayId === '6F-C-P0';
  const showRestorff = xrayId === '6F-C-P1';
  const showPeakEnd = xrayId === '6F-C-P2';

  const navItems = p0
    ? ['概览', '日志', '监控', '账单', '发布'] // Core items anchored first & last
    : ['辅助', '帮助', '概览', '发布', '关于'];

  return (
    <div className="relative w-full max-w-md space-y-3">
      {showSerial && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border flex items-center justify-between ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>系列位置首尾记忆曲线</span>
          <span className="font-bold">
            {p0 ? '首尾锚定 [概览] 与 [发布] ✓' : '核心动作埋在列表中间 ×'}
          </span>
        </div>
      )}

      <div className="bg-white border border-zinc-200 rounded-md p-4 space-y-4">
        {/* P0: Serial Position Nav */}
        <div className="flex items-center justify-between bg-[#F5F4F0] p-1.5 rounded text-[11px]">
          {navItems.map((item, idx) => {
            const isEdge = idx === 0 || idx === navItems.length - 1;
            const isCore = item === '概览' || item === '发布';
            return (
              <span
                key={item}
                className={`px-2.5 py-1 rounded font-medium ${
                  isCore
                    ? isEdge
                      ? 'bg-zinc-900 text-white'
                      : 'text-[#DC2626] font-bold'
                    : 'text-zinc-600'
                }`}
              >
                {item}
              </span>
            );
          })}
        </div>

        {/* P1: Von Restorff Isolation Effect */}
        <div className="grid grid-cols-3 gap-2 text-xs">
          {[
            { name: '基础版', price: '$19', rec: false },
            { name: '团队版', price: '$49', rec: true },
            { name: '企业版', price: '$149', rec: false },
          ].map((tier) => {
            const isolated = tier.rec && p1;
            const noisyAll = !p1;
            return (
              <div
                key={tier.name}
                className={`p-3 rounded transition-all ${
                  isolated
                    ? 'bg-white border-t-[3px] border-t-zinc-900 border border-zinc-900 shadow-[0_4px_12px_rgba(15,23,42,0.08)]'
                    : noisyAll
                    ? 'bg-gradient-to-b from-purple-50 to-pink-50 border-2 border-purple-400'
                    : 'bg-[#F5F4F0] border border-zinc-200'
                } ${
                  showRestorff && tier.rec
                    ? p1
                      ? 'ring-2 ring-[#15803D]'
                      : 'ring-2 ring-[#DC2626]'
                    : ''
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-zinc-900">{tier.name}</span>
                  {isolated && (
                    <span className="font-mono text-[9px] font-bold text-[#15803D]">
                      推荐
                    </span>
                  )}
                </div>
                <div className="font-mono text-base font-bold text-zinc-900 mt-1">
                  {tier.price}
                </div>
              </div>
            );
          })}
        </div>

        {/* P2: Goal Gradient + Peak-End Receipt */}
        <div
          className={`p-3 rounded flex items-center justify-between text-xs ${
            p2
              ? 'bg-[#F0FDF4] text-[#166534] border-l-[3px] border-l-[#15803D]'
              : 'bg-zinc-100 text-zinc-500'
          }`}
        >
          <div>
            <div className="font-semibold">
              {p2 ? '全部 3 项校验已达成 · 规则集已上线' : 'Done.'}
            </div>
            {showPeakEnd && (
              <div className="font-mono text-[10px] mt-0.5">
                {p2 ? '✓ 目标梯度 100% + 峰终仪式收尾' : '× 冷漠单调的文字收尾'}
              </div>
            )}
          </div>
          <span className="font-mono font-bold text-[11px]">
            {p2 ? '3 / 3 ✓' : 'OK'}
          </span>
        </div>
      </div>
    </div>
  );
}
