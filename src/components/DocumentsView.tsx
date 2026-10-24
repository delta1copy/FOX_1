import React, { useState } from 'react';
import { FileText, Upload, Sparkles, Copy, Check, Search, Download } from 'lucide-react';
import { extractSkillsFromText } from '../utils/rules';

export const DocumentsView: React.FC = () => {
  const [docContent, setDocContent] = useState<string>(() => {
    return localStorage.getItem('fox_ai_saved_doc') || `FOX AI System Architecture Document
Version: 2.4.0 (Autonomous Agent & Career Intelligence Suite)

1. Executive Architecture Overview
FOX AI operates as a unified personal intelligence platform combining full-stack TypeScript microservices, Gemini API neural reasoning (Gemini 4 Argon, Gemini 3.8 Flash, Gemini 3.1 Flash-Lite, and Gemini 3.8 Flash TTS), real-time Live API voice streaming, and an interactive 3D WebGL Mochi-Puff companion.

2. Zero-Trust Security Controls
- Server-Side Request Forgery (SSRF) protection blocks private IPv4 subnets (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 127.0.0.1, and cloud metadata 169.254.169.254).
- Attribute-Based Access Control (ABAC) in Firebase Firestore enforces user ID ownership on every document read and write.

3. Truthful Career & Job Tailoring Engine
Resume extraction operates strictly on candidate-provided facts without hallucinating unearned degrees, fake companies, or fabricated certifications.`;
  });

  const [copied, setCopied] = useState(false);
  const [analysis, setAnalysis] = useState<string | null>(null);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setDocContent(content);
        localStorage.setItem('fox_ai_saved_doc', content);
      }
    };
    reader.readAsText(file);
  };

  const handleAnalyze = () => {
    const skills = extractSkillsFromText(docContent);
    const wordCount = docContent.split(/\s+/).filter(Boolean).length;
    const lines = docContent.split('\n').length;
    setAnalysis(`Document Analysis Summary:\n• Word Count: ${wordCount} words\n• Line Count: ${lines} lines\n• Extracted Technical Keywords: ${skills.join(', ') || 'None'}`);
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-xl overflow-hidden">
      <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-blue-500/20 text-blue-300 border border-blue-500/30">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Document & File Inspector</h2>
            <p className="text-xs text-slate-400">Inspect, analyze, and extract structure from uploaded text & documents</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-white font-medium cursor-pointer border border-slate-700 transition-colors">
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Document</span>
            <input type="file" accept=".txt,.md,.json,.csv" onChange={handleFileUpload} className="hidden" />
          </label>
          <button
            onClick={handleAnalyze}
            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Analyze</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {analysis && (
          <div className="p-4 rounded-xl bg-blue-950/30 border border-blue-500/30 text-xs font-mono text-blue-200 whitespace-pre-wrap">
            {analysis}
          </div>
        )}

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>DOCUMENT CONTENT:</span>
            <button
              onClick={() => {
                navigator.clipboard.writeText(docContent);
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
              className="hover:text-white flex items-center gap-1 cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <textarea
            value={docContent}
            onChange={(e) => {
              setDocContent(e.target.value);
              localStorage.setItem('fox_ai_saved_doc', e.target.value);
            }}
            rows={18}
            className="w-full p-4 rounded-xl bg-slate-900 border border-slate-800 font-mono text-xs text-slate-200 leading-relaxed outline-none focus:border-blue-500"
            aria-label="Document Content Area"
          />
        </div>
      </div>
    </div>
  );
};
