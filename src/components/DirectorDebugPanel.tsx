import React, { useState } from 'react';
import {
  ART_STYLE_INDEX,
  ART_STYLE_LABELS,
  type ArtStyleId,
  pilgrimTelemetry,
} from '../world/contracts';
import { useWorldStore } from '../store/useWorldStore';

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
      <span className="font-mono text-[#0F172A] font-semibold tabular-nums">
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
      className="w-full h-1.5 bg-zinc-200 rounded-full appearance-none cursor-pointer accent-[#0F172A]"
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
    <span className="text-[11px] font-semibold text-[#0F172A]">{label}</span>
    <button
      type="button"
      onClick={() => onToggle(!enabled)}
      className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold cursor-pointer transition-colors ${
        enabled ? 'bg-[#ECFDF5] text-[#065F46]' : 'bg-[#F1F5F9] text-[#475569]'
      }`}
    >
      {enabled ? 'ON' : 'OFF'}
    </button>
  </div>
);

const STYLE_KEYS = Object.keys(ART_STYLE_INDEX) as ArtStyleId[];

const PRESET_BUTTONS: Array<{ id: string; label: string }> = [
  { id: '1f_hero', label: '1F' },
  { id: '3f_hero', label: '3F' },
  { id: '5f_hero', label: '5F' },
  { id: '7f_hero', label: '7F' },
  { id: '7f_closeup', label: '7F Close' },
  { id: 'portal_arch', label: 'Portal' },
  { id: '11f_hero', label: '11F' },
  { id: '15f_hero', label: '15F' },
  { id: '19f_hero', label: '19F' },
  { id: '20f_hero', label: '20F' },
  { id: '1f_low', label: '1F Low' },
  { id: '7f_low', label: '7F Low' },
  { id: '20f_low', label: '20F Low' },
];

export const DirectorDebugPanel: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);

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

  const handleCopyJson = async () => {
    const payload = {
      floorIndex: currentFloorIndex,
      altitudeY: Number(pilgrimTelemetry.altitudeY.toFixed(2)),
      cameraMode,
      artStyleOverride,
      styleIntensity,
      debugSettings,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in non-secure contexts
    }
  };

  if (collapsed) {
    return (
      <div className="fixed top-[72px] left-4 z-40 tabular-nums">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="bg-[#FAF9F5]/95 border-t-[3px] border-[#DC2626] shadow-[0_6px_16px_rgba(15,23,42,0.12)] rounded-md px-3.5 py-2 text-xs font-semibold text-[#0F172A] hover:bg-white cursor-pointer flex items-center gap-2"
        >
          <span className="font-mono text-[#DC2626] text-[10px] font-bold">DEBUG</span>
          <span>Director Console</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Director Control Panel"
      className="fixed top-[72px] left-4 z-40 w-[308px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-148px)] flex flex-col bg-[#FAF9F5]/95 backdrop-blur-md border-t-[3px] border-[#DC2626] shadow-[0_12px_28px_rgba(15,23,42,0.18),0_2px_6px_rgba(15,23,42,0.08)] rounded-xl overflow-hidden tabular-nums"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-[#F1F0EA] border-b border-[#0F172A]/[0.08] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-[10px] font-mono font-bold tracking-wider uppercase text-[#DC2626]">
            Director Console
          </div>
          <div className="text-xs font-bold text-[#0F172A] truncate">
            20F 画风 / 镜头 / 后处理
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="px-2 py-1 rounded bg-white text-[11px] font-semibold text-[#475569] hover:text-[#0F172A] cursor-pointer shrink-0 shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
        >
          收起
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#0F172A]/[0.08] text-xs custom-scroll">
        {/* Camera Presets */}
        <section className="p-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#64748B]">
              01 · Camera Presets
            </span>
            <span className="text-[10px] font-mono font-semibold text-[#0F172A]">
              {currentFloorIndex + 1}F
            </span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {PRESET_BUTTONS.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => requestCameraJump(btn.id)}
                className="px-1.5 py-1.5 rounded bg-[#EAE8E1] hover:bg-[#DC2626] hover:text-white text-[10px] font-mono font-semibold text-[#0F172A] cursor-pointer text-center transition-colors"
              >
                {btn.label}
              </button>
            ))}
          </div>
          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCameraMode('pilgrim')}
              className={`flex-1 py-1.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                cameraMode === 'pilgrim'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#EAE8E1] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Pilgrim
            </button>
            <button
              type="button"
              onClick={() => setCameraMode('free')}
              className={`flex-1 py-1.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                cameraMode === 'free'
                  ? 'bg-[#0F172A] text-white'
                  : 'bg-[#EAE8E1] text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              Free Orbit
            </button>
          </div>
        </section>

        {/* Art Style */}
        <section className="p-3.5 space-y-2">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#64748B]">
            02 · Art Style Override
          </div>
          <select
            aria-label="Art Style Override"
            value={artStyleOverride}
            onChange={(e) => setArtStyleOverride(e.target.value as ArtStyleId | 'auto')}
            className="w-full rounded-md bg-white px-2.5 py-1.5 text-[12px] font-semibold text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.06)] outline-none cursor-pointer"
          >
            <option value="auto">Auto (按楼层自动切换)</option>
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
        </section>

        {/* Rendering & PostFX */}
        <section className="p-3.5 space-y-1">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#64748B] mb-1">
            03 · Rendering &amp; Lens
          </div>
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
        </section>
      </div>

      {/* Footer */}
      <div className="p-2.5 bg-[#F1F0EA] border-t border-[#0F172A]/[0.08] shrink-0">
        <button
          type="button"
          onClick={handleCopyJson}
          className="w-full py-2 px-3 rounded-md bg-[#0F172A] hover:bg-[#1E293B] text-white text-[11px] font-semibold cursor-pointer transition-colors"
        >
          {copied ? 'Copied JSON' : 'Copy Debug Snapshot'}
        </button>
      </div>
    </aside>
  );
};
