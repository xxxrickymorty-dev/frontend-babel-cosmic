import { SandboxProps } from './Floor1Sandboxes';

/** 4F-A · 印刷级微观纠错（引号 / 破折号 / 齐行白河） */
export function Sandbox4FA({ p0, p1, p2, xrayId }: SandboxProps) {
  const showRivers = xrayId === '4F-A-P0';
  const showUnderline = xrayId === '4F-A-P1';
  const showMicro = xrayId === '4F-A-P2';

  const bodyText = p2
    ? '设计总监在评审会上指出：“真正的版式秩序——不是堆砌修饰，而是让每 8px 空间与 1px 细线各司其职。”'
    : '设计总监在评审会上指出: "真正的版式秩序--不是堆砌修饰,而是让每8px空间与1px细线各司其职."';

  return (
    <div className="relative w-full max-w-md space-y-3">
      {showRivers && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border flex items-center justify-between ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>行内词间白河检测</span>
          <span className="font-bold">
            {p0 ? 'text-left 自然参差右边 ✓' : 'text-justify 撕裂词距白河 ×'}
          </span>
        </div>
      )}

      <div className="bg-white border border-zinc-200 rounded-md p-6 space-y-3">
        <div className="font-mono text-[10px] text-zinc-500 uppercase tracking-wider">
          EDITORIAL NOTE · PRINT CRAFT
        </div>
        <h3 className="text-base font-bold text-zinc-900">
          出版级排版校准记录
        </h3>

        <p
          className={`text-xs text-zinc-700 leading-relaxed max-w-prose ${
            p0 ? 'text-left' : 'text-justify'
          }`}
        >
          {bodyText} 在短行栏中，
          {p1 ? (
            <strong className="font-semibold text-zinc-900">
              关键术语应当使用加粗与高对比墨水强调
            </strong>
          ) : (
            <span
              className={`underline decoration-2 ${
                showUnderline ? 'decoration-[#DC2626]' : ''
              }`}
            >
              关键术语如果滥用下划线强调会让读者误以为是可点击链接
            </span>
          )}
          ，从而破坏阅读心流。
        </p>

        {showMicro && (
          <div
            className={`font-mono text-[10px] px-2.5 py-1.5 rounded ${
              p2
                ? 'bg-[#F0FDF4] text-[#166534]'
                : 'bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            {p2
              ? '✓ 中文弯引号 “ ” + 全角破折号 —— + 中西文混排留隙'
              : '× 直引号 "" + 双连字符 -- + 英文半角标点粘连'}
          </div>
        )}
      </div>
    </div>
  );
}

/** 4F-B · 高危破坏按钮降权与表单精修 */
export function Sandbox4FB({ p0, p1, p2, xrayId }: SandboxProps) {
  const showDestructive = xrayId === '4F-B-P0';
  const showLabels = xrayId === '4F-B-P1';
  const showSingleCol = xrayId === '4F-B-P2';

  return (
    <div className="relative w-full max-w-md sm:mr-20 space-y-3">
      {showSingleCol && (
        <div
          className={`hidden sm:block absolute top-14 -right-24 w-20 font-mono text-[10px] pl-2 border-l-2 ${
            p2
              ? 'border-[#15803D] text-[#15803D]'
              : 'border-[#DC2626] text-[#DC2626]'
          }`}
        >
          <div className="font-bold">{p2 ? '单列垂直扫读' : 'Z字形跳跃!'}</div>
          <div className="text-[9px] mt-0.5">{p2 ? '视线一条线' : '双栏混排'}</div>
        </div>
      )}

      <div className="bg-white border border-zinc-200 rounded-md p-5 space-y-4">
        <div className="pb-2.5 border-b border-zinc-200">
          <h3 className="text-sm font-bold text-zinc-900">工作区域名与项目设置</h3>
        </div>

        <div className={p2 ? 'space-y-3' : 'grid grid-cols-2 gap-3'}>
          <div>
            {p1 && (
              <label className="block text-[11px] font-semibold text-zinc-800 mb-1">
                项目名称
              </label>
            )}
            <input
              type="text"
              readOnly
              value={p1 ? 'frontend-babel-prod' : ''}
              placeholder={p1 ? '' : '请输入项目名称 *'}
              className="w-full px-2.5 py-1.5 rounded border border-zinc-300 text-xs text-zinc-900 bg-white"
            />
            {p1 && (
              <p className="text-[10px] text-zinc-500 mt-1">
                仅允许小写字母与连字符
              </p>
            )}
          </div>

          <div>
            {p1 && (
              <label className="block text-[11px] font-semibold text-zinc-800 mb-1">
                自定义域名
              </label>
            )}
            <input
              type="text"
              readOnly
              value={p1 ? 'babel.acme.io' : ''}
              placeholder={p1 ? '' : '输入自定义域名'}
              className="w-full px-2.5 py-1.5 rounded border border-zinc-300 text-xs text-zinc-900 bg-white"
            />
          </div>
        </div>

        {showLabels && (
          <div
            className={`font-mono text-[10px] px-2 py-1 rounded ${
              p1
                ? 'bg-[#F0FDF4] text-[#166534]'
                : 'bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            {p1
              ? '✓ 外部持久化 Label + 内联格式提示，聚焦不消失'
              : '× 仅靠 Placeholder 充当标签，输入即消失'}
          </div>
        )}

        <div className="pt-3 border-t border-zinc-200 flex items-center justify-between gap-2">
          <button
            type="button"
            className={`px-3 py-1.5 rounded text-xs font-medium cursor-pointer ${
              p0
                ? 'border border-zinc-300 text-[#991B1B] bg-white hover:bg-[#FEF2F2]'
                : 'bg-[#DC2626] text-white font-bold shadow'
            }`}
          >
            删除工作区
          </button>
          <button
            type="button"
            className="px-4 py-1.5 rounded bg-zinc-900 text-white text-xs font-semibold cursor-pointer"
          >
            保存更改
          </button>
        </div>

        {showDestructive && (
          <div
            className={`font-mono text-[10px] px-2 py-1 rounded ${
              p0
                ? 'bg-[#F0FDF4] text-[#166534]'
                : 'bg-[#FEF2F2] text-[#991B1B]'
            }`}
          >
            {p0
              ? '✓ 破坏性动作降权为素白细框 + 远离主保存 CTA'
              : '× 高饱和实心红按钮反客为主，诱导误触删除'}
          </div>
        )}
      </div>
    </div>
  );
}

/** 4F-C · 二阶“网红高级感 AI”反教条特训 */
export function Sandbox4FC({ p0, p1, p2, xrayId }: SandboxProps) {
  const showDomain = xrayId === '4F-C-P0';
  const showSignal = xrayId === '4F-C-P1';
  const showSystem = xrayId === '4F-C-P2';

  const rows = [
    { id: 'INV-2091', client: 'Northstar Logistics', amt: '$14,820.00', status: '已入账' },
    { id: 'INV-2092', client: 'Kestrel BioLabs', amt: '$6,400.00', status: '待核销' },
    { id: 'INV-2093', client: 'Helios Robotics', amt: '$22,150.00', status: '已入账' },
  ];

  return (
    <div className="relative w-full max-w-md space-y-3">
      {showDomain && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border flex items-center justify-between ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>领域适配审计</span>
          <span className="font-bold">
            {p0 ? '高可读白底对账表格 ✓' : '强套暗黑霓虹 Bento AI 模板 ×'}
          </span>
        </div>
      )}

      <div
        className={`p-4 transition-colors ${
          p0
            ? 'bg-white border border-zinc-200 rounded-md text-zinc-900'
            : 'bg-zinc-950 border border-purple-500/40 rounded-3xl text-zinc-100 shadow-2xl'
        }`}
      >
        <div className="flex items-center justify-between pb-3 mb-3 border-b border-current/15">
          <div>
            <div
              className={`text-sm font-bold ${
                p0 ? 'text-zinc-900 font-sans' : 'font-serif italic text-purple-200'
              }`}
            >
              企业应付账款核销台账
            </div>
            <div className="text-[11px] opacity-60">2026 年 12 月财务对账</div>
          </div>
          <span className="font-mono text-[11px] font-bold">$43,370.00</span>
        </div>

        <div className="divide-y divide-zinc-200/40">
          {rows.map((r) => (
            <div
              key={r.id}
              className={`py-2 flex items-center justify-between gap-2 text-xs ${
                p2 ? 'rounded-none' : 'px-2 my-1 rounded-2xl bg-white/5'
              }`}
            >
              <span className="font-mono text-[11px] opacity-70">{r.id}</span>
              <span className="flex-1 truncate font-medium">{r.client}</span>
              <span
                className={`font-mono tabular-nums font-semibold ${
                  p1 ? '' : 'blur-[0.4px] opacity-50'
                }`}
              >
                {r.amt}
              </span>
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 ${
                  p2 ? 'rounded-sm' : 'rounded-full'
                } ${
                  p0
                    ? r.status === '已入账'
                      ? 'bg-[#F0FDF4] text-[#166534]'
                      : 'bg-[#F5F4F0] text-zinc-700'
                    : 'bg-purple-500/20 text-purple-200'
                }`}
              >
                {r.status}
              </span>
            </div>
          ))}
        </div>
      </div>

      {(showSignal || showSystem) && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border ${
            (showSignal ? p1 : p2)
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          {showSignal
            ? p1
              ? '✓ 金额与状态信号清晰优先，不为极简而藏数字'
              : '× 盲目弱化金额字重，财务核对费力'
            : p2
            ? '✓ 行高、圆角与语义徽标全表统一'
            : '× 行内混合胶囊圆角与暗黑发光浮层'}
        </div>
      )}
    </div>
  );
}
