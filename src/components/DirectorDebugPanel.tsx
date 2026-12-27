import React, { useState } from 'react';
import {
  ANTI_PLASTIC_PRESET,
  type CameraJumpPresetId,
  useDirectorStore,
} from '../store/useDirectorStore';
import { cameraTelemetry, useLibraryStore } from '../store/useLibraryStore';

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
      <span className="text-[#52525B] font-medium">{label}</span>
      <span className="font-mono text-[#18181B] font-semibold tabular-nums">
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
      className="w-full h-1.5 bg-zinc-200 rounded-full appearance-none cursor-pointer accent-[#18181B]"
    />
  </label>
);

interface ToggleHeaderProps {
  label: string;
  enabled: boolean;
  onToggle: (next: boolean) => void;
}

const ToggleHeader: React.FC<ToggleHeaderProps> = ({ label, enabled, onToggle }) => (
  <div className="flex items-center justify-between py-1">
    <span className="text-[11px] font-semibold text-[#18181B]">{label}</span>
    <button
      type="button"
      onClick={() => onToggle(!enabled)}
      className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold cursor-pointer transition-colors ${
        enabled
          ? 'bg-[#ECFDF5] text-[#065F46]'
          : 'bg-zinc-200 text-[#52525B]'
      }`}
    >
      {enabled ? 'ON' : 'OFF'}
    </button>
  </div>
);

const PRESET_BUTTONS: Array<{ id: CameraJumpPresetId; label: string }> = [
  { id: '1f_hero', label: '1F' },
  { id: '2f_hero', label: '2F' },
  { id: '3f_hero', label: '3F' },
  { id: '4f_hero', label: '4F' },
  { id: '5f_hero', label: '5F' },
  { id: '6f_hero', label: '6F' },
  { id: '7f_hero', label: '7F' },
  { id: '8f_hero', label: '8F' },
  { id: '9f_hero', label: '9F' },
  { id: '10f_hero', label: '10F' },
  { id: '2f_closeup', label: '2F Close' },
  { id: '1f_low', label: '1F Low' },
  { id: '2f_low', label: '2F Low' },
  { id: '10f_low', label: '10F Low' },
  { id: 'unlock', label: 'Free' },
];

export const DirectorDebugPanel: React.FC = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [copied, setCopied] = useState(false);

  const settings = useDirectorStore((s) => s.settings);
  const updateSetting = useDirectorStore((s) => s.updateSetting);
  const applyPreset = useDirectorStore((s) => s.applyPreset);
  const resetSettings = useDirectorStore((s) => s.resetSettings);
  const requestCameraJump = useDirectorStore((s) => s.requestCameraJump);
  const currentFloorIndex = useLibraryStore((s) => s.currentFloorIndex);

  const handleCopyJson = async () => {
    const payload = {
      floorIndex: currentFloorIndex,
      altitudeY: Number(cameraTelemetry.altitudeY.toFixed(2)),
      settings,
    };
    try {
      await navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked in non-secure context; fallback ignored
    }
  };

  if (collapsed) {
    return (
      <div className="fixed top-[92px] left-4 z-40 tabular-nums">
        <button
          type="button"
          onClick={() => setCollapsed(false)}
          className="bg-white border-t-[3px] border-[#DC2626] shadow-[0_4px_12px_rgba(24,24,27,0.10),0_1px_3px_rgba(24,24,27,0.06)] rounded-md px-3.5 py-2 text-xs font-semibold text-[#18181B] hover:bg-[#FAF9F5] cursor-pointer flex items-center gap-2"
        >
          <span className="font-mono text-[#DC2626] text-[10px] font-bold">DEBUG</span>
          <span>Director Panel · 展开</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      aria-label="Director Control Panel"
      className="fixed top-[92px] left-4 z-40 w-[328px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-158px)] flex flex-col bg-white border-t-[3px] border-[#DC2626] shadow-[0_8px_24px_rgba(24,24,27,0.12),0_2px_6px_rgba(24,24,27,0.06)] rounded-lg overflow-hidden tabular-nums"
    >
      {/* Header */}
      <div className="px-3.5 py-2.5 bg-[#F5F4F0] border-b border-zinc-200/80 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <div className="text-[10px] font-mono font-bold tracking-wider uppercase text-[#DC2626]">
            Director Console
          </div>
          <div className="text-xs font-bold text-[#18181B] truncate">
            光影 / 后处理 / PBR 实时调校
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed(true)}
          className="px-2 py-1 rounded bg-white text-[11px] font-medium text-[#52525B] hover:text-[#18181B] cursor-pointer shrink-0 shadow-[0_1px_2px_rgba(24,24,27,0.06)]"
        >
          收起
        </button>
      </div>

      {/* Scrollable Control Chunks (single-layer divisions, zero card-in-card) */}
      <div className="flex-1 overflow-y-auto divide-y divide-zinc-200/80 text-xs">
        {/* Chunk 1: Camera Presets & Diagnostics */}
        <section className="p-3.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525B]">
              01 · Camera Presets
            </span>
            <button
              type="button"
              onClick={() => updateSetting('wireframeMode', !settings.wireframeMode)}
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold cursor-pointer ${
                settings.wireframeMode
                  ? 'bg-[#FEF2F2] text-[#991B1B]'
                  : 'bg-[#F5F4F0] text-[#52525B]'
              }`}
            >
              Wireframe: {settings.wireframeMode ? 'ON' : 'OFF'}
            </button>
          </div>
          <div className="grid grid-cols-5 gap-1">
            {PRESET_BUTTONS.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => requestCameraJump(btn.id)}
                className="px-1.5 py-1.5 rounded bg-[#F5F4F0] hover:bg-zinc-200/80 text-[10px] font-mono font-medium text-[#18181B] cursor-pointer text-center"
              >
                {btn.label}
              </button>
            ))}
          </div>
        </section>

        {/* Chunk 2: Lighting & Atmosphere */}
        <section className="p-3.5 space-y-1">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525B] mb-1">
            02 · Lighting &amp; Atmosphere
          </div>
          <SliderRow
            label="Hemisphere Light"
            value={settings.hemiIntensity}
            min={0}
            max={2}
            step={0.02}
            onChange={(v) => updateSetting('hemiIntensity', v)}
          />
          <SliderRow
            label="Key Dir Multiplier"
            value={settings.dirIntensityScale}
            min={0.2}
            max={2.2}
            step={0.05}
            suffix="x"
            onChange={(v) => updateSetting('dirIntensityScale', v)}
          />
          <SliderRow
            label="Rim Multiplier"
            value={settings.rimIntensityScale}
            min={0}
            max={2.2}
            step={0.05}
            suffix="x"
            onChange={(v) => updateSetting('rimIntensityScale', v)}
          />
          <SliderRow
            label="Env HDRI Intensity"
            value={settings.envIntensity}
            min={0}
            max={1.8}
            step={0.02}
            onChange={(v) => updateSetting('envIntensity', v)}
          />
          <SliderRow
            label="Fog Density Scale"
            value={settings.fogDensityScale}
            min={0}
            max={2.5}
            step={0.05}
            suffix="x"
            onChange={(v) => updateSetting('fogDensityScale', v)}
          />
          <SliderRow
            label="Key Sun Azimuth"
            value={settings.dirAzimuthDeg}
            min={0}
            max={360}
            step={1}
            decimals={0}
            suffix="°"
            onChange={(v) => updateSetting('dirAzimuthDeg', v)}
          />
          <SliderRow
            label="Key Sun Elevation"
            value={settings.dirElevationDeg}
            min={10}
            max={88}
            step={1}
            decimals={0}
            suffix="°"
            onChange={(v) => updateSetting('dirElevationDeg', v)}
          />
        </section>

        {/* Chunk 3: Postprocessing */}
        <section className="p-3.5 space-y-2">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525B]">
            03 · Postprocessing
          </div>

          <div className="py-1 border-b border-zinc-100">
            <ToggleHeader
              label="N8AO Ambient Occlusion"
              enabled={settings.n8aoEnabled}
              onToggle={(v) => updateSetting('n8aoEnabled', v)}
            />
            {settings.n8aoEnabled && (
              <>
                <SliderRow
                  label="AO Intensity"
                  value={settings.n8aoIntensity}
                  min={0.2}
                  max={4}
                  step={0.05}
                  onChange={(v) => updateSetting('n8aoIntensity', v)}
                />
                <SliderRow
                  label="AO Radius"
                  value={settings.n8aoRadius}
                  min={0.2}
                  max={3}
                  step={0.05}
                  onChange={(v) => updateSetting('n8aoRadius', v)}
                />
              </>
            )}
          </div>

          <div className="py-1 border-b border-zinc-100">
            <ToggleHeader
              label="Depth of Field (Blur Check)"
              enabled={settings.dofEnabled}
              onToggle={(v) => updateSetting('dofEnabled', v)}
            />
            {settings.dofEnabled && (
              <>
                <SliderRow
                  label="Focus Distance"
                  value={settings.dofFocusDistance}
                  min={2}
                  max={40}
                  step={0.5}
                  decimals={1}
                  suffix="m"
                  onChange={(v) => updateSetting('dofFocusDistance', v)}
                />
                <SliderRow
                  label="Focus Range"
                  value={settings.dofFocusRange}
                  min={2}
                  max={50}
                  step={1}
                  decimals={0}
                  suffix="m"
                  onChange={(v) => updateSetting('dofFocusRange', v)}
                />
                <SliderRow
                  label="Bokeh Scale"
                  value={settings.dofBokehScale}
                  min={0}
                  max={4}
                  step={0.05}
                  onChange={(v) => updateSetting('dofBokehScale', v)}
                />
              </>
            )}
          </div>

          <div className="py-1 border-b border-zinc-100">
            <ToggleHeader
              label="Selective Bloom"
              enabled={settings.bloomEnabled}
              onToggle={(v) => updateSetting('bloomEnabled', v)}
            />
            {settings.bloomEnabled && (
              <>
                <SliderRow
                  label="Luminance Threshold"
                  value={settings.bloomThreshold}
                  min={0.6}
                  max={2.0}
                  step={0.02}
                  onChange={(v) => updateSetting('bloomThreshold', v)}
                />
                <SliderRow
                  label="Bloom Intensity"
                  value={settings.bloomIntensity}
                  min={0}
                  max={1.5}
                  step={0.02}
                  onChange={(v) => updateSetting('bloomIntensity', v)}
                />
              </>
            )}
          </div>

          <div className="py-1 border-b border-zinc-100">
            <ToggleHeader
              label="GodRays"
              enabled={settings.godRaysEnabled}
              onToggle={(v) => updateSetting('godRaysEnabled', v)}
            />
            {settings.godRaysEnabled && (
              <>
                <SliderRow
                  label="Weight"
                  value={settings.godRaysWeight}
                  min={0}
                  max={0.8}
                  step={0.01}
                  onChange={(v) => updateSetting('godRaysWeight', v)}
                />
                <SliderRow
                  label="Exposure"
                  value={settings.godRaysExposure}
                  min={0}
                  max={1.0}
                  step={0.02}
                  onChange={(v) => updateSetting('godRaysExposure', v)}
                />
              </>
            )}
          </div>

          <div className="py-1">
            <SliderRow
              label="Vignette Darkness"
              value={settings.vignetteDarkness}
              min={0}
              max={0.8}
              step={0.02}
              onChange={(v) => updateSetting('vignetteDarkness', v)}
            />
          </div>
        </section>

        {/* Chunk 4: Core PBR Materials & Lens */}
        <section className="p-3.5 space-y-1">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#52525B] mb-1">
            04 · Core PBR Materials &amp; Lens
          </div>
          <SliderRow
            label="Oak Roughness"
            value={settings.oakRoughness}
            min={0.2}
            max={1.0}
            step={0.01}
            onChange={(v) => updateSetting('oakRoughness', v)}
          />
          <SliderRow
            label="Oak Bump Scale"
            value={settings.oakBumpScale}
            min={0}
            max={0.08}
            step={0.002}
            decimals={3}
            onChange={(v) => updateSetting('oakBumpScale', v)}
          />
          <SliderRow
            label="Travertine Roughness"
            value={settings.travertineRoughness}
            min={0.3}
            max={1.0}
            step={0.01}
            onChange={(v) => updateSetting('travertineRoughness', v)}
          />
          <SliderRow
            label="Travertine Bump Scale"
            value={settings.travertineBumpScale}
            min={0}
            max={0.08}
            step={0.002}
            decimals={3}
            onChange={(v) => updateSetting('travertineBumpScale', v)}
          />
          <SliderRow
            label="Brass Roughness"
            value={settings.brassRoughness}
            min={0.08}
            max={0.8}
            step={0.01}
            onChange={(v) => updateSetting('brassRoughness', v)}
          />
          <SliderRow
            label="Brass Metalness"
            value={settings.brassMetalness}
            min={0.2}
            max={1.0}
            step={0.01}
            onChange={(v) => updateSetting('brassMetalness', v)}
          />
          <SliderRow
            label="Camera FOV"
            value={settings.cameraFov}
            min={28}
            max={72}
            step={1}
            decimals={0}
            suffix="°"
            onChange={(v) => updateSetting('cameraFov', v)}
          />
        </section>
      </div>

      {/* Sticky Footer Actions */}
      <div className="p-2.5 bg-[#F5F4F0] border-t border-zinc-200/80 flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleCopyJson}
          className="flex-1 py-2 px-2.5 rounded bg-[#18181B] hover:bg-zinc-800 text-white text-[11px] font-semibold cursor-pointer transition-colors"
        >
          {copied ? 'Copied JSON' : 'Copy Settings as JSON'}
        </button>
        <button
          type="button"
          onClick={() => applyPreset(ANTI_PLASTIC_PRESET)}
          className="py-2 px-2.5 rounded bg-[#ECFDF5] text-[#065F46] hover:bg-[#D1FAE5] text-[11px] font-semibold cursor-pointer transition-colors"
        >
          Anti-Plastic
        </button>
        <button
          type="button"
          onClick={resetSettings}
          className="py-2 px-2.5 rounded bg-white text-[#52525B] hover:text-[#18181B] text-[11px] font-medium cursor-pointer shadow-sm"
        >
          Reset
        </button>
      </div>
    </aside>
  );
};
