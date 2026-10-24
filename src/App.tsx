/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Compass, MessageSquare, Briefcase, CheckSquare, FlaskConical,
  Sparkles, FileText, History, Settings, Bot, Hand, ShieldCheck,
  ChevronRight, Heart, Activity, Play, ArrowUpRight
} from 'lucide-react';
import { IntroScreen } from './components/IntroScreen';
import { MochiPuffCanvas } from './components/MochiPuffCanvas';
import { AskFoxChat } from './components/AskFoxChat';
import { ResearchAgent } from './components/ResearchAgent';
import { ResumeWorkspace } from './components/ResumeWorkspace';
import { ApplicationTracker, TrackedApplication } from './components/ApplicationTracker';
import { ScienceWorkbench } from './components/ScienceWorkbench';
import { MochiStudio } from './components/MochiStudio';
import { DocumentsView } from './components/DocumentsView';
import { TaskHistoryView } from './components/TaskHistoryView';
import { SettingsModal } from './components/SettingsModal';
import { auth, db } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';

type NavigationTab =
  | 'home'
  | 'chat'
  | 'research'
  | 'resume'
  | 'tracker'
  | 'science'
  | 'studio'
  | 'documents'
  | 'history';

export default function App() {
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') !== '1';
  });

  const [activeTab, setActiveTab] = useState<NavigationTab>('home');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [mochiPreset, setMochiPreset] = useState('sakura-mochi');

  // Tracked Job Applications State
  const [applications, setApplications] = useState<TrackedApplication[]>(() => {
    try {
      const saved = localStorage.getItem('fox_ai_tracked_apps');
      if (saved) return JSON.parse(saved);
    } catch {}
    return [
      {
        id: 'app-1',
        company: 'Anthropic',
        role: 'Full-Stack Systems Engineer',
        jobUrl: 'https://anthropic.com/careers',
        status: 'Resume Ready',
        matchScore: 92,
        dateCreated: 'Oct 24, 2026',
        notes: 'Tailored resume generated emphasizing Three.js graphics and cybersecurity ABAC.'
      },
      {
        id: 'app-2',
        company: 'DeepMind',
        role: 'Bioinformatics Research Engineer',
        jobUrl: 'https://deepmind.google/careers',
        status: 'Awaiting Review',
        matchScore: 88,
        dateCreated: 'Oct 23, 2026',
        notes: 'Science workbench metrics aligned with UniProt and AlphaFold integration.'
      }
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem('fox_ai_tracked_apps', JSON.stringify(applications));
    } catch {}
  }, [applications]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
    });
    return () => unsub();
  }, []);

  const handleAddTrackedJob = (job: {
    company: string;
    role: string;
    jobUrl?: string;
    matchScore: number;
    tailoredResume: string;
    coverLetter: string;
  }) => {
    const newRecord: TrackedApplication = {
      id: `app-${Date.now()}`,
      company: job.company,
      role: job.role,
      jobUrl: job.jobUrl,
      status: 'Resume Ready',
      matchScore: job.matchScore,
      tailoredResume: job.tailoredResume,
      coverLetter: job.coverLetter,
      dateCreated: new Date().toLocaleDateString(),
      notes: 'Added from FOX AI Resume Co-Pilot.'
    };
    setApplications((prev) => [newRecord, ...prev]);
  };

  const handleUpdateApplication = (updated: TrackedApplication) => {
    setApplications((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  };

  const handleDeleteApplication = (id: string) => {
    setApplications((prev) => prev.filter((item) => item.id !== id));
  };

  const handleMochiCommand = (cmd: string) => {
    const lower = cmd.toLowerCase();
    if (lower.includes('golden') || lower.includes('fluff')) setMochiPreset('golden-fluff');
    else if (lower.includes('midnight') || lower.includes('velvet')) setMochiPreset('midnight-velvet');
    else if (lower.includes('matcha')) setMochiPreset('matcha-puff');
    else if (lower.includes('sakura')) setMochiPreset('sakura-mochi');
    else if (lower.includes('cloud')) setMochiPreset('cloud-sky');
    else if (lower.includes('studio') || lower.includes('cyclorama')) setMochiPreset('studio-cyclorama');
    else if (lower.includes('cozy') || lower.includes('desk')) setMochiPreset('cozy-desk');
    else if (lower.includes('ar') || lower.includes('live')) setMochiPreset('live-ar-view');
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-950 font-sans text-slate-100 antialiased select-none">
      {/* 5-second Pink Mochi-Puff Introduction Experience */}
      {showIntro && <IntroScreen onComplete={() => setShowIntro(false)} />}

      {/* Main Workspace Layout */}
      <div className="flex h-full w-full overflow-hidden">
        {/* Left Collapsible Navigation Sidebar */}
        <aside
          className="w-64 bg-slate-900/95 border-r border-slate-800/90 flex flex-col shrink-0 z-20"
          aria-label="Main Navigation Sidebar"
        >
          {/* Brand Identity & Cute Mochi Header */}
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-pink-500 to-rose-400 flex items-center justify-center shadow-lg shadow-pink-500/30 text-white font-black text-sm">
                🦊
              </div>
              <div>
                <h1 className="font-extrabold tracking-tight text-sm text-white flex items-center gap-1.5">
                  <span>FOX AI</span>
                  <span className="px-1.5 py-0.2 rounded text-[10px] bg-pink-500/20 text-pink-300 font-mono font-bold">
                    v2.4
                  </span>
                </h1>
                <p className="text-[10px] text-slate-400 font-medium">Autonomous Intelligence</p>
              </div>
            </div>

            <button
              onClick={() => setIsSettingsOpen(true)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Settings & Accounts"
              aria-label="Open Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="flex-1 overflow-y-auto p-2 space-y-1 text-xs">
            <button
              onClick={() => setActiveTab('home')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'home'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Bot className="w-4 h-4 text-pink-400" />
              <span>1. Home Command Center</span>
            </button>

            <button
              onClick={() => setActiveTab('chat')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <MessageSquare className="w-4 h-4 text-blue-400" />
              <span>2. Ask FOX (Chat & Voice)</span>
            </button>

            <button
              onClick={() => setActiveTab('research')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'research'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Compass className="w-4 h-4 text-purple-400" />
              <span>3. Deep Research Agent</span>
            </button>

            <button
              onClick={() => setActiveTab('resume')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'resume'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Briefcase className="w-4 h-4 text-pink-400" />
              <span>4. Resume & Jobs Co-Pilot</span>
            </button>

            <button
              onClick={() => setActiveTab('tracker')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'tracker'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center gap-3">
                <CheckSquare className="w-4 h-4 text-emerald-400" />
                <span>5. Application Tracker</span>
              </div>
              <span className="px-1.5 py-0.2 rounded-full bg-slate-800 text-[10px] font-mono text-slate-300">
                {applications.length}
              </span>
            </button>

            <button
              onClick={() => setActiveTab('science')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'science'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <FlaskConical className="w-4 h-4 text-teal-400" />
              <span>6. Science Workbench</span>
            </button>

            <button
              onClick={() => setActiveTab('studio')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'studio'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Sparkles className="w-4 h-4 text-rose-400" />
              <span>7. Mochi-Puff 3D Studio</span>
            </button>

            <button
              onClick={() => setActiveTab('documents')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'documents'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <FileText className="w-4 h-4 text-cyan-400" />
              <span>8. Documents Inspector</span>
            </button>

            <button
              onClick={() => setActiveTab('history')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <History className="w-4 h-4 text-indigo-400" />
              <span>9. Task History</span>
            </button>
          </nav>

          {/* Compact Mini Mochi-Puff Companion View */}
          <div className="p-3 border-t border-slate-800 bg-slate-950/60">
            <div className="flex items-center justify-between text-[11px] mb-2 font-mono text-slate-400">
              <span className="flex items-center gap-1.5">
                <Heart className="w-3 h-3 text-pink-400 fill-pink-400" />
                <span>MOCHI-PUFF</span>
              </span>
              <span className="text-emerald-400">ONLINE</span>
            </div>
            <div className="w-full h-28 rounded-xl overflow-hidden border border-slate-800 relative bg-slate-900">
              <MochiPuffCanvas currentPresetId={mochiPreset} interactive={false} />
            </div>
          </div>
        </aside>

        {/* Right Main Content Viewport */}
        <main className="flex-1 flex flex-col h-full overflow-hidden p-4 bg-slate-950">
          {/* TAB 1: HOME COMMAND CENTER */}
          {activeTab === 'home' && (
            <div className="h-full overflow-y-auto space-y-4 max-w-6xl mx-auto w-full">
              {/* Hero Banner */}
              <div className="p-6 rounded-2xl bg-gradient-to-r from-pink-950/40 via-purple-950/30 to-slate-900 border border-pink-500/20 shadow-xl relative overflow-hidden">
                <div className="relative z-10 max-w-2xl space-y-2">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pink-500/20 border border-pink-500/30 text-pink-300 text-xs font-semibold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Gemini Neural Intelligence + 3D Mochi-Puff</span>
                  </div>
                  <h2 className="text-2xl font-black text-white tracking-tight">
                    Welcome to <span className="text-pink-400">FOX AI</span> Agent Studio
                  </h2>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Your autonomous research engine, scientific workbench, and responsible career co-pilot.
                    Ask questions, verify literature facts, inspect documents, or tailor your resume truthfully for your next role.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      onClick={() => setActiveTab('chat')}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-xs font-bold text-white shadow-lg shadow-pink-600/30 transition-all cursor-pointer"
                    >
                      <span>Start Asking FOX</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setActiveTab('resume')}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer"
                    >
                      <Briefcase className="w-3.5 h-3.5" />
                      <span>Analyze a Job Link</span>
                    </button>
                    <button
                      onClick={() => setActiveTab('science')}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-teal-300 transition-colors cursor-pointer"
                    >
                      <FlaskConical className="w-3.5 h-3.5" />
                      <span>Explore Science Skills</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 3-Column Core Capabilities Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Card 1: Intelligent Agent & Chat */}
                <div
                  onClick={() => setActiveTab('chat')}
                  className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-pink-500/40 transition-all cursor-pointer space-y-3 group shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <div className="p-2.5 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30">
                      <MessageSquare className="w-5 h-5" />
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-pink-400 transition-colors" />
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-base">Gemini Chat & Voice</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Multi-turn conversations with Gemini 4 Argon (High Thinking), Gemini 3.8 Flash, Google Search Grounding, and TTS audio.
                    </p>
                  </div>
                  <div className="text-[11px] font-mono text-pink-400 pt-1">
                    Models: Flash • Argon • Lite • TTS
                  </div>
                </div>

                {/* Card 2: Truthful Resume & Jobs */}
                <div
                  onClick={() => setActiveTab('resume')}
                  className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-pink-500/40 transition-all cursor-pointer space-y-3 group shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <div className="p-2.5 rounded-xl bg-pink-500/20 text-pink-400 border border-pink-500/30">
                      <Briefcase className="w-5 h-5" />
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-pink-400 transition-colors" />
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-base">Resume & Job Co-Pilot</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Paste job URLs or descriptions, calculate ATS match scores, generate tailored resumes, and track applications responsibly.
                    </p>
                  </div>
                  <div className="text-[11px] font-mono text-emerald-400 pt-1">
                    {applications.length} Tracked Applications
                  </div>
                </div>

                {/* Card 3: Science Skills Workbench */}
                <div
                  onClick={() => setActiveTab('science')}
                  className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-teal-500/40 transition-all cursor-pointer space-y-3 group shadow-lg"
                >
                  <div className="flex items-center justify-between">
                    <div className="p-2.5 rounded-xl bg-teal-500/20 text-teal-400 border border-teal-500/30">
                      <FlaskConical className="w-5 h-5" />
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-slate-500 group-hover:text-teal-400 transition-colors" />
                  </div>
                  <div>
                    <h3 className="font-bold text-white text-base">DeepMind Science Skills</h3>
                    <p className="text-xs text-slate-400 mt-1">
                      Bioinformatics and chemistry queries across PubChem, RCSB PDB, UniProt sequences, and ClinicalTrials.gov.
                    </p>
                  </div>
                  <div className="text-[11px] font-mono text-teal-400 pt-1">
                    AlphaFold DB & NCBI Connected
                  </div>
                </div>
              </div>

              {/* 3D Mochi-Puff Spotlight Canvas */}
              <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-pink-400" />
                    <h3 className="font-bold text-white text-sm">Mochi-Puff Interactive 3D Companion</h3>
                  </div>
                  <button
                    onClick={() => setActiveTab('studio')}
                    className="text-xs text-pink-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <span>Full Studio & Presets</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="w-full h-80 rounded-xl overflow-hidden border border-slate-800">
                  <MochiPuffCanvas
                    currentPresetId={mochiPreset}
                    onPresetChange={(id) => setMochiPreset(id)}
                    interactive={true}
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: ASK FOX CHAT */}
          {activeTab === 'chat' && <AskFoxChat onMochiCommand={handleMochiCommand} />}

          {/* TAB 3: DEEP RESEARCH */}
          {activeTab === 'research' && <ResearchAgent onMochiCommand={handleMochiCommand} />}

          {/* TAB 4: RESUME & JOBS */}
          {activeTab === 'resume' && (
            <ResumeWorkspace onAddToTracker={handleAddTrackedJob} />
          )}

          {/* TAB 5: APPLICATION TRACKER */}
          {activeTab === 'tracker' && (
            <ApplicationTracker
              applications={applications}
              onUpdateApplication={handleUpdateApplication}
              onDeleteApplication={handleDeleteApplication}
              onAddApplication={(app) => setApplications((prev) => [app, ...prev])}
            />
          )}

          {/* TAB 6: SCIENCE WORKBENCH */}
          {activeTab === 'science' && <ScienceWorkbench />}

          {/* TAB 7: MOCHI STUDIO */}
          {activeTab === 'studio' && <MochiStudio onMochiCommand={handleMochiCommand} />}

          {/* TAB 8: DOCUMENTS INSPECTOR */}
          {activeTab === 'documents' && <DocumentsView />}

          {/* TAB 9: TASK HISTORY */}
          {activeTab === 'history' && <TaskHistoryView />}
        </main>
      </div>

      {/* Settings & Auth Modal */}
      <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
    </div>
  );
}
