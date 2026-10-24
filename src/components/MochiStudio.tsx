import React, { useState } from 'react';
import { MochiPuffCanvas } from './MochiPuffCanvas';
import { Sparkles, Sliders, Activity, Hand, Palette, Info } from 'lucide-react';
import { getMochiPuffPresets } from '../utils/rules';

interface MochiStudioProps {
  onMochiCommand?: (cmd: string) => void;
}

export const MochiStudio: React.FC<MochiStudioProps> = () => {
  const [activePreset, setActivePreset] = useState('sakura-mochi');
  const presets = getMochiPuffPresets();
  const current = presets.find((p) => p.id === activePreset) || presets[0];

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-xl overflow-hidden">
      {/* Top Header */}
      <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-pink-500/20 text-pink-300 border border-pink-500/30">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <span>Mochi-Puff 3D Studio</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-pink-500/20 text-pink-300 border border-pink-500/30">
                Interactive Three.js Simulation
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Interactive physical soft-body companion, GPU fur layer shaders, and custom environment themes
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-400 font-mono text-[11px]">Theme:</span>
          <span className="px-2.5 py-1 rounded-xl bg-pink-500/20 text-pink-300 font-semibold border border-pink-500/30">
            {current.name}
          </span>
        </div>
      </div>

      {/* Main Studio Area */}
      <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* 3D Viewport */}
        <div className="flex-1 p-4 relative flex flex-col items-center justify-center min-h-[350px]">
          <MochiPuffCanvas
            currentPresetId={activePreset}
            onPresetChange={(id) => setActivePreset(id)}
            interactive={true}
          />
        </div>

        {/* Sidebar Controls */}
        <div className="w-full md:w-80 p-4 bg-slate-900/60 border-t md:border-t-0 md:border-l border-slate-800 space-y-4 overflow-y-auto">
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-300 flex items-center gap-1.5 uppercase tracking-wider">
              <Palette className="w-3.5 h-3.5 text-pink-400" />
              <span>Theme Presets ({presets.length})</span>
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {presets.map((preset) => (
                <button
                  key={preset.id}
                  onClick={() => setActivePreset(preset.id)}
                  className={`p-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                    activePreset === preset.id
                      ? 'bg-pink-500/20 text-white border-pink-500 shadow-sm shadow-pink-500/20'
                      : 'bg-slate-900/90 text-slate-400 hover:text-slate-200 border-slate-800 hover:bg-slate-800'
                  }`}
                  aria-label={`Select ${preset.name} theme`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <div
                      className="w-3 h-3 rounded-full border border-white/20"
                      style={{ backgroundColor: preset.bodyColor }}
                    />
                    <span className="font-semibold truncate">{preset.name}</span>
                  </div>
                  <span className="text-[10px] text-slate-500 block truncate">{preset.environmentName}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Technical Shader & Simulation Specs */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-2">
            <h4 className="font-bold text-slate-300 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-pink-400" />
              <span>Three.js Simulation Specs</span>
            </h4>
            <ul className="space-y-1.5 text-[11px] text-slate-400">
              <li>• <strong>Shell Fur Shaders:</strong> 6 concentric layers with transparency falloff.</li>
              <li>• <strong>Squash & Stretch:</strong> Damped spring harmonic oscillator on click / Boop.</li>
              <li>• <strong>Resource Lifecycle:</strong> Full memory disposal on teardown.</li>
              <li>• <strong>Performance Budget:</strong> Under 15 draw calls for headless 60 FPS safety.</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};
