/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import {
  Compass, MessageSquare, Briefcase, CheckSquare, FlaskConical,
  Sparkles, FileText, History, Settings, Bot, ShieldCheck,
  ChevronRight, Heart, ArrowUpRight, ChevronDown, CheckCircle2,
  Clock, AlertCircle, Search, HelpCircle, Layers, ExternalLink
} from 'lucide-react';
import { IntroScreen } from './components/IntroScreen';
import type { TrackedApplication } from './components/ApplicationTracker';

// Code-split heavy tab views and 3D canvas for instant initial load and reduced startup memory
const MochiPuffCanvas = React.lazy(() => import('./components/MochiPuffCanvas').then(m => ({ default: m.MochiPuffCanvas })));
const AskFoxChat = React.lazy(() => import('./components/AskFoxChat').then(m => ({ default: m.AskFoxChat })));
const ResearchAgent = React.lazy(() => import('./components/ResearchAgent').then(m => ({ default: m.ResearchAgent })));
const ResumeWorkspace = React.lazy(() => import('./components/ResumeWorkspace').then(m => ({ default: m.ResumeWorkspace })));
const JobApplicationGuide = React.lazy(() => import('./components/JobApplicationGuide').then(m => ({ default: m.JobApplicationGuide })));
const ApplicationTracker = React.lazy(() => import('./components/ApplicationTracker').then(m => ({ default: m.ApplicationTracker })));
const ScienceWorkbench = React.lazy(() => import('./components/ScienceWorkbench').then(m => ({ default: m.ScienceWorkbench })));
const MochiStudio = React.lazy(() => import('./components/MochiStudio').then(m => ({ default: m.MochiStudio })));
const DocumentsView = React.lazy(() => import('./components/DocumentsView').then(m => ({ default: m.DocumentsView })));
const TaskHistoryView = React.lazy(() => import('./components/TaskHistoryView').then(m => ({ default: m.TaskHistoryView })));
const SettingsModal = React.lazy(() => import('./components/SettingsModal').then(m => ({ default: m.SettingsModal })));
const EmailVerificationCenter = React.lazy(() => import('./components/EmailVerificationCenter').then(m => ({ default: m.EmailVerificationCenter })));
const DevAgentStudio = React.lazy(() => import('./components/DevAgentStudio').then(m => ({ default: m.DevAgentStudio })));
const ToolRegistryView = React.lazy(() => import('./components/ToolRegistryView').then(m => ({ default: m.ToolRegistryView })));
const AviationTracker = React.lazy(() => import('./components/AviationTracker').then(m => ({ default: m.AviationTracker })));

const TabLoadingFallback = () => (
  <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center space-y-3">
    <div className="w-10 h-10 rounded-2xl bg-pink-500/10 border border-pink-500/20 flex items-center justify-center animate-pulse">
      <Sparkles className="w-5 h-5 text-pink-400" />
    </div>
    <div className="text-xs font-medium text-slate-400">Loading module...</div>
  </div>
);
import { auth, loginWithGoogle, logoutUser } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { extractSkillsFromText, isAuthorizedStagingEmail, DEFAULT_STAGING_OWNER_EMAIL } from './utils/rules';
import { apiFetch } from './utils/api';
import { Mail, Cpu, Plane, Lock, LogIn, LogOut, ShieldAlert, RefreshCw } from 'lucide-react';

export type MainNavigationTab =
  | 'home'
  | 'apply'
  | 'resume'
  | 'tracker'
  | 'chat'
  | 'email'
  | 'dev'
  | 'tools'
  | 'aviation'
  | 'research'
  | 'science'
  | 'studio'
  | 'documents'
  | 'history';

export default function App() {
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('autostart') !== '1';
  });

  const [activeTab, setActiveTab] = useState<MainNavigationTab>('home');
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMoreMenuOpen, setIsMoreMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [mochiPreset, setMochiPreset] = useState('sakura-mochi');

  // Master Resume state
  const [masterResumeText, setMasterResumeText] = useState<string>(() => {
    return localStorage.getItem('fox_ai_master_resume') || `Alex Morgan
alex.morgan@example.com | (555) 234-5678 | San Francisco, CA | github.com/alexmorgan

PROFESSIONAL SUMMARY
Senior Full-Stack & AI Systems Engineer with 6+ years of experience designing high-throughput web applications, Three.js 3D graphics interfaces, and secure cloud microservices. Proven track record in TypeScript, React, Node.js, Python, and Firebase.

CORE SKILLS
TypeScript, JavaScript, React, Node.js, Express, Three.js, WebGL, Tailwind CSS, Python, PyTorch, Firebase, Firestore, PostgreSQL, SQL, Docker, Git, CI/CD, REST APIs, GraphQL, Cybersecurity, Unit Testing.

WORK EXPERIENCE
Senior Full-Stack Engineer | CloudNova Solutions (2022 - Present)
- Engineered scalable React/Node.js web portals serving 250,000+ active users with sub-100ms response latencies.
- Built interactive 3D WebGL data visualizations using Three.js with custom GLSL shaders, reducing render memory consumption by 35%.
- Implemented zero-trust attribute-based access control (ABAC) on Firebase Firestore, preventing SSRF and privilege escalation vulnerabilities.

Software Engineer | Quantum Data Labs (2019 - 2022)
- Developed responsive web interfaces and reusable component systems in TypeScript and Tailwind CSS.
- Automated document ingestion pipelines utilizing Python, extracting semi-structured metadata from over 50,000 documents weekly.

EDUCATION
B.S. in Computer Science | University of California, Berkeley (2015 - 2019)
GPA: 3.85 / 4.0

PROJECTS
- Autonomous Agent Workspace: Open-source local AI orchestrator using Node.js and WebSockets with zero external dependencies.
- 3D Fur Shader & GPGPU Simulation: Three.js interactive physics simulation with 60 FPS real-time soft body bounce.`;
  });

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
        status: 'Ready for Review',
        matchScore: 92,
        dateCreated: 'Oct 24, 2026',
        notes: 'Tailored resume generated emphasizing Three.js graphics and cybersecurity ABAC.'
      },
      {
        id: 'app-2',
        company: 'DeepMind',
        role: 'Bioinformatics Research Engineer',
        jobUrl: 'https://deepmind.google/careers',
        status: 'Application Confirmed',
        matchScore: 88,
        dateCreated: 'Oct 23, 2026',
        referenceNumber: 'DM-ENG-84920',
        confirmationSnippet: 'Thank you for applying to DeepMind! We have received your application DM-ENG-84920.',
        notes: 'Science workbench metrics aligned with UniProt and AlphaFold integration.'
      }
    ];
  });

  useEffect(() => {
    try {
      localStorage.setItem('fox_ai_tracked_apps', JSON.stringify(applications));
    } catch {}
  }, [applications]);

  const [stagingState, setStagingState] = useState<{
    isStaging: boolean;
    isStagingAuthorized: boolean;
    isOwner: boolean;
    checked: boolean;
  }>({
    isStaging: false,
    isStagingAuthorized: false,
    isOwner: false,
    checked: false
  });
  const [authActionLoading, setAuthActionLoading] = useState(false);
  const [authActionError, setAuthActionError] = useState<string | null>(null);

  useEffect(() => {
    async function checkAuthAndStaging() {
      try {
        const res = await apiFetch('/api/auth/status');
        if (res.ok) {
          const data = await res.json();
          setStagingState({
            isStaging: Boolean(data.accessMode === 'staging' || data.stagingRestricted),
            isStagingAuthorized: Boolean(data.isStagingAuthorized),
            isOwner: Boolean(data.isOwner),
            checked: true
          });
        } else {
          // Fail closed to restricted staging mode
          setStagingState(prev => ({
            ...prev,
            isStaging: true,
            isStagingAuthorized: false,
            isOwner: false,
            checked: true
          }));
        }
      } catch {
        // Fail closed to restricted staging mode
        setStagingState(prev => ({
          ...prev,
          isStaging: true,
          isStagingAuthorized: false,
          isOwner: false,
          checked: true
        }));
      }
    }
    checkAuthAndStaging();
  }, [currentUser]);

  const handleStagingGoogleLogin = async () => {
    setAuthActionLoading(true);
    setAuthActionError(null);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      setAuthActionError(err.message || 'Google sign-in could not be completed.');
    } finally {
      setAuthActionLoading(false);
    }
  };

  const handleStagingLogout = async () => {
    setAuthActionLoading(true);
    try {
      await logoutUser();
    } catch (err: any) {
      setAuthActionError(err.message);
    } finally {
      setAuthActionLoading(false);
    }
  };

  const handleAddTrackedJob = (job: TrackedApplication) => {
    setApplications((prev) => [job, ...prev]);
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

  // Compute live metrics for the 3 guiding questions
  const parsedSkills = extractSkillsFromText(masterResumeText);
  const confirmedCount = applications.filter((a) => a.status === 'Application Confirmed' || a.status === 'Confirmation Email Found').length;
  const inProgressCount = applications.filter((a) => a.status === 'In Progress' || a.status === 'Submitted — Verification Pending').length;
  const readyCount = applications.filter((a) => a.status === 'Ready for Review' || a.status === 'Awaiting Approval').length;

  // Recommended next step logic
  const getNextStepRecommendation = () => {
    if (!masterResumeText.trim() || parsedSkills.length === 0) {
      return {
        title: 'Upload or Review Your Master Resume',
        actionLabel: 'Go to My Resume',
        tab: 'resume' as MainNavigationTab,
        description: 'Upload your PDF/DOCX or master text once. FOX AI will reuse your approved profile for all applications without repetitive typing.'
      };
    }
    if (readyCount > 0) {
      return {
        title: 'Review Tailored Application & Proceed',
        actionLabel: 'Complete Application',
        tab: 'apply' as MainNavigationTab,
        description: `You have ${readyCount} application(s) ready for review. Inspect the design-preserved resume and copy autofill answers.`
      };
    }
    if (inProgressCount > 0) {
      return {
        title: 'Verify Application Confirmation Email',
        actionLabel: 'Check My Applications',
        tab: 'tracker' as MainNavigationTab,
        description: `You have ${inProgressCount} submission(s) pending verification. Check for confirmation emails or paste your reference number.`
      };
    }
    return {
      title: 'Find & Apply for Your Next Role',
      actionLabel: 'Start New Application',
      tab: 'apply' as MainNavigationTab,
      description: 'Paste any job posting URL or job description to tailor your resume while preserving layout and style.'
    };
  };

  const nextStep = getNextStepRecommendation();

  // Requirement 2.C: Keep dashboard locked while status is loading or unavailable
  if (!stagingState.checked) {
    return (
      <div className="flex h-screen w-screen items-center justify-center bg-slate-950 font-sans text-slate-100 p-6 select-none">
        <div className="w-full max-w-sm p-8 rounded-3xl bg-slate-900/90 border border-slate-800 shadow-2xl space-y-4 text-center">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-tr from-pink-500 to-purple-600 flex items-center justify-center text-2xl shadow-lg shadow-purple-500/20 animate-pulse">
            🦊
          </div>
          <div className="space-y-1">
            <h1 className="text-sm font-bold text-white tracking-tight">Verifying Environment Access</h1>
            <p className="text-[11px] text-slate-400">Authorizing secure workspace session...</p>
          </div>
          <div className="flex items-center justify-center gap-2 pt-2 text-xs text-purple-400 font-mono">
            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            <span>Establishing zero-trust session</span>
          </div>
        </div>
      </div>
    );
  }

  // Staging Access Gate: In staging mode, unauthenticated access and unauthorized accounts are blocked
  if (stagingState.isStaging) {
    if (!currentUser) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-slate-950 font-sans text-slate-100 p-6 select-none">
          <div className="w-full max-w-md p-8 rounded-3xl bg-slate-900/90 border border-purple-500/30 shadow-2xl space-y-6 text-center">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-to-tr from-purple-600 to-pink-500 flex items-center justify-center shadow-lg shadow-purple-500/20 text-3xl">
              🦊
            </div>
            <div className="space-y-2">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-purple-500/20 border border-purple-500/30 text-purple-300 text-xs font-semibold">
                <Lock className="w-3.5 h-3.5" />
                <span>Private Staging Environment</span>
              </div>
              <h1 className="text-xl font-black text-white tracking-tight">FOX AI Staging Access Gate</h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                This deployment is restricted to the project owner and authorized testing accounts. Guest mode is disabled in staging.
              </p>
            </div>

            {authActionError && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-left">
                {authActionError}
              </div>
            )}

            <button
              onClick={handleStagingGoogleLogin}
              disabled={authActionLoading}
              className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white font-bold text-xs shadow-lg shadow-pink-500/20 transition-all cursor-pointer disabled:opacity-50"
            >
              {authActionLoading ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              <span>Sign in with Google</span>
            </button>

            <div className="pt-2 text-[11px] text-slate-500">
              Restricted to authorized project administrators & testers.
            </div>
          </div>
        </div>
      );
    }

    const isAuthorized = stagingState.isStagingAuthorized || isAuthorizedStagingEmail(currentUser.email);
    if (!isAuthorized) {
      return (
        <div className="flex h-screen w-screen items-center justify-center bg-slate-950 font-sans text-slate-100 p-6 select-none">
          <div className="w-full max-w-md p-8 rounded-3xl bg-slate-900/90 border border-rose-500/30 shadow-2xl space-y-6 text-center">
            <div className="mx-auto w-16 h-16 rounded-2xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-black text-white tracking-tight">Access Denied</h1>
              <p className="text-xs text-slate-400 leading-relaxed">
                Signed in as <span className="text-white font-medium">{currentUser.email}</span>. This private staging deployment is strictly limited to authorized testers.
              </p>
            </div>

            <button
              onClick={handleStagingLogout}
              disabled={authActionLoading}
              className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-xs border border-slate-700 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out / Switch Account</span>
            </button>
          </div>
        </div>
      );
    }
  }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-slate-950 font-sans text-slate-100 antialiased select-none">
      {/* 5-second Pink Mochi-Puff Introduction Experience */}
      {showIntro && <IntroScreen onComplete={() => setShowIntro(false)} />}

      {/* Main Workspace Layout */}
      <div className="flex h-full w-full overflow-hidden">
        {/* Left Simplified Navigation Sidebar */}
        <aside
          className="w-64 bg-slate-900/95 border-r border-slate-800/90 flex flex-col shrink-0 z-20"
          aria-label="Main Navigation Sidebar"
        >
          {/* Brand Identity & Cute Mochi Header */}
          <div className="p-4 border-b border-slate-800 flex items-center justify-between">
            <button
              onClick={() => setActiveTab('home')}
              className="flex items-center gap-2.5 text-left group cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-pink-500 to-rose-400 flex items-center justify-center shadow-lg shadow-pink-500/30 text-white font-black text-sm group-hover:scale-105 transition-transform">
                🦊
              </div>
              <div>
                <h1 className="font-extrabold tracking-tight text-sm text-white flex items-center gap-1.5">
                  <span>FOX AI</span>
                  <span className="px-1.5 py-0.2 rounded text-[10px] bg-pink-500/20 text-pink-300 font-mono font-bold">
                    v2.5
                  </span>
                  {stagingState.isStaging && (
                    <span className="px-1.5 py-0.2 rounded text-[9px] bg-amber-500/20 text-amber-300 font-mono font-bold border border-amber-500/30">
                      STAGING
                    </span>
                  )}
                </h1>
                <p className="text-[10px] text-slate-400 font-medium">Job Application Assistant</p>
              </div>
            </button>

            <button
              onClick={() => setIsSettingsOpen(true)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
              title="Settings & Accounts"
              aria-label="Open Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>

          {/* Navigation Links — Prioritizing 4 Primary Actions */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-1.5 text-xs">
            {/* Dashboard Overview */}
            <button
              onClick={() => setActiveTab('home')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'home'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <Bot className="w-4 h-4 text-pink-400" />
              <span>Dashboard Overview</span>
            </button>

            <div className="pt-2 pb-1 px-2 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
              Core Actions
            </div>

            {/* Action 1: Find & Apply for Jobs */}
            <button
              onClick={() => setActiveTab('apply')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'apply'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <div className="w-6 h-6 rounded-lg bg-pink-500/20 text-pink-400 flex items-center justify-center font-bold text-xs">
                1
              </div>
              <div className="text-left flex-1">
                <div className="font-semibold text-slate-200">Find & Apply for Jobs</div>
                <div className="text-[10px] text-slate-400">5-step guided assistant</div>
              </div>
            </button>

            {/* Action 2: My Resume */}
            <button
              onClick={() => setActiveTab('resume')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'resume'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <div className="w-6 h-6 rounded-lg bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-xs">
                2
              </div>
              <div className="text-left flex-1">
                <div className="font-semibold text-slate-200">My Resume</div>
                <div className="text-[10px] text-slate-400">Master profile & skills</div>
              </div>
            </button>

            {/* Action 3: My Applications */}
            <button
              onClick={() => setActiveTab('tracker')}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'tracker'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="w-6 h-6 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xs">
                  3
                </div>
                <div className="text-left">
                  <div className="font-semibold text-slate-200">My Applications</div>
                  <div className="text-[10px] text-slate-400">Verification pipeline</div>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded-full bg-slate-800 text-[10px] font-mono text-emerald-400 font-bold border border-slate-700">
                {applications.length}
              </span>
            </button>

            {/* Action 4: Ask FOX AI */}
            <button
              onClick={() => setActiveTab('chat')}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl font-medium transition-all cursor-pointer ${
                activeTab === 'chat'
                  ? 'bg-gradient-to-r from-pink-500/20 to-purple-500/20 text-white border border-pink-500/30 font-semibold shadow-sm'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
              }`}
            >
              <div className="w-6 h-6 rounded-lg bg-purple-500/20 text-purple-400 flex items-center justify-center font-bold text-xs">
                4
              </div>
              <div className="text-left flex-1">
                <div className="font-semibold text-slate-200">Ask FOX AI</div>
                <div className="text-[10px] text-slate-400">Gemini voice & chat</div>
              </div>
            </button>

            {/* Secondary Tools Menu / Expandable Accordion */}
            <div className="pt-3 border-t border-slate-800/80">
              <button
                onClick={() => setIsMoreMenuOpen(!isMoreMenuOpen)}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/50 transition-colors text-xs font-medium cursor-pointer"
              >
                <span className="flex items-center gap-2">
                  <Layers className="w-3.5 h-3.5 text-slate-400" />
                  <span>More Tools & Labs</span>
                </span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isMoreMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isMoreMenuOpen && (
                <div className="mt-1 pl-2 space-y-1">
                  <button
                    onClick={() => setActiveTab('email')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === 'email' ? 'text-blue-400 bg-slate-800/80 font-medium' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5 text-blue-400" />
                    <span>Safe Email Center</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('dev')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === 'dev' ? 'text-purple-400 bg-slate-800/80 font-medium' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Cpu className="w-3.5 h-3.5 text-purple-400" />
                    <span>Autonomous Dev Agent</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('tools')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === 'tools' ? 'text-teal-400 bg-slate-800/80 font-medium' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Layers className="w-3.5 h-3.5 text-teal-400" />
                    <span>Tool Registry & Audits</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('aviation')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === 'aviation' ? 'text-sky-400 bg-slate-800/80 font-medium' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Plane className="w-3.5 h-3.5 text-sky-400" />
                    <span>Aviation Telemetry</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('research')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === 'research' ? 'text-pink-400 bg-slate-800/80 font-medium' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Compass className="w-3.5 h-3.5 text-purple-400" />
                    <span>Deep Research Agent</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('science')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === 'science' ? 'text-pink-400 bg-slate-800/80 font-medium' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <FlaskConical className="w-3.5 h-3.5 text-teal-400" />
                    <span>Science Workbench</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('studio')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === 'studio' ? 'text-pink-400 bg-slate-800/80 font-medium' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-rose-400" />
                    <span>Mochi 3D Studio</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('documents')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === 'documents' ? 'text-pink-400 bg-slate-800/80 font-medium' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 text-cyan-400" />
                    <span>Documents Inspector</span>
                  </button>

                  <button
                    onClick={() => setActiveTab('history')}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                      activeTab === 'history' ? 'text-pink-400 bg-slate-800/80 font-medium' : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <History className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Task History</span>
                  </button>
                </div>
              )}
            </div>
          </nav>

          {/* Compact Mini Mochi-Puff Companion View */}
          <div className="p-3 border-t border-slate-800 bg-slate-950/60">
            <div className="flex items-center justify-between text-[11px] mb-2 font-mono text-slate-400">
              <span className="flex items-center gap-1.5">
                <Heart className="w-3 h-3 text-pink-400 fill-pink-400" />
                <span>MOCHI-PUFF</span>
              </span>
              <span className="text-emerald-400 text-[10px]">READY</span>
            </div>
            <div className="w-full h-24 rounded-xl overflow-hidden border border-slate-800 relative bg-slate-900 group">
              <React.Suspense fallback={<div className="w-full h-full flex items-center justify-center text-[10px] text-slate-500 font-mono animate-pulse">LOADING 3D...</div>}>
                <MochiPuffCanvas currentPresetId={mochiPreset} interactive={false} />
              </React.Suspense>
              <button
                onClick={() => setActiveTab('studio')}
                className="absolute inset-0 bg-slate-950/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-xs font-semibold text-white transition-opacity cursor-pointer"
              >
                Open 3D Studio
              </button>
            </div>
          </div>
        </aside>

        {/* Right Main Content Viewport */}
        <main className="flex-1 flex flex-col h-full overflow-hidden p-4 bg-slate-950">
          <React.Suspense fallback={<TabLoadingFallback />}>
          {/* TAB: DASHBOARD HOME (Answering the 3 Core Questions) */}
          {activeTab === 'home' && (
            <div className="h-full overflow-y-auto space-y-6 max-w-6xl mx-auto w-full pb-10">
              {/* Question 1: What can FOX AI do for me? Hero */}
              <div className="p-6 rounded-2xl bg-gradient-to-r from-pink-950/40 via-purple-950/30 to-slate-900 border border-pink-500/20 shadow-xl relative overflow-hidden">
                <div className="relative z-10 max-w-3xl space-y-3">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-pink-500/20 border border-pink-500/30 text-pink-300 text-xs font-semibold">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Autonomous Job Application & Career Co-Pilot</span>
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                    Welcome to <span className="text-pink-400">FOX AI</span>
                  </h2>
                  <p className="text-sm text-slate-300 leading-relaxed font-normal">
                    FOX AI guides your job search end-to-end: upload your master resume once, analyze company job postings, generate design-preserved tailored resumes that preserve your visual layout, assist with portal form filling, and verify confirmation emails with real evidence.
                  </p>
                </div>
              </div>

              {/* Question 2: What should I do next? Dynamic Action Card */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-900 to-slate-900/90 border-2 border-pink-500/40 shadow-xl">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="space-y-1.5 max-w-2xl">
                    <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-pink-400">
                      <Clock className="w-4 h-4" />
                      <span>Recommended Next Action</span>
                    </div>
                    <h3 className="text-lg font-bold text-white">
                      {nextStep.title}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {nextStep.description}
                    </p>
                  </div>
                  <button
                    onClick={() => setActiveTab(nextStep.tab)}
                    className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-pink-600 hover:bg-pink-500 text-sm font-bold text-white shadow-lg shadow-pink-600/30 transition-all cursor-pointer shrink-0"
                  >
                    <span>{nextStep.actionLabel}</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Question 3: What is the current status of my work? Status Badges */}
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-400">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Current Work Status</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {/* Status 1: Master Resume */}
                  <div
                    onClick={() => setActiveTab('resume')}
                    className="p-4 rounded-xl bg-slate-900 border border-slate-800 hover:border-blue-500/40 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span>Master Resume</span>
                      <ArrowUpRight className="w-3.5 h-3.5 group-hover:text-blue-400" />
                    </div>
                    <div className="text-lg font-bold text-white">
                      {parsedSkills.length} Skills Indexed
                    </div>
                    <div className="text-[11px] text-blue-400 font-medium mt-1">
                      Ready for 1-click tailoring
                    </div>
                  </div>

                  {/* Status 2: Active Applications */}
                  <div
                    onClick={() => setActiveTab('tracker')}
                    className="p-4 rounded-xl bg-slate-900 border border-slate-800 hover:border-pink-500/40 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span>Applications Tracked</span>
                      <ArrowUpRight className="w-3.5 h-3.5 group-hover:text-pink-400" />
                    </div>
                    <div className="text-lg font-bold text-white">
                      {applications.length} Total
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      {readyCount} ready • {inProgressCount} in progress
                    </div>
                  </div>

                  {/* Status 3: Confirmed Submissions */}
                  <div
                    onClick={() => setActiveTab('tracker')}
                    className="p-4 rounded-xl bg-slate-900 border border-slate-800 hover:border-emerald-500/40 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span>Confirmed by Company</span>
                      <ArrowUpRight className="w-3.5 h-3.5 group-hover:text-emerald-400" />
                    </div>
                    <div className="text-lg font-bold text-emerald-400">
                      {confirmedCount} Verified
                    </div>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Real confirmation evidence
                    </div>
                  </div>

                  {/* Status 4: Email & Auth Sync */}
                  <div
                    onClick={() => setActiveTab('email')}
                    className="p-4 rounded-xl bg-slate-900 border border-slate-800 hover:border-blue-500/40 transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
                      <span>Safe Email Center</span>
                      <ArrowUpRight className="w-3.5 h-3.5 group-hover:text-blue-400" />
                    </div>
                    <div className="text-lg font-bold text-white">
                      {currentUser ? 'Google Connected' : 'Sandbox Ready'}
                    </div>
                    <div className="text-[11px] text-blue-400 font-medium mt-1">
                      {currentUser?.email || 'Test & verify inboxes'}
                    </div>
                  </div>
                </div>
              </div>

              {/* 4 Primary Navigation Cards */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Primary Actions
                  </div>
                  <div className="text-xs text-slate-400">Select any action to proceed</div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Card 1: Find & Apply */}
                  <div
                    onClick={() => setActiveTab('apply')}
                    className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-pink-500/50 hover:bg-slate-900 transition-all cursor-pointer space-y-3 group shadow-lg"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-pink-500/20 text-pink-400 border border-pink-500/30 flex items-center justify-center font-black text-sm">
                        1
                      </div>
                      <ArrowUpRight className="w-5 h-5 text-slate-500 group-hover:text-pink-400 transition-colors" />
                    </div>
                    <div>
                      <h3 className="font-bold text-white text-base">Find & Apply for Jobs</h3>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Extract requirements from any job posting URL, view keyword match score, customize your design-preserved resume template, and copy autofill answers with explicit human authorization.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-pink-400 group-hover:translate-x-1 transition-transform">
                      <span>Launch 5-Step Guide</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                  </div>

                  {/* Card 2: My Resume */}
                  <div
                    onClick={() => setActiveTab('resume')}
                    className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-blue-500/50 hover:bg-slate-900 transition-all cursor-pointer space-y-3 group shadow-lg"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-blue-500/20 text-blue-400 border border-blue-500/30 flex items-center justify-center font-black text-sm">
                        2
                      </div>
                      <ArrowUpRight className="w-5 h-5 text-slate-500 group-hover:text-blue-400 transition-colors" />
                    </div>
                    <div>
                      <h3 className="font-bold text-white text-base">My Master Resume</h3>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Upload your PDF or master resume text once. View extracted skills, adjust work experience, and save your approved profile for reuse across all future applications.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-blue-400 group-hover:translate-x-1 transition-transform">
                      <span>Manage Master Profile</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                  </div>

                  {/* Card 3: My Applications */}
                  <div
                    onClick={() => setActiveTab('tracker')}
                    className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-emerald-500/50 hover:bg-slate-900 transition-all cursor-pointer space-y-3 group shadow-lg"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 flex items-center justify-center font-black text-sm">
                        3
                      </div>
                      <ArrowUpRight className="w-5 h-5 text-slate-500 group-hover:text-emerald-400 transition-colors" />
                    </div>
                    <div>
                      <h3 className="font-bold text-white text-base">My Applications</h3>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Monitor applications with 12 evidence-backed statuses (*Resume Ready*, *In Progress*, *Submitted — Verification Pending*, *Application Confirmed*). Check confirmation emails automatically.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 group-hover:translate-x-1 transition-transform">
                      <span>View Application Pipeline ({applications.length})</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                  </div>

                  {/* Card 4: Ask FOX AI */}
                  <div
                    onClick={() => setActiveTab('chat')}
                    className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800 hover:border-purple-500/50 hover:bg-slate-900 transition-all cursor-pointer space-y-3 group shadow-lg"
                  >
                    <div className="flex items-center justify-between">
                      <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 border border-purple-500/30 flex items-center justify-center font-black text-sm">
                        4
                      </div>
                      <ArrowUpRight className="w-5 h-5 text-slate-500 group-hover:text-purple-400 transition-colors" />
                    </div>
                    <div>
                      <h3 className="font-bold text-white text-base">Ask FOX AI (Chat & Voice)</h3>
                      <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                        Converse with Gemini 4 Argon with High Thinking or Gemini 3.8 Flash with Google Search grounding. Features voice input, natural speech output (TTS), and local fallback intelligence.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-semibold text-purple-400 group-hover:translate-x-1 transition-transform">
                      <span>Open AI Assistant</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PRIMARY TAB 1: FIND & APPLY FOR JOBS (5-Step Guided Assistant) */}
          {activeTab === 'apply' && (
            <div className="h-full overflow-hidden">
              <JobApplicationGuide
                masterResumeText={masterResumeText}
                onAddApplication={handleAddTrackedJob}
                onOpenResumeEditor={() => setActiveTab('resume')}
                userEmail={currentUser?.email}
                gmailConnected={!!currentUser}
                onConnectEmail={() => setIsSettingsOpen(true)}
              />
            </div>
          )}

          {/* PRIMARY TAB 2: MY RESUME */}
          {activeTab === 'resume' && (
            <div className="h-full overflow-hidden">
              <ResumeWorkspace
                onAddToTracker={(job) => {
                  handleAddTrackedJob({
                    id: `app-${Date.now()}`,
                    company: job.company,
                    role: job.role,
                    jobUrl: job.jobUrl,
                    status: 'Ready for Review',
                    matchScore: job.matchScore,
                    tailoredResume: job.tailoredResume,
                    coverLetter: job.coverLetter,
                    dateCreated: new Date().toLocaleDateString(),
                    notes: 'Added from FOX AI Resume Workspace.'
                  });
                  setActiveTab('tracker');
                }}
              />
            </div>
          )}

          {/* PRIMARY TAB 3: MY APPLICATIONS */}
          {activeTab === 'tracker' && (
            <div className="h-full overflow-hidden">
              <ApplicationTracker
                applications={applications}
                onUpdateApplication={handleUpdateApplication}
                onDeleteApplication={handleDeleteApplication}
                onAddApplication={handleAddTrackedJob}
              />
            </div>
          )}

          {/* PRIMARY TAB 4: ASK FOX AI */}
          {activeTab === 'chat' && (
            <div className="h-full overflow-hidden">
              <AskFoxChat onMochiCommand={handleMochiCommand} />
            </div>
          )}

          {/* SECONDARY TOOL: SAFE EMAIL CENTER */}
          {activeTab === 'email' && (
            <div className="h-full overflow-hidden">
              <EmailVerificationCenter
                applications={applications}
                currentUserEmail={currentUser?.email}
                onOpenSettings={() => setIsSettingsOpen(true)}
              />
            </div>
          )}

          {/* SECONDARY TOOL: AUTONOMOUS DEV AGENT */}
          {activeTab === 'dev' && (
            <div className="h-full overflow-hidden">
              <DevAgentStudio />
            </div>
          )}

          {/* SECONDARY TOOL: TOOL REGISTRY & AUDITS */}
          {activeTab === 'tools' && (
            <div className="h-full overflow-hidden">
              <ToolRegistryView />
            </div>
          )}

          {/* SECONDARY TOOL: AVIATION TELEMETRY */}
          {activeTab === 'aviation' && (
            <div className="h-full overflow-hidden">
              <AviationTracker />
            </div>
          )}

          {/* SECONDARY TOOL: DEEP RESEARCH */}
          {activeTab === 'research' && (
            <div className="h-full overflow-hidden">
              <ResearchAgent onMochiCommand={handleMochiCommand} />
            </div>
          )}

          {/* SECONDARY TOOL: SCIENCE WORKBENCH */}
          {activeTab === 'science' && (
            <div className="h-full overflow-hidden">
              <ScienceWorkbench />
            </div>
          )}

          {/* SECONDARY TOOL: MOCHI 3D STUDIO */}
          {activeTab === 'studio' && (
            <div className="h-full overflow-hidden">
              <MochiStudio onMochiCommand={handleMochiCommand} />
            </div>
          )}

          {/* SECONDARY TOOL: DOCUMENTS INSPECTOR */}
          {activeTab === 'documents' && (
            <div className="h-full overflow-hidden">
              <DocumentsView />
            </div>
          )}

          {/* SECONDARY TOOL: TASK HISTORY */}
          {activeTab === 'history' && (
            <div className="h-full overflow-hidden">
              <TaskHistoryView />
            </div>
          )}
          </React.Suspense>
        </main>
      </div>

      {/* Settings & Auth Modal */}
      {isSettingsOpen && (
        <React.Suspense fallback={null}>
          <SettingsModal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} />
        </React.Suspense>
      )}
    </div>
  );
}
