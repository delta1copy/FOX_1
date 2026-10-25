import React, { useState } from 'react';
import {
  Layers, ShieldCheck, AlertTriangle, ExternalLink, Lock, CheckCircle2,
  XCircle, Info, RefreshCw, ToggleLeft, ToggleRight, Search, FileCode
} from 'lucide-react';
import { getToolRegistry, ToolRegistryItem } from '../utils/rules';

export const ToolRegistryView: React.FC = () => {
  const [tools, setTools] = useState<ToolRegistryItem[]>(() => getToolRegistry());
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedTool, setSelectedTool] = useState<ToolRegistryItem | null>(null);

  const categories = ['All', 'Browser Automation', 'Research & Intelligence', 'Aviation & Telemetry', 'Privacy & Ethics', 'Simulation & 3D', 'AI & Reasoning'];

  const filteredTools = tools.filter((tool) => {
    const matchesCat = filterCategory === 'All' || tool.category === filterCategory;
    const matchesQuery = tool.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         tool.purpose.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCat && matchesQuery;
  });

  const toggleToolEnabled = (id: string) => {
    setTools(prev => prev.map(t => {
      if (t.id === id) {
        if (t.compatibilityStatus === 'Excluded by Policy') {
          return t; // Policy cannot be overridden
        }
        return { ...t, isEnabled: !t.isEnabled };
      }
      return t;
    }));
  };

  return (
    <div className="h-full overflow-y-auto space-y-6 max-w-6xl mx-auto w-full pb-12 select-text">
      {/* Header Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-teal-950/40 via-cyan-950/30 to-slate-900 border border-teal-500/20 shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-3xl space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/20 border border-teal-500/30 text-teal-300 text-xs font-semibold">
            <Layers className="w-3.5 h-3.5" />
            <span>Capability Audit & Modular Tool Registry</span>
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">
            Tool & Capability Registry
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed font-normal">
            Modular registry of optional capabilities, evaluated open-source integrations (Obscura, Robin), public aviation telemetry (Airplanes.live), and documented policy decisions (FaceCheck.ID exclusion). Each tool discloses license, security risks, free-tier limits, and rollback steps.
          </p>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setFilterCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                filterCategory === cat
                  ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40 font-bold'
                  : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-3" />
          <input
            type="text"
            placeholder="Search tools & licenses..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-200 focus:outline-none focus:border-teal-500"
          />
        </div>
      </div>

      {/* Tool Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredTools.map((tool) => {
          const isPolicyExcluded = tool.compatibilityStatus === 'Excluded by Policy';
          return (
            <div
              key={tool.id}
              className={`p-5 rounded-2xl border transition-all flex flex-col justify-between space-y-4 ${
                isPolicyExcluded
                  ? 'bg-rose-950/15 border-rose-500/30'
                  : 'bg-slate-900/90 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                    {tool.category}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                      tool.healthStatus === 'Healthy'
                        ? 'bg-emerald-500/20 text-emerald-400'
                        : tool.healthStatus === 'Provider Notice / Cloud IP Limit'
                        ? 'bg-amber-500/20 text-amber-400'
                        : tool.healthStatus === 'Policy Excluded'
                        ? 'bg-rose-500/20 text-rose-400'
                        : 'bg-blue-500/20 text-blue-400'
                    }`}>
                      {tool.healthStatus}
                    </span>
                    {!isPolicyExcluded && (
                      <button
                        onClick={() => toggleToolEnabled(tool.id)}
                        className="text-slate-400 hover:text-white cursor-pointer"
                        title={tool.isEnabled ? 'Disable module' : 'Enable module'}
                      >
                        {tool.isEnabled ? (
                          <ToggleRight className="w-5 h-5 text-teal-400" />
                        ) : (
                          <ToggleLeft className="w-5 h-5 text-slate-600" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <h3 className="font-bold text-white text-base flex items-center gap-2">
                    <span>{tool.name}</span>
                    {isPolicyExcluded && (
                      <span className="text-xs text-rose-400 font-semibold">(Phase 9 Exclusion)</span>
                    )}
                  </h3>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    {tool.purpose}
                  </p>
                </div>

                <div className="space-y-1.5 text-[11px] pt-1">
                  <div className="flex items-center justify-between text-slate-400">
                    <span>License:</span>
                    <span className="text-slate-200 font-mono font-medium">{tool.license}</span>
                  </div>
                  <div className="flex items-center justify-between text-slate-400">
                    <span>Free Tier / Cost:</span>
                    <span className="text-emerald-400 font-medium">{tool.costAndFreeTier.split('.')[0]}</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between">
                <button
                  onClick={() => setSelectedTool(tool)}
                  className="text-xs text-teal-400 hover:underline flex items-center gap-1 cursor-pointer font-medium"
                >
                  <Info className="w-3.5 h-3.5" />
                  <span>Inspect Audit & Risks</span>
                </button>

                {tool.sourceRepoOrDocs.startsWith('http') && (
                  <a
                    href={tool.sourceRepoOrDocs}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs text-slate-400 hover:text-white flex items-center gap-1"
                  >
                    <span>Docs</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tool Deep Inspection Modal */}
      {selectedTool && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="font-bold text-white text-base">{selectedTool.name}</h3>
                <span className="text-xs text-slate-400 font-mono">{selectedTool.category}</span>
              </div>
              <button
                onClick={() => setSelectedTool(null)}
                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs leading-relaxed">
              <div>
                <span className="font-bold text-slate-300 block mb-0.5">Purpose & Architectural Role:</span>
                <p className="text-slate-400">{selectedTool.purpose}</p>
              </div>

              <div>
                <span className="font-bold text-slate-300 block mb-0.5">Runtime Requirements:</span>
                <p className="text-slate-400 font-mono bg-slate-950 p-2 rounded-lg border border-slate-800">
                  {selectedTool.runtimeRequirements}
                </p>
              </div>

              <div>
                <span className="font-bold text-slate-300 block mb-0.5">Security Risks & Controls:</span>
                <p className="text-slate-400 bg-slate-950 p-2 rounded-lg border border-slate-800">
                  {selectedTool.securityRisks}
                </p>
              </div>

              <div>
                <span className="font-bold text-slate-300 block mb-0.5">Cost & Free-Tier Limits:</span>
                <p className="text-emerald-400">{selectedTool.costAndFreeTier}</p>
              </div>

              <div>
                <span className="font-bold text-slate-300 block mb-0.5">Rollback & Reversal Procedure:</span>
                <p className="text-slate-400 font-mono bg-slate-950 p-2 rounded-lg border border-slate-800">
                  {selectedTool.rollbackInstructions}
                </p>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 flex justify-end">
              <button
                onClick={() => setSelectedTool(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Close Audit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
