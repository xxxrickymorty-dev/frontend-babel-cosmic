import { useEffect, useRef, useState } from 'react';
import { SandboxProps } from './Floor1Sandboxes';

/** 9F-A · 180ms 合成层微交互与临界阻尼弹簧 */
export function Sandbox9FA({ p0, p1, p2, xrayId }: SandboxProps) {
  const [expanded, setExpanded] = useState(false);

  const showPipeline = xrayId === '9F-A-P0';
  const showBezier = xrayId === '9F-A-P1';
  const showIdle = xrayId === '9F-A-P2';

  const durationMs = p1 ? '180ms' : '800ms';

  return (
    <div className="relative w-full max-w-sm space-y-3">
      {showPipeline && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border flex items-center justify-between ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>渲染管线通道</span>
          <span className="font-bold">
            {p0 ? 'Composite Only (60fps) ✓' : 'Layout + Paint 重排 ×'}
          </span>
        </div>
      )}

      <div
        className={`relative bg-white border border-zinc-200 rounded-md overflow-hidden ${
          p0 ? 'motion-safe-guard' : ''
        }`}
      >
        <div className="h-20 px-5 flex items-center justify-between border-b border-zinc-200 bg-[#F5F4F0]">
          <div>
            <div className="font-mono text-[10px] text-zinc-500">
              MOTION SPECIMEN · 01
            </div>
            <div className="text-sm font-bold text-zinc-900 mt-0.5">
              Design System Action Card
            </div>
          </div>
          <span
            className={`font-mono text-[10px] px-2 py-0.5 rounded ${
              p1
                ? 'bg-white border border-zinc-200 text-[#15803D] font-bold'
                : 'bg-[#DC2626] text-white'
            }`}
          >
            {durationMs}
          </span>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-zinc-600 leading-relaxed">
            点击按钮测试折叠面板与按压微反馈：克制的动效只在操作瞬间于合成层响应。
          </p>

          <div
            className="overflow-hidden bg-[#F5F4F0] rounded px-3 text-xs text-zinc-700"
            style={
              p0
                ? {
                    transform: expanded ? 'translateY(0)' : 'translateY(-4px)',
                    opacity: expanded ? 1 : 0.45,
                    paddingTop: '10px',
                    paddingBottom: '10px',
                    transition: `transform ${durationMs} cubic-bezier(0.22, 1, 0.36, 1), opacity ${durationMs} ease-out`,
                  }
                : {
                    height: expanded ? '56px' : '24px',
                    paddingTop: '6px',
                    transition: `height ${durationMs} linear`,
                  }
            }
          >
            {expanded
              ? '合成层面板已平滑展开 (transform + opacity)'
              : '面板已收起，等待交互触发'}
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className={`px-4 py-2 bg-zinc-900 text-white rounded text-xs font-medium cursor-pointer ${
                p2
                  ? 'active:scale-[0.98] transition-transform duration-150'
                  : 'animate-bounce'
              }`}
            >
              {expanded ? '收起预览' : '点击触发反馈'}
            </button>
            <span
              className={`font-mono text-[10px] ${
                p2 ? 'text-[#15803D]' : 'text-[#DC2626]'
              }`}
            >
              {showIdle || !p2
                ? p2
                  ? '零空闲循环 ✓'
                  : '空闲弹跳抢戏 ×'
                : 'READY'}
            </span>
          </div>
        </div>
      </div>

      {showBezier && (
        <div className="bg-white border border-zinc-200 rounded p-2.5 flex items-center justify-between gap-3 text-[10px] font-mono">
          <svg width="84" height="32" viewBox="0 0 84 32">
            <line x1="4" y1="28" x2="80" y2="28" stroke="#D4D4D8" />
            {p1 ? (
              <path
                d="M 4 28 C 20 4, 34 4, 80 4"
                fill="none"
                stroke="#15803D"
                strokeWidth="2"
              />
            ) : (
              <line
                x1="4"
                y1="28"
                x2="80"
                y2="4"
                stroke="#DC2626"
                strokeWidth="2"
              />
            )}
          </svg>
          <span className={p1 ? 'text-[#15803D]' : 'text-[#DC2626]'}>
            {p1 ? '180ms ease-out (快出慢停)' : '800ms linear (迟滞机械)'}
          </span>
        </div>
      )}
    </div>
  );
}

/** 9F-B · GLSL 造型函数、SDF 与低振幅宣纸微噪 */
export function Sandbox9FB({ p0, p1, p2, xrayId }: SandboxProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isVisible, setIsVisible] = useState(true);
  const [shaderMode, setShaderMode] = useState<'webgl' | '2d-fallback'>('webgl');

  const showUv = xrayId === '9F-B-P0';
  const showAmp = xrayId === '9F-B-P1';
  const showPerf = xrayId === '9F-B-P2';

  const propsRef = useRef({ p0, p1, p2 });
  propsRef.current = { p0, p1, p2 };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const obs = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = propsRef.current.p2 ? Math.min(window.devicePixelRatio || 1, 2) : 1;
    const w = 360;
    const h = 190;
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const gl = canvas.getContext('webgl', { antialias: true, alpha: false });
    let rafId = 0;
    const startTime = performance.now();

    if (gl) {
      setShaderMode('webgl');
      const vsSrc = `
        attribute vec2 a_pos;
        varying vec2 v_uv;
        void main() {
          v_uv = a_pos * 0.5 + 0.5;
          gl_Position = vec4(a_pos, 0.0, 1.0);
        }
      `;
      const fsSrc = `
        precision mediump float;
        varying vec2 v_uv;
        uniform float u_time;
        uniform float u_sdf;
        uniform float u_calm;

        float hash(vec2 p) {
          return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
          );
        }

        void main() {
          vec2 uv = v_uv;
          vec2 p = uv - 0.5;
          p.x *= 1.89;

          if (u_sdf < 0.5) {
            vec2 q = floor(uv * 16.0) / 16.0;
            float n = sin(q.x * 18.0 + u_time * 4.5) * cos(q.y * 14.0 - u_time * 3.5);
            vec3 slop = mix(vec3(0.49, 0.23, 0.93), vec3(0.02, 0.71, 0.83), n * 0.5 + 0.5);
            gl_FragColor = vec4(slop, 1.0);
            return;
          }

          float d = length(p);
          float ring = smoothstep(0.02, 0.0, abs(fract(d * 3.5 - u_time * 0.25) - 0.5) - 0.44);
          float fbm = noise(uv * 6.0 + u_time * 0.12) * 0.6 + noise(uv * 12.0 - u_time * 0.08) * 0.4;

          vec3 cyber = mix(vec3(0.45, 0.16, 0.92), vec3(0.06, 0.78, 0.55), 0.5 + 0.5 * sin(u_time * 5.0 + d * 10.0));
          cyber += ring * 0.35;

          vec3 paperBase = vec3(0.965, 0.961, 0.941);
          vec3 oakTint = vec3(0.812, 0.686, 0.529);
          vec3 calm = paperBase - (fbm - 0.5) * 0.045 - ring * 0.035 * (paperBase - oakTint);

          gl_FragColor = vec4(mix(cyber, calm, u_calm), 1.0);
        }
      `;

      const compile = (type: number, src: string) => {
        const sh = gl.createShader(type);
        if (!sh) return null;
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return sh;
      };

      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      const prog = gl.createProgram();

      if (vs && fs && prog) {
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        gl.useProgram(prog);

        const buf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.bufferData(
          gl.ARRAY_BUFFER,
          new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
          gl.STATIC_DRAW
        );
        const loc = gl.getAttribLocation(prog, 'a_pos');
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

        const uTime = gl.getUniformLocation(prog, 'u_time');
        const uSdf = gl.getUniformLocation(prog, 'u_sdf');
        const uCalm = gl.getUniformLocation(prog, 'u_calm');

        const render = () => {
          if (!isVisible && propsRef.current.p2) {
            return;
          }
          const elapsed = (performance.now() - startTime) * 0.001;
          gl.viewport(0, 0, canvas.width, canvas.height);
          gl.uniform1f(uTime, elapsed);
          gl.uniform1f(uSdf, propsRef.current.p0 ? 1.0 : 0.0);
          gl.uniform1f(uCalm, propsRef.current.p1 ? 1.0 : 0.0);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
          rafId = window.requestAnimationFrame(render);
        };
        rafId = window.requestAnimationFrame(render);

        return () => {
          window.cancelAnimationFrame(rafId);
          gl.deleteProgram(prog);
          gl.deleteShader(vs);
          gl.deleteShader(fs);
          if (buf) gl.deleteBuffer(buf);
        };
      }
    }

    setShaderMode('2d-fallback');
    const ctx2d = canvas.getContext('2d');
    const render2d = () => {
      if (!ctx2d) return;
      const t = (performance.now() - startTime) * 0.001;
      const { p0: s0, p1: s1 } = propsRef.current;
      ctx2d.fillStyle = s1 ? '#F6F5F0' : '#4C1D95';
      ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      if (s0) {
        ctx2d.strokeStyle = s1 ? 'rgba(207, 175, 135, 0.55)' : '#22D3EE';
        ctx2d.lineWidth = 2 * dpr;
        for (let i = 0; i < 4; i++) {
          const r = ((t * 28 + i * 32) % 120) * dpr;
          ctx2d.beginPath();
          ctx2d.arc(canvas.width / 2, canvas.height / 2, r, 0, Math.PI * 2);
          ctx2d.stroke();
        }
      }
      rafId = window.requestAnimationFrame(render2d);
    };
    rafId = window.requestAnimationFrame(render2d);
    return () => window.cancelAnimationFrame(rafId);
  }, [isVisible, p2]);

  return (
    <div className="relative w-full max-w-sm space-y-2.5">
      {showUv && (
        <div className="flex items-center justify-between font-mono text-[10px] text-[#DC2626] border-b border-dashed border-[#DC2626] pb-1">
          <span>UV (0,0) → (1,1)</span>
          <span>{p0 ? 'length(uv) + smoothstep SDF' : 'PIXELATED NOISE ×'}</span>
        </div>
      )}

      <div className="relative rounded-md border border-zinc-200 overflow-hidden bg-[#F6F5F0] shadow-sm">
        <canvas ref={canvasRef} className="w-full h-[190px] block" />
        <div className="absolute inset-0 p-4 flex flex-col justify-between pointer-events-none">
          <div className="flex items-center justify-between">
            <span
              className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                p1
                  ? 'bg-white/90 text-zinc-700 border border-zinc-200'
                  : 'bg-black/60 text-cyan-300'
              }`}
            >
              {shaderMode === 'webgl' ? 'GLSL FRAGMENT' : '2D FALLBACK'}
            </span>
            {showAmp && (
              <span
                className={`font-mono text-[10px] px-1.5 py-0.5 rounded font-bold ${
                  p1
                    ? 'bg-[#F0FDF4] text-[#166534] border border-green-300'
                    : 'bg-[#FEF2F2] text-[#991B1B] border border-red-300'
                }`}
              >
                {p1 ? '振幅 4.5% (AA ✓)' : '振幅 82% (刺眼 ×)'}
              </span>
            )}
          </div>
          <div>
            <div
              className={`text-sm font-bold ${
                p1 ? 'text-zinc-900' : 'text-white/90 drop-shadow'
              }`}
            >
              光学纸质光场画框
            </div>
            <div
              className={`text-[11px] mt-0.5 ${
                p1 ? 'text-zinc-600' : 'text-purple-100'
              }`}
            >
              {p1
                ? 'WCAG AA 对比度 13.8:1 · 暖白宣纸微噪'
                : '高饱和赛博频闪摧毁前景阅读对比度'}
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between font-mono text-[10px] text-zinc-600 px-1">
        <span
          className={
            showPerf
              ? p2
                ? 'text-[#15803D] font-bold'
                : 'text-[#DC2626] font-bold'
              : ''
          }
        >
          DPR Cap: {p2 ? 'min(dpr, 2) ✓' : 'Uncapped ×'}
        </span>
        <span className={p2 ? 'text-[#15803D]' : 'text-zinc-500'}>
          {p2 ? 'IntersectionObserver 离屏休眠 ON' : '后台空转 RAF'}
        </span>
      </div>
    </div>
  );
}

/** 9F-C · 矩阵折叠纹理、同心圆角与光学对齐 */
export function Sandbox9FC({ p0, p1, p2, xrayId }: SandboxProps) {
  const showRadii = xrayId === '9F-C-P0';
  const showType = xrayId === '9F-C-P1';
  const showOptical = xrayId === '9F-C-P2';

  return (
    <div className="relative w-full max-w-md space-y-3">
      {showRadii && (
        <div
          className={`font-mono text-[10px] px-2.5 py-1 rounded border flex items-center justify-between ${
            p0
              ? 'border-[#15803D] bg-[#F0FDF4] text-[#166534]'
              : 'border-[#DC2626] bg-[#FEF2F2] text-[#991B1B]'
          }`}
        >
          <span>同心圆角公式 R_outer = R_inner + pad</span>
          <span className="font-bold">
            {p0 ? '16px = 8px + 8px ✓' : '内外同取 12px 挤角 ×'}
          </span>
        </div>
      )}

      {/* Concentric Border Radii: p0 -> outer 16px = inner 8px + 8px padding */}
      <div
        className={`bg-white border border-zinc-200 transition-none ${
          p0 ? 'p-2 rounded-[16px]' : 'p-2 rounded-[12px]'
        }`}
      >
        <div
          style={
            p2
              ? {
                  backgroundImage:
                    'radial-gradient(circle, rgba(24,24,27,0.09) 1px, transparent 1px)',
                  backgroundSize: '12px 12px',
                }
              : undefined
          }
          className={`bg-[#F5F4F0] border border-zinc-200 p-5 space-y-4 ${
            p0 ? 'rounded-[8px]' : 'rounded-[12px]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <h3
              style={{
                fontSize: p1 ? 'clamp(14px, 1.8vw, 17px)' : '15px',
                textWrap: p1 ? 'balance' : 'wrap',
              }}
              className="font-bold text-zinc-900 leading-snug"
            >
              {p1
                ? '同心圆角、均衡换行与矩阵纹理塑造精密光学质感'
                : '同心圆角、均衡换行与矩阵纹理塑造精密光学的感'}
            </h3>
            {showType && (
              <span
                className={`font-mono text-[9px] px-1.5 py-0.5 rounded shrink-0 ${
                  p1
                    ? 'bg-[#F0FDF4] text-[#166534]'
                    : 'bg-[#FEF2F2] text-[#991B1B]'
                }`}
              >
                {p1 ? 'text-wrap: balance' : 'WIDOW 孤字 ×'}
              </span>
            )}
          </div>

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {/* Optical Centering Play Button (+2px X offset for triangle visual centroid) */}
              <button
                type="button"
                aria-label="播放光学演示"
                className={`w-10 h-10 rounded-full bg-zinc-900 text-white flex items-center justify-center cursor-pointer ${
                  showOptical
                    ? p2
                      ? 'ring-2 ring-offset-2 ring-[#15803D]'
                      : 'ring-2 ring-offset-2 ring-[#DC2626]'
                    : ''
                }`}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 12 12"
                  fill="currentColor"
                  className={p2 ? 'translate-x-[1.5px]' : ''}
                >
                  <polygon points="3,2 10,6 3,10" />
                </svg>
              </button>
              <div className="text-xs">
                <div className="font-semibold text-zinc-900">
                  光学重心校准按钮
                </div>
                <div className="font-mono text-[10px] text-zinc-500">
                  {p2 ? '质心右移 +1.5px · 12px 矩阵底纹' : '几何中心 · 视觉偏左'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
