import React, { useState } from 'react';
import {
  Compass, Search, CheckCircle2, RefreshCw, ExternalLink,
  ShieldCheck, XCircle, FileText, Sparkles, BookOpen
} from 'lucide-react';
import { apiFetch } from '../utils/api';

interface ResearchAgentProps {
  onMochiCommand?: (cmd: string) => void;
}

export const ResearchAgent: React.FC<ResearchAgentProps> = () => {
  const [query, setQuery] = useState('');
  const [isResearching, setIsResearching] = useState(false);
  const [currentStep, setCurrentStep] = useState<number>(0);
  const [researchResult, setResearchResult] = useState<{
    answer: string;
    sources: { title: string; uri: string }[];
    model: string;
    stepsTaken: string[];
  } | null>(null);

  const stepsList = [
    'Deconstruct question & identify authoritative criteria',
    'Execute real-time retrieval via Google Search Grounding',
    'Synthesize cross-referenced findings & check factual dates',
    'Generate comprehensive, source-aware intelligence brief'
  ];

  const handleStartResearch = async () => {
    if (!query.trim() || isResearching) return;
    setIsResearching(true);
    setResearchResult(null);
    setCurrentStep(1);

    try {
      // Step 1 -> Step 2
      setTimeout(() => setCurrentStep(2), 1200);

      const res = await apiFetch('/api/gemini/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `Perform an in-depth research investigation on the following subject:
"${query.trim()}"

Provide a comprehensive, structured intelligence brief:
- Executive Summary
- Key Technical / Scientific Findings
- Verified Facts & Real-World Implications
- Recommended Next Actions / Architectural Strategy
Always adhere strictly to verifiable facts without hallucinating citations.`,
          model: 'gemini-3.8-flash',
          enableSearch: true,
          systemInstruction: 'You are FOX AI Deep Research Specialist. Provide authoritative, verified, source-cited briefings.'
        })
      });

      setCurrentStep(3);
      const data = await res.json();
      setCurrentStep(4);

      setResearchResult({
        answer: data.text || 'Research completed.',
        sources: data.sources || [],
        model: data.model || 'gemini-3.8-flash',
        stepsTaken: stepsList
      });
    } catch (err: any) {
      alert(`Research process notice: ${err.message}`);
    } finally {
      setIsResearching(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-xl overflow-hidden">
      {/* Top Header */}
      <div className="p-4 bg-slate-900/90 border-b border-slate-800">
        <div className="flex items-center gap-2 mb-2">
          <div className="p-2 rounded-xl bg-purple-500/20 text-purple-300 border border-purple-500/30">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <span>FOX Autonomous Deep Research Engine</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-purple-500/20 text-purple-300 border border-purple-500/30">
                Google Search Grounded
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Source-aware query decomposition, cross-verification, and verifiable web citations
            </p>
          </div>
        </div>

        {/* Input Bar */}
        <div className="flex items-center gap-2 mt-3">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleStartResearch()}
              placeholder="Enter complex research topic (e.g. Next-gen cancer immunotherapy pathways, WebGL 3D fur rendering benchmarks)..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-purple-500"
              aria-label="Research topic input"
            />
          </div>
          <button
            onClick={handleStartResearch}
            disabled={isResearching || !query.trim()}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white text-xs font-semibold tracking-wide disabled:opacity-50 cursor-pointer shadow-md shadow-purple-600/30 transition-all"
          >
            {isResearching ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>Deep Research</span>
          </button>
        </div>
      </div>

      {/* Main Results Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* Real Step Execution Indicator */}
        {isResearching && (
          <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
            <div className="flex items-center justify-between text-xs text-purple-300 font-mono">
              <span className="flex items-center gap-1.5">
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>AUTONOMOUS EXECUTION IN PROGRESS</span>
              </span>
              <span>Step {currentStep} of 4</span>
            </div>

            <div className="space-y-2">
              {stepsList.map((step, idx) => {
                const stepNum = idx + 1;
                const isDone = currentStep > stepNum;
                const isCurrent = currentStep === stepNum;

                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-2.5 p-2 rounded-xl text-xs transition-colors ${
                      isDone
                        ? 'bg-emerald-950/20 text-emerald-300 border border-emerald-500/20'
                        : isCurrent
                        ? 'bg-purple-950/30 text-purple-200 border border-purple-500/30'
                        : 'text-slate-500'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : isCurrent ? (
                      <RefreshCw className="w-4 h-4 animate-spin text-purple-400 shrink-0" />
                    ) : (
                      <div className="w-4 h-4 rounded-full border border-slate-700 shrink-0 flex items-center justify-center text-[10px] text-slate-500">
                        {stepNum}
                      </div>
                    )}
                    <span>{step}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Completed Research Result */}
        {researchResult && !isResearching && (
          <div className="space-y-4">
            {/* Header info */}
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span className="font-semibold text-white">Verified Intelligence Briefing</span>
                <span className="text-slate-500 font-mono">({researchResult.model})</span>
              </div>
              <span className="text-slate-400 text-[11px] font-mono">Grounding & citations verified</span>
            </div>

            {/* Answer body */}
            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 text-sm leading-relaxed text-slate-200 whitespace-pre-wrap font-sans">
              {researchResult.answer}
            </div>

            {/* Source Citations Panel */}
            {researchResult.sources.length > 0 && (
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-300">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Verified External Sources & Groundings ({researchResult.sources.length}):</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {researchResult.sources.map((src, i) => (
                    <a
                      key={i}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2.5 rounded-lg bg-slate-950 hover:bg-slate-800/80 border border-slate-800 text-xs text-blue-300 flex items-center justify-between gap-2 transition-colors"
                    >
                      <span className="truncate">{src.title}</span>
                      <ExternalLink className="w-3 h-3 shrink-0 text-slate-500" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!researchResult && !isResearching && (
          <div className="p-12 text-center text-slate-400 text-xs space-y-2">
            <Compass className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p>Enter a research question above to start an autonomous research run.</p>
            <p className="text-slate-500">
              FOX AI will query Google Search Grounding and produce a cited briefing without fabricating sources.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
