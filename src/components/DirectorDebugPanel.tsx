import React, { useMemo, useState } from 'react';
import {
  ART_STYLE_INDEX,
  ART_STYLE_LABELS,
  type ArtStyleId,
  pilgrimTelemetry,
} from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';

type ShotMode = 'hero' | 'mid' | 'low' | 'late';
type PortalSide = 'before' | 'after';

interface SliderRowProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix?: string;
  decimals?: number;
  onChange: (val: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  value,
  min,
  max,
  step,
  suffix = '',
  decimals = 2,
  onChange,
}) => (
  <label className="block py-1">
    <div className="flex items-center justify-between text-[11px] mb-1">
      <span className="text-[#475569] font-medium">{label}</span>
      <span className="text-[#0F172A] font-semibold tabular-nums">
        {value.toFixed(decimals)}
        {suffix}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      className="w-full h-1.5 bg-[#E2E8F0] rounded-full appearance-none cursor-pointer accent-[#0F172A]"
    />
  </label>
);

interface ToggleRowProps {
  label: string;
  enabled: boolean;
  onToggle: (next: boolean) => void;
}

const ToggleRow: React.FC<ToggleRowProps> = ({ label, enabled, onToggle }) => (
  <div className="flex items-center justify-between py-1">
    <span className="text-[11px] font-medium text-[#334155]">{label}</span>
    <button
      type="button"
      onClick={() => onToggle(!enabled)}
      className={`px-2 py-0.5 rounded text-[10px] font-semibold tabular-nums cursor-pointer transition-colors ${
        enabled ? 'bg-[#ECFDF5] text-[#065F46]' : 'bg-[#F1F5F9] text-[#475569]'
      }`}
    >
      {enabled ? 'ON' : 'OFF'}
    </button>
  </div>
);

interface CollapsibleSectionProps {
  title: string;
  meta?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  meta,
  defaultOpen = true,
  children,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className="px-3.5 py-2.5">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 cursor-pointer text-left"
      >
        <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#64748B]">
          {title}
        </span>
        <span className="flex items-center gap-2">
          {meta && (
            <span className="text-[10px] font-semibold text-[#0F172A] tabular-nums">
              {meta}
            </span>
          )}
          <span className="text-[10px] font-bold text-[#64748B]">
            {open ? '−' : '+'}
          </span>
        </span>
      </button>
      {open && <div className="mt-2">{children}</div>}
    </section>
  );
};

const STYLE_KEYS = Object.keys(ART_STYLE_INDEX) as ArtStyleId[];
const SHOT_MODES: Array<{ id: ShotMode; label: string }> = [
  { id: 'hero', label: 'Hero' },
  { id: 'mid', label: 'Mid' },
  { id: 'low', label: 'Low' },
  { id: 'late', label: 'Late' },
];
const ACT_PORTALS: Array<{ num: 1 | 2 | 3 | 4; label: string }> = [
  { num: 1, label: '4→5F' },
  { num: 2, label: '8→9F' },
  { num: 3, label: '12→13F' },
  { num: 4, label: '16→17F' },
];

function resolveFloorPresetId(floorNum: number, mode: ShotMode): string {
  if (floorNum === 20) {
    return mode === 'low' ? '20f_low' : '20f_hero';
  }
  return `${floorNum}f_${mode}`;
}

export const DirectorDebugPanel: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [copiedState, setCopiedState] = useState<'none' | 'snapshot' | 'patch'>('none');
  const [shotMode, setShotMode] = useState<ShotMode>('hero');
  const [portalSide, setPortalSide] = useState<PortalSide>('before');

  const worldPack = useWorldStore((s) => s.worldPack);
  const currentFloorIndex = useWorldStore((s) => s.currentFloorIndex);
  const cameraMode = useWorldStore((s) => s.cameraMode);
  const artStyleOverride = useWorldStore((s) => s.artStyleOverride);
  const styleIntensity = useWorldStore((s) => s.styleIntensity);
  const debugSettings = useWorldStore((s) => s.debugSettings);

  const setCameraMode = useWorldStore((s) => s.setCameraMode);
  const setArtStyleOverride = useWorldStore((s) => s.setArtStyleOverride);
  const setStyleIntensity = useWorldStore((s) => s.setStyleIntensity);
  const updateDebugSetting = useWorldStore((s) => s.updateDebugSetting);
  const requestCameraJump = useWorldStore((s) => s.requestCameraJump);

  const activeFloor = worldPack.floors[currentFloorIndex] ?? worldPack.floors[0];

  const floorPatchJson = useMemo(() => {
    const round3 = (n: number) => Number(n.toFixed(3));
    const atmo = activeFloor.atmosphere;
    const sp = activeFloor.styleParams;
    const patch = {
      floorId: activeFloor.id,
      artStyle: artStyleOverride === 'auto' ? activeFloor.artStyle : artStyleOverride,
      atmosphere: {
        ...atmo,
        dirIntensity: round3(atmo.dirIntensity * debugSettings.moonlightIntensity),
        rimIntensity: round3(atmo.rimIntensity * debugSettings.moonlightIntensity),
        envIntensity: round3(debugSettings.envIntensity),
      },
      styleParams: {
        ...sp,
        intensity: round3(Math.min(1.5, sp.intensity * styleIntensity)),
        outlineStrength: round3(sp.outlineStrength * debugSettings.outlineStrengthMul),
        painterlyRadius: round3(sp.painterlyRadius * debugSettings.painterlyRadiusMul),
        halftoneScale: round3(sp.halftoneScale * debugSettings.halftoneScaleMul),
        prismStrength: round3(sp.prismStrength * debugSettings.prismStrengthMul),
        paperGrain: round3(sp.paperGrain * debugSettings.paperGrainMul),
      },
      debugOverrides: {
        linearFogNear: debugSettings.linearFogNear,
        linearFogFar: debugSettings.linearFogFar,
        lanternIntensity: debugSettings.lanternIntensity,
        moonlightIntensity: debugSettings.moonlightIntensity,
      },
    };
    return JSON.stringify(patch, null, 2);
  }, [activeFloor, artStyleOverride, debugSettings, styleIntensity]);

  const flashCopied = (kind: 'snapshot' | 'patch') => {
    setCopiedState(kind);
    window.setTimeout(() => setCopiedState('none'), 1800);
  };

  const handleCopyJson = async () => {
    const payload = {
      floorIndex: currentFloorIndex,
      floorId: activeFloor.id,
      altitudeY: Number(pilgrimTelemetry.altitudeY.toFixed(2)),
      cameraMode,
      artStyleOverride,
      styleIntensity,
      debugSettings,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      flashCopied('snapshot');
    } catch {
      // Clipboard may be blocked in non-secure contexts
    }
  };

  const handleCopyFloorPatch = async () => {
    try {
      await navigator.clipboard.writeText(floorPatchJson);
      flashCopied('patch');
    } catch {
      // Clipboard may be blocked in non-secure contexts
    }
  };

  if (collapsed) {
    return (
      <div className="fixed top-[72px] left-4 z-40 font-sans tabular-nums">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="bg-white/95 border-t-[3px] border-[#DC2626] shadow-[0_8px_20px_rgba(15,23,42,0.14),0_2px_4px_rgba(15,23,42,0.06)] rounded-lg px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-white cursor-pointer flex items-center gap-2"
        >
          <span className="px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#991B1B] text-[10px] font-bold tracking-wider">
            DEBUG
          </span>
          <span>Director</span>
          <span className="text-[#64748B] font-semibold">{activeFloor.id}</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Director Control Panel"
      className="fixed top-[72px] left-4 z-40 w-[316px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-140px)] flex flex-col bg-[#F8FAFC]/95 backdrop-blur-md border-t-[3px] border-[#DC2626] shadow-[0_14px_32px_rgba(15,23,42,0.18),0_2px_8px_rgba(15,23,42,0.06)] rounded-xl overflow-hidden font-sans tabular-nums"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-white flex items-center justify-between gap-2 shrink-0 shadow-[0_1px_0_rgba(15,23,42,0.06)]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold tracking-[0.08em] uppercase text-[#991B1B]">
              Director
            </span>
            <span className="px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#991B1B] text-[10px] font-bold">
              {activeFloor.id}
            </span>
          </div>
          <div className="text-xs font-bold text-[#0F172A] truncate mt-0.5">
            {activeFloor.title}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="px-2 py-1 rounded-md bg-[#F1F5F9] text-[11px] font-semibold text-[#334155] hover:text-[#0F172A] cursor-pointer shrink-0 transition-colors"
        >
          收起
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#0F172A]/[0.06] text-xs custom-scroll">
        {/* 01 Camera Presets: 5x4 1F-20F + Mode Toggle + 4 Act Portals */}
        <CollapsibleSection title="01 · Camera Presets" meta={activeFloor.id}>
          {/* Shot Mode Segmented Control */}
          <div className="grid grid-cols-4 gap-1 p-0.5 rounded-lg bg-[#E2E8F0]/70 mb-2">
            {SHOT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setShotMode(m.id);
                  requestCameraJump(resolveFloorPresetId(currentFloorIndex + 1, m.id));
                }}
                className={`py-1 rounded-md text-[10px] font-semibold cursor-pointer transition-colors ${
                  shotMode === m.id
                    ? 'bg-white text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.10)]'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* 5x4 Floor Grid */}
          <div className="grid grid-cols-5 gap-1">
            {Array.from({ length: 20 }, (_, idx) => {
              const floorNum = idx + 1;
              const isActive = idx === currentFloorIndex;
              return (
                <button
                  key={`cam-${floorNum}`}
                  type="button"
                  onClick={() => requestCameraJump(resolveFloorPresetId(floorNum, shotMode))}
                  className={`py-1.5 rounded-md text-[10px] font-semibold cursor-pointer text-center transition-colors ${
                    isActive
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-white text-[#0F172A] hover:bg-[#0F172A] hover:text-white shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
                  }`}
                >
                  {floorNum}F
                </button>
              );
            })}
          </div>

          {/* Act Portals + 7F Close */}
          <div className="mt-2.5 flex items-center justify-between mb-1">
            <span className="text-[10px] font-semibold text-[#64748B]">Act Portals</span>
            <div className="inline-flex rounded bg-[#E2E8F0]/70 p-0.5 text-[9px] font-semibold">
              {(['before', 'after'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setPortalSide(side)}
                  className={`px-1.5 py-0.5 rounded cursor-pointer capitalize ${
                    portalSide === side ? 'bg-white text-[#0F172A]' : 'text-[#475569]'
                  }`}
                >
                  {side}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {ACT_PORTALS.map((p) => (
              <button
                key={`portal-${p.num}`}
                type="button"
                onClick={() => requestCameraJump(`portal_${p.num}_${portalSide}`)}
                className="py-1.5 rounded-md bg-white hover:bg-[#0F172A] hover:text-white text-[9.5px] font-semibold text-[#334155] cursor-pointer shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors"
              >
                {p.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => requestCameraJump('7f_closeup')}
              className="py-1.5 rounded-md bg-[#FFFBEB] hover:bg-[#92400E] hover:text-white text-[9.5px] font-semibold text-[#92400E] cursor-pointer transition-colors"
            >
              7F·C
            </button>
          </div>

          {/* Camera Mode */}
          <div className="mt-2.5 grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setCameraMode('pilgrim')}
              className={`py-1.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                cameraMode === 'pilgrim'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-white text-[#475569] hover:text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
              }`}
            >
              Pilgrim
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('free')}
              className={`py-1.5 rounded-md text-[11px] font-semibold cursor-pointer transition-colors ${
                cameraMode === 'free'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-white text-[#475569] hover:text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
              }`}
            >
              Free Orbit
            </button>
          </div>
        </CollapsibleSection>

        {/* 02 Atmosphere & Lights */}
        <CollapsibleSection title="02 · Atmosphere & Lights" defaultOpen={false}>
          <div className="space-y-0.5">
            <SliderRow
              label="Linear Fog Near"
              value={debugSettings.linearFogNear}
              min={0}
              max={60}
              step={1}
              decimals={0}
              suffix="m"
              onChange={(v) => updateDebugSetting('linearFogNear', v)}
            />
            <SliderRow
              label="Linear Fog Far"
              value={debugSettings.linearFogFar}
              min={15}
              max={160}
              step={1}
              decimals={0}
              suffix="m"
              onChange={(v) => updateDebugSetting('linearFogFar', v)}
            />
            <SliderRow
              label="Lantern Intensity"
              value={debugSettings.lanternIntensity}
              min={0}
              max={8}
              step={0.1}
              decimals={1}
              onChange={(v) => updateDebugSetting('lanternIntensity', v)}
            />
            <SliderRow
              label="Moonlight Multiplier"
              value={debugSettings.moonlightIntensity}
              min={0.1}
              max={2.5}
              step={0.05}
              suffix="×"
              onChange={(v) => updateDebugSetting('moonlightIntensity', v)}
            />
          </div>
        </CollapsibleSection>

        {/* 03 Style Uniforms */}
        <CollapsibleSection
          title="03 · Style Uniforms"
          meta={artStyleOverride === 'auto' ? 'Auto' : artStyleOverride}
          defaultOpen={false}
        >
          <div className="space-y-1.5">
            <select
              aria-label="Art Style Override"
              value={artStyleOverride}
              onChange={(e) => setArtStyleOverride(e.target.value as ArtStyleId | 'auto')}
              className="w-full rounded-md bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.06)] outline-none cursor-pointer"
            >
              <option value="auto">Auto · {ART_STYLE_LABELS[activeFloor.artStyle]}</option>
              {STYLE_KEYS.map((id) => (
                <option key={id} value={id}>
                  {ART_STYLE_LABELS[id]} ({id})
                </option>
              ))}
            </select>
            <SliderRow
              label="Style Intensity"
              value={styleIntensity}
              min={0}
              max={1.5}
              step={0.05}
              onChange={setStyleIntensity}
            />
            <SliderRow
              label="Outline Weight"
              value={debugSettings.outlineStrengthMul}
              min={0}
              max={2.5}
              step={0.05}
              suffix="×"
              onChange={(v) => updateDebugSetting('outlineStrengthMul', v)}
            />
            <SliderRow
              label="Painterly Radius"
              value={debugSettings.painterlyRadiusMul}
              min={0}
              max={2.5}
              step={0.05}
              suffix="×"
              onChange={(v) => updateDebugSetting('painterlyRadiusMul', v)}
            />
            <SliderRow
              label="Halftone Scale"
              value={debugSettings.halftoneScaleMul}
              min={0.4}
              max={2.5}
              step={0.05}
              suffix="×"
              onChange={(v) => updateDebugSetting('halftoneScaleMul', v)}
            />
            <SliderRow
              label="Prism Strength"
              value={debugSettings.prismStrengthMul}
              min={0}
              max={2.5}
              step={0.05}
              suffix="×"
              onChange={(v) => updateDebugSetting('prismStrengthMul', v)}
            />
            <SliderRow
              label="Paper Grain"
              value={debugSettings.paperGrainMul}
              min={0}
              max={2.5}
              step={0.05}
              suffix="×"
              onChange={(v) => updateDebugSetting('paperGrainMul', v)}
            />
          </div>
        </CollapsibleSection>

        {/* 04 Rendering & Lens */}
        <CollapsibleSection title="04 · Rendering & Lens" defaultOpen={false}>
          <div className="space-y-0.5">
            <ToggleRow
              label="Painterly Style Pass"
              enabled={debugSettings.styleEnabled}
              onToggle={(v) => updateDebugSetting('styleEnabled', v)}
            />
            <ToggleRow
              label="N8AO Occlusion"
              enabled={debugSettings.n8aoEnabled}
              onToggle={(v) => updateDebugSetting('n8aoEnabled', v)}
            />
            <ToggleRow
              label="Selective Bloom"
              enabled={debugSettings.bloomEnabled}
              onToggle={(v) => updateDebugSetting('bloomEnabled', v)}
            />
            <ToggleRow
              label="Wireframe Mode"
              enabled={debugSettings.wireframeMode}
              onToggle={(v) => updateDebugSetting('wireframeMode', v)}
            />
            <SliderRow
              label="Camera FOV"
              value={debugSettings.cameraFov}
              min={28}
              max={72}
              step={1}
              decimals={0}
              suffix="°"
              onChange={(v) => updateDebugSetting('cameraFov', v)}
            />
            <SliderRow
              label="Env HDRI Intensity"
              value={debugSettings.envIntensity}
              min={0}
              max={1.8}
              step={0.02}
              onChange={(v) => updateDebugSetting('envIntensity', v)}
            />
          </div>
        </CollapsibleSection>
      </div>

      {/* Footer Actions */}
      <div className="p-2.5 bg-white grid grid-cols-2 gap-1.5 shrink-0 shadow-[0_-1px_0_rgba(15,23,42,0.06)]">
        <button
          type="button"
          onClick={handleCopyJson}
          className="py-2 px-2 rounded-md bg-[#0F172A] hover:bg-[#1E293B] text-white text-[10.5px] font-semibold cursor-pointer transition-colors"
        >
          {copiedState === 'snapshot' ? 'Copied JSON' : 'Copy Snapshot'}
        </button>
        <button
          type="button"
          onClick={handleCopyFloorPatch}
          className="py-2 px-2 rounded-md bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#0F172A] text-[10.5px] font-semibold cursor-pointer transition-colors"
        >
          {copiedState === 'patch' ? 'Copied Patch' : 'Copy Floor Patch'}
        </button>
      </div>
    </aside>
  );
};
