import { lazy, Suspense } from 'react';

const loadFloor1 = () => import('./Floor1Sandboxes');
const loadFloor2 = () => import('./Floor2Sandboxes');
const loadFloor3 = () => import('./Floor3Sandboxes');
const loadFloor4 = () => import('./Floor4Sandboxes');
const loadFloor5 = () => import('./Floor5Sandboxes');
const loadFloor6 = () => import('./Floor6Sandboxes');
const loadFloor7 = () => import('./Floor7Sandboxes');
const loadFloor8 = () => import('./Floor8Sandboxes');
const loadFloor9 = () => import('./Floor9Sandboxes');

const Sandbox1FA = lazy(() => loadFloor1().then((m) => ({ default: m.Sandbox1FA })));
const Sandbox1FB = lazy(() => loadFloor1().then((m) => ({ default: m.Sandbox1FB })));
const Sandbox1FC = lazy(() => loadFloor1().then((m) => ({ default: m.Sandbox1FC })));
const Sandbox2FA = lazy(() => loadFloor2().then((m) => ({ default: m.Sandbox2FA })));
const Sandbox2FB = lazy(() => loadFloor2().then((m) => ({ default: m.Sandbox2FB })));
const Sandbox2FC = lazy(() => loadFloor2().then((m) => ({ default: m.Sandbox2FC })));
const Sandbox3FA = lazy(() => loadFloor3().then((m) => ({ default: m.Sandbox3FA })));
const Sandbox3FB = lazy(() => loadFloor3().then((m) => ({ default: m.Sandbox3FB })));
const Sandbox3FC = lazy(() => loadFloor3().then((m) => ({ default: m.Sandbox3FC })));
const Sandbox4FA = lazy(() => loadFloor4().then((m) => ({ default: m.Sandbox4FA })));
const Sandbox4FB = lazy(() => loadFloor4().then((m) => ({ default: m.Sandbox4FB })));
const Sandbox4FC = lazy(() => loadFloor4().then((m) => ({ default: m.Sandbox4FC })));
const Sandbox5FA = lazy(() => loadFloor5().then((m) => ({ default: m.Sandbox5FA })));
const Sandbox5FB = lazy(() => loadFloor5().then((m) => ({ default: m.Sandbox5FB })));
const Sandbox5FC = lazy(() => loadFloor5().then((m) => ({ default: m.Sandbox5FC })));
const Sandbox6FA = lazy(() => loadFloor6().then((m) => ({ default: m.Sandbox6FA })));
const Sandbox6FB = lazy(() => loadFloor6().then((m) => ({ default: m.Sandbox6FB })));
const Sandbox6FC = lazy(() => loadFloor6().then((m) => ({ default: m.Sandbox6FC })));
const Sandbox7FA = lazy(() => loadFloor7().then((m) => ({ default: m.Sandbox7FA })));
const Sandbox7FB = lazy(() => loadFloor7().then((m) => ({ default: m.Sandbox7FB })));
const Sandbox7FC = lazy(() => loadFloor7().then((m) => ({ default: m.Sandbox7FC })));
const Sandbox8FA = lazy(() => loadFloor8().then((m) => ({ default: m.Sandbox8FA })));
const Sandbox8FB = lazy(() => loadFloor8().then((m) => ({ default: m.Sandbox8FB })));
const Sandbox8FC = lazy(() => loadFloor8().then((m) => ({ default: m.Sandbox8FC })));
const Sandbox9FA = lazy(() => loadFloor9().then((m) => ({ default: m.Sandbox9FA })));
const Sandbox9FB = lazy(() => loadFloor9().then((m) => ({ default: m.Sandbox9FB })));
const Sandbox9FC = lazy(() => loadFloor9().then((m) => ({ default: m.Sandbox9FC })));

interface BaySandboxProps {
  bayId: string;
  p0: boolean;
  p1: boolean;
  p2: boolean;
  xrayId: string | null;
}

function SandboxLoadingPlaceholder({ bayId }: { bayId: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[180px] w-full flex-col items-center justify-center gap-3 bg-[#F5F4F0] px-6 py-10 font-sans text-[#18181B]"
    >
      <div className="h-[2px] w-28 overflow-hidden bg-[#18181B]/12">
        <div className="h-full w-1/2 animate-pulse bg-[#18181B]" />
      </div>
      <div className="flex items-center gap-2 text-xs font-medium tracking-[0.06em] tabular-nums">
        <span className="text-[#18181B]">{bayId}</span>
        <span className="text-[#18181B]/40">·</span>
        <span className="text-[#52525B]">Loading</span>
      </div>
    </div>
  );
}

function renderSandbox(bayId: string, props: Omit<BaySandboxProps, 'bayId'>) {
  switch (bayId) {
    case '1F-A':
      return <Sandbox1FA {...props} />;
    case '1F-B':
      return <Sandbox1FB {...props} />;
    case '1F-C':
      return <Sandbox1FC {...props} />;
    case '2F-A':
      return <Sandbox2FA {...props} />;
    case '2F-B':
      return <Sandbox2FB {...props} />;
    case '2F-C':
      return <Sandbox2FC {...props} />;
    case '3F-A':
      return <Sandbox3FA {...props} />;
    case '3F-B':
      return <Sandbox3FB {...props} />;
    case '3F-C':
      return <Sandbox3FC {...props} />;
    case '4F-A':
      return <Sandbox4FA {...props} />;
    case '4F-B':
      return <Sandbox4FB {...props} />;
    case '4F-C':
      return <Sandbox4FC {...props} />;
    case '5F-A':
      return <Sandbox5FA {...props} />;
    case '5F-B':
      return <Sandbox5FB {...props} />;
    case '5F-C':
      return <Sandbox5FC {...props} />;
    case '6F-A':
      return <Sandbox6FA {...props} />;
    case '6F-B':
      return <Sandbox6FB {...props} />;
    case '6F-C':
      return <Sandbox6FC {...props} />;
    case '7F-A':
      return <Sandbox7FA {...props} />;
    case '7F-B':
      return <Sandbox7FB {...props} />;
    case '7F-C':
      return <Sandbox7FC {...props} />;
    case '8F-A':
      return <Sandbox8FA {...props} />;
    case '8F-B':
      return <Sandbox8FB {...props} />;
    case '8F-C':
      return <Sandbox8FC {...props} />;
    case '9F-A':
      return <Sandbox9FA {...props} />;
    case '9F-B':
      return <Sandbox9FB {...props} />;
    case '9F-C':
      return <Sandbox9FC {...props} />;
    default:
      return null;
  }
}

export function BaySandbox({ bayId, p0, p1, p2, xrayId }: BaySandboxProps) {
  const node = renderSandbox(bayId, { p0, p1, p2, xrayId });
  if (!node) return null;
  return (
    <Suspense fallback={<SandboxLoadingPlaceholder bayId={bayId} />}>
      {node}
    </Suspense>
  );
}
