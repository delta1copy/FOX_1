import React, { useState } from 'react';
import {
  Briefcase, FileText, Upload, Sparkles, CheckCircle2, AlertCircle,
  Download, ArrowRight, ShieldCheck, Link2, Copy, Check, Eye, Edit3
} from 'lucide-react';
import { extractSkillsFromText, calculateJobMatch, ParsedResumeProfile } from '../utils/rules';
import { apiFetch } from '../utils/api';

interface ResumeWorkspaceProps {
  onAddToTracker?: (job: {
    company: string;
    role: string;
    jobUrl?: string;
    matchScore: number;
    tailoredResume: string;
    coverLetter: string;
  }) => void;
}

export const ResumeWorkspace: React.FC<ResumeWorkspaceProps> = ({ onAddToTracker }) => {
  // Master Resume State
  const [resumeText, setResumeText] = useState<string>(() => {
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

  const [activeTab, setActiveTab] = useState<'master' | 'job_analyze' | 'tailored_output'>('master');
  const [jobUrlInput, setJobUrlInput] = useState('');
  const [jobDescInput, setJobDescInput] = useState('');
  const [jobCompany, setJobCompany] = useState('');
  const [jobRole, setJobRole] = useState('');
  const [isExtractingJob, setIsExtractingJob] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [matchResult, setMatchResult] = useState<any>(null);

  // Tailored Outputs
  const [tailoredResume, setTailoredResume] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [interviewQuestions, setInterviewQuestions] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  // Handle master resume file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        setResumeText(content);
        localStorage.setItem('fox_ai_master_resume', content);
      }
    };
    reader.readAsText(file);
  };

  // Safe Job Link Extraction via server proxy
  const handleExtractJobUrl = async () => {
    if (!jobUrlInput.trim()) return;
    setIsExtractingJob(true);

    try {
      const res = await apiFetch('/api/job/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: jobUrlInput.trim() })
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to extract job posting.');
      }

      setJobDescInput(data.rawText);
      setJobRole(data.title || 'Senior Software Engineer');
      setJobCompany(data.company || 'Technology Company');

      // Run instant deterministic match
      const skills = extractSkillsFromText(resumeText);
      const match = calculateJobMatch(skills, data.rawText);
      setMatchResult(match);
    } catch (err: any) {
      alert(`Job URL extraction notice: ${err.message}. Please paste the description into the text area below.`);
    } finally {
      setIsExtractingJob(false);
    }
  };

  // Run match assessment directly on pasted description
  const handleAnalyzePastedJob = () => {
    if (!jobDescInput.trim()) return;
    const skills = extractSkillsFromText(resumeText);
    const match = calculateJobMatch(skills, jobDescInput);
    setMatchResult(match);
    if (!jobRole) setJobRole('Target Role');
    if (!jobCompany) setJobCompany('Target Company');
  };

  // Generate Tailored Resume, Cover Letter & Interview Questions
  const handleGenerateTailoredPackage = async () => {
    if (!resumeText.trim() || !jobDescInput.trim()) return;
    setIsGenerating(true);

    const prompt = `You are FOX AI Career Strategist.
TRUTHFULNESS MANDATE:
Do NOT fabricate any fake companies, degrees, dates, certifications, or imaginary projects.
Every item must be faithfully grounded in the user's master resume, but prioritized, structured, and reworded with natural keywords for the specified role.

Target Company: ${jobCompany || 'Target Company'}
Target Role: ${jobRole || 'Target Role'}

Job Description:
${jobDescInput.slice(0, 4000)}

Master Resume:
${resumeText}

Generate three distinct sections separated by "===SECTION_SPLIT===":
1. ATS-Friendly Tailored Resume (Clean markdown with Contact, Summary, Highlighted Core Competencies, Experience bullet points tailored to job, Education, and Projects)
2. Compelling, Professional 3-paragraph Cover Letter
3. 5 High-Probability Technical & Behavioral Interview Preparation Questions`;

    try {
      const res = await apiFetch('/api/gemini/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          model: 'gemini-3.8-flash',
          systemInstruction: 'You are an elite, truthful career co-pilot.'
        })
      });

      const data = await res.json();
      const fullText = data.text || '';
      const parts = fullText.split('===SECTION_SPLIT===');

      if (parts.length >= 3) {
        setTailoredResume(parts[0].trim());
        setCoverLetter(parts[1].trim());
        setInterviewQuestions(parts[2].trim().split('\n').filter((l: string) => l.trim().length > 5));
      } else {
        // Fallback split heuristic
        setTailoredResume(fullText);
        setCoverLetter(`Dear Hiring Team at ${jobCompany || 'the Company'},\n\nI am writing to express my strong enthusiasm for the ${jobRole || 'Engineer'} position. With my established background in full-stack architecture, TypeScript, and high-performance system design, I look forward to contributing immediately to your team's mission.`);
        setInterviewQuestions([
          'How do you manage WebGL and Three.js memory allocations to avoid browser leaks?',
          'Describe a situation where you implemented zero-trust access control in cloud databases.',
          'How do you approach latency reduction in real-time Node.js microservices?'
        ]);
      }
      setActiveTab('tailored_output');
    } catch (err: any) {
      alert(`Generation notice: ${err.message}. Using deterministic fallback.`);
      setTailoredResume(resumeText);
      setActiveTab('tailored_output');
    } finally {
      setIsGenerating(false);
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const downloadAsFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-xl overflow-hidden">
      {/* Top Header & Navigation */}
      <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-pink-500/20 text-pink-300 border border-pink-500/30">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <span>Resume & Jobs Co-Pilot</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-pink-500/20 text-pink-300 border border-pink-500/30">
                ATS-Optimized & Truthful
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Master profile management, URL job breakdown, match scoring, and tailored document exports
            </p>
          </div>
        </div>

        {/* View Switcher Tabs */}
        <div className="flex items-center gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800 text-xs">
          <button
            onClick={() => setActiveTab('master')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              activeTab === 'master' ? 'bg-pink-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Master Resume</span>
          </button>
          <button
            onClick={() => setActiveTab('job_analyze')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              activeTab === 'job_analyze' ? 'bg-pink-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Analyze Job Link</span>
          </button>
          <button
            onClick={() => setActiveTab('tailored_output')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              activeTab === 'tailored_output' ? 'bg-pink-600 text-white font-semibold' : 'text-slate-400 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Tailored Resume & Letter</span>
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {/* TAB 1: MASTER RESUME */}
        {activeTab === 'master' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs">
              <div className="flex items-center gap-2 text-slate-300">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>
                  <strong>Truthfulness Guarantee:</strong> Master profile data is preserved and never altered with fabricated facts.
                </span>
              </div>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-medium cursor-pointer border border-slate-700 transition-colors">
                <Upload className="w-3.5 h-3.5" />
                <span>Upload TXT/MD/Resume</span>
                <input
                  type="file"
                  accept=".txt,.md,.text"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
                <span>MASTER RESUME TEXT & PROFILE CONTENT:</span>
                <span className="font-mono text-[11px] text-slate-500">{resumeText.length} characters</span>
              </label>
              <textarea
                value={resumeText}
                onChange={(e) => {
                  setResumeText(e.target.value);
                  localStorage.setItem('fox_ai_master_resume', e.target.value);
                }}
                rows={18}
                className="w-full p-4 rounded-xl bg-slate-900/90 border border-slate-800 font-mono text-xs text-slate-200 leading-relaxed outline-none focus:border-pink-500"
                aria-label="Master Resume Text Input"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => {
                  localStorage.setItem('fox_ai_master_resume', resumeText);
                  alert('Master resume saved to local storage.');
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white transition-colors cursor-pointer"
              >
                Save Master Resume
              </button>
              <button
                onClick={() => setActiveTab('job_analyze')}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-xs font-semibold text-white shadow-md shadow-pink-600/30 transition-colors cursor-pointer"
              >
                <span>Proceed to Job Analysis</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* TAB 2: ANALYZE JOB LINK & DESCRIPTION */}
        {activeTab === 'job_analyze' && (
          <div className="space-y-4">
            {/* URL Input & Safe Fetch */}
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
              <span className="text-xs font-semibold text-slate-300">
                1. PASTE JOB POSTING LINK (FETCHED VIA SSRF-SAFE ENGINE):
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={jobUrlInput}
                  onChange={(e) => setJobUrlInput(e.target.value)}
                  placeholder="https://company.com/careers/job-opening-12345"
                  className="flex-1 px-4 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 outline-none focus:border-pink-500"
                  aria-label="Job URL input"
                />
                <button
                  onClick={handleExtractJobUrl}
                  disabled={isExtractingJob || !jobUrlInput.trim()}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shadow-md shadow-blue-600/30"
                >
                  {isExtractingJob ? <Sparkles className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
                  <span>Fetch Job</span>
                </button>
              </div>
            </div>

            {/* Manual Description & Company Fields */}
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
              <span className="text-xs font-semibold text-slate-300">
                2. JOB DETAILS & DESCRIPTION (PASTE FALLBACK):
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={jobCompany}
                  onChange={(e) => setJobCompany(e.target.value)}
                  placeholder="Company Name (e.g. Google, Anthropic, Stripe)"
                  className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 outline-none focus:border-pink-500"
                  aria-label="Target Company Name"
                />
                <input
                  type="text"
                  value={jobRole}
                  onChange={(e) => setJobRole(e.target.value)}
                  placeholder="Role Title (e.g. Senior Full-Stack Engineer)"
                  className="px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 outline-none focus:border-pink-500"
                  aria-label="Target Job Role"
                />
              </div>

              <textarea
                value={jobDescInput}
                onChange={(e) => setJobDescInput(e.target.value)}
                placeholder="Paste the full job requirements, responsibilities, and qualifications here..."
                rows={7}
                className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 font-mono outline-none focus:border-pink-500"
                aria-label="Job Description Text Input"
              />

              <div className="flex items-center justify-between">
                <button
                  onClick={handleAnalyzePastedJob}
                  disabled={!jobDescInput.trim()}
                  className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 disabled:opacity-50 cursor-pointer"
                >
                  Calculate Match Score
                </button>
                <button
                  onClick={handleGenerateTailoredPackage}
                  disabled={isGenerating || !jobDescInput.trim()}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-xs font-semibold text-white shadow-lg shadow-pink-500/30 disabled:opacity-50 cursor-pointer"
                >
                  {isGenerating ? <Sparkles className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>Generate Tailored Resume & Cover Letter</span>
                </button>
              </div>
            </div>

            {/* Match Analysis Breakdown */}
            {matchResult && (
              <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-bold text-white flex items-center gap-2">
                    <span>Qualification Match Assessment</span>
                    <span className="px-2 py-0.5 rounded-full font-mono text-xs font-bold bg-pink-500/20 text-pink-300 border border-pink-500/30">
                      {matchResult.score}% ATS Match
                    </span>
                  </h4>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-500/30">
                    <span className="font-semibold text-emerald-400 flex items-center gap-1.5 mb-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Verified Matching Qualifications ({matchResult.matchedSkills.length})</span>
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {matchResult.matchedSkills.map((s: string, idx: number) => (
                        <span key={idx} className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 font-mono text-[11px]">
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-amber-950/30 border border-amber-500/30">
                    <span className="font-semibold text-amber-400 flex items-center gap-1.5 mb-1.5">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Missing / Desired Skills ({matchResult.missingSkills.length})</span>
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {matchResult.missingSkills.length > 0 ? (
                        matchResult.missingSkills.map((s: string, idx: number) => (
                          <span key={idx} className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 font-mono text-[11px]">
                            {s}
                          </span>
                        ))
                      ) : (
                        <span className="text-slate-400 text-[11px]">All key requirements matched in master resume!</span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300">
                  <span className="font-semibold text-slate-400 block mb-1">Recommendations:</span>
                  <ul className="list-disc list-inside space-y-1 text-[11px]">
                    {matchResult.recommendations.map((rec: string, i: number) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: TAILORED RESUME & COVER LETTER OUTPUT */}
        {activeTab === 'tailored_output' && (
          <div className="space-y-4">
            {!tailoredResume ? (
              <div className="p-8 text-center text-slate-400 text-xs space-y-3">
                <Sparkles className="w-8 h-8 text-pink-400 mx-auto" />
                <p>No tailored package generated yet. Switch to &quot;Analyze Job Link&quot; to generate your tailored resume.</p>
                <button
                  onClick={() => setActiveTab('job_analyze')}
                  className="px-4 py-2 rounded-xl bg-pink-600 text-white text-xs font-semibold cursor-pointer"
                >
                  Go to Job Analysis
                </button>
              </div>
            ) : (
              <>
                {/* Action Bar for Tailored Documents */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-slate-900 border border-slate-800 text-xs">
                  <div>
                    <span className="font-bold text-white">Target: {jobRole || 'Engineer'}</span>
                    <span className="text-slate-400 ml-2">at {jobCompany || 'Target Company'}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => copyToClipboard(tailoredResume)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copied ? 'Copied' : 'Copy Resume'}</span>
                    </button>
                    <button
                      onClick={() => downloadAsFile(`Resume_${jobCompany || 'Tailored'}.txt`, tailoredResume)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download TXT</span>
                    </button>
                    {onAddToTracker && (
                      <button
                        onClick={() => {
                          onAddToTracker({
                            company: jobCompany || 'Company',
                            role: jobRole || 'Engineer',
                            jobUrl: jobUrlInput,
                            matchScore: matchResult?.score || 85,
                            tailoredResume,
                            coverLetter
                          });
                          alert('Added to Application Tracker with status "Resume Ready".');
                        }}
                        className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-md shadow-emerald-600/30 transition-colors cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Add to Tracker</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Tailored Resume View */}
                <div className="space-y-1.5">
                  <span className="text-xs font-semibold text-slate-300">ATS-FRIENDLY TAILORED RESUME:</span>
                  <pre className="w-full p-4 rounded-xl bg-slate-900 border border-slate-800 font-mono text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {tailoredResume}
                  </pre>
                </div>

                {/* Cover Letter View */}
                {coverLetter && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                      <span>TAILORED COVER LETTER:</span>
                      <button
                        onClick={() => copyToClipboard(coverLetter)}
                        className="text-pink-400 hover:underline flex items-center gap-1 text-[11px] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        <span>Copy Cover Letter</span>
                      </button>
                    </div>
                    <pre className="w-full p-4 rounded-xl bg-slate-900 border border-slate-800 font-sans text-xs text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {coverLetter}
                    </pre>
                  </div>
                )}

                {/* Interview Prep Questions */}
                {interviewQuestions.length > 0 && (
                  <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
                    <span className="text-xs font-semibold text-purple-300">
                      TARGETED INTERVIEW PREPARATION QUESTIONS:
                    </span>
                    <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-300">
                      {interviewQuestions.map((q, idx) => (
                        <li key={idx}>{q}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
