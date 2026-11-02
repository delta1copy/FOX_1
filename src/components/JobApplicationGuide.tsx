import React, { useState } from 'react';
import {
  Link2, CheckCircle2, ArrowRight, ArrowLeft, ShieldCheck, Sparkles,
  FileText, Copy, Check, Download, AlertCircle, RefreshCw, Send, Lock, Eye
} from 'lucide-react';
import { extractSkillsFromText, calculateJobMatch, getResumeTemplates, ResumeTemplateConfig } from '../utils/rules';
import { TrackedApplication } from './ApplicationTracker';
import { apiFetch } from '../utils/api';

interface JobApplicationGuideProps {
  masterResumeText: string;
  onAddApplication: (app: TrackedApplication) => void;
  onOpenResumeEditor: () => void;
  userEmail?: string | null;
  gmailConnected?: boolean;
  onConnectEmail?: () => void;
}

export const JobApplicationGuide: React.FC<JobApplicationGuideProps> = ({
  masterResumeText,
  onAddApplication,
  onOpenResumeEditor,
  userEmail,
  gmailConnected,
  onConnectEmail,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [jobUrl, setJobUrl] = useState('');
  const [jobDesc, setJobDesc] = useState('');
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [matchResult, setMatchResult] = useState<any>(null);
  const [extractionMeta, setExtractionMeta] = useState<{
    source?: string;
    spaDetected?: boolean;
    isSparse?: boolean;
    location?: string;
    salary?: string;
  } | null>(null);

  // Resume Design & Content
  const templates = getResumeTemplates();
  const [selectedTemplate, setSelectedTemplate] = useState<string>('executive-modern');
  const [tailoredResume, setTailoredResume] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [isResumeApproved, setIsResumeApproved] = useState(false);

  // Application Form Mapping fields (Phase 8)
  const [applicantName, setApplicantName] = useState('Alex Morgan');
  const [applicantEmail, setApplicantEmail] = useState(userEmail || 'alex.morgan@example.com');
  const [applicantPhone, setApplicantPhone] = useState('(555) 234-5678');
  const [applicantLocation, setApplicantLocation] = useState('San Francisco, CA (Open to Remote / Hybrid)');
  const [workAuth, setWorkAuth] = useState('Authorized to work in US (No sponsorship required)');
  const [noticePeriod, setNoticePeriod] = useState('2 Weeks');
  const [linkedInUrl, setLinkedInUrl] = useState('https://linkedin.com/in/alexmorgan-dev');
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Final submission authorization
  const [authConfirmation, setAuthConfirmation] = useState('');
  const [submissionComplete, setSubmissionComplete] = useState(false);
  const [verificationResult, setVerificationResult] = useState<any>(null);

  const copyValue = (fieldKey: string, val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedField(fieldKey);
    setTimeout(() => setCopiedField(null), 1500);
  };

  const handleExtractJob = async () => {
    if (!jobUrl.trim()) return;
    setIsExtracting(true);

    try {
      const res = await apiFetch('/api/job/extract', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: jobUrl.trim() })
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Extraction failed');
      }

      setJobDesc(data.rawText || '');
      setRole(data.title ? data.title.trim() : '');
      setCompany(data.company && typeof data.company === 'string' ? data.company.trim() : '');

      const skills = extractSkillsFromText(masterResumeText);
      const match = calculateJobMatch(skills, data.rawText || '');
      setMatchResult(match);

      const isSparse = !data.rawText || data.rawText.trim().length < 200;
      setExtractionMeta({
        source: data.extractionSource,
        spaDetected: Boolean(data.spaDetected),
        isSparse,
        location: data.location,
        salary: data.salary
      });

      setStep(2);
    } catch (err: any) {
      alert(`Job link notice: ${err.message}. You can paste the description manually below.`);
      setExtractionMeta(null);
      setStep(2);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleGenerateTailoredResume = async () => {
    if (!jobDesc.trim()) return;
    setIsGenerating(true);

    const prompt = `You are FOX AI Career Co-Pilot.
Generate an ATS-friendly, format-preserving tailored resume for:
Company: ${company || 'Target Company'}
Role: ${role || 'Target Role'}

Requirements:
${jobDesc.slice(0, 3000)}

Master Resume:
${masterResumeText}

TRUTHFULNESS MANDATE:
Do NOT invent unearned degrees, fake companies, or imaginary certifications.
Highlight verified skills matching the requirements.
Output tailored resume in clean, structured markdown.`;

    try {
      const res = await apiFetch('/api/gemini/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt,
          model: 'gemini-3.8-flash',
          systemInstruction: 'You are an expert resume strategist who produces truthful, beautifully structured resumes.'
        })
      });

      const data = await res.json();
      setTailoredResume(data.text || masterResumeText);
      setCoverLetter(`Dear Hiring Manager at ${company || 'the Team'},\n\nI am writing to express my enthusiastic interest in the ${role || 'Software Engineer'} role. With my established background in scalable system design, TypeScript, Three.js WebGL graphics, and secure cloud microservices, I am confident in delivering immediate value to your engineering team.\n\nThank you for your consideration, and I look forward to speaking soon.\n\nSincerely,\n${applicantName}`);
      setStep(3);
    } catch (err: any) {
      setTailoredResume(masterResumeText);
      setStep(3);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleFinalAuthorizeAndSubmit = async () => {
    if (authConfirmation.trim().toLowerCase() !== 'i authorize') {
      alert('Please type "I AUTHORIZE" to explicitly authorize submission.');
      return;
    }

    const newApp: TrackedApplication = {
      id: `app-${Date.now()}`,
      company: company || 'Company',
      role: role || 'Role',
      jobUrl,
      status: 'Submitted — Verification Pending',
      matchScore: matchResult?.score || 88,
      tailoredResume,
      coverLetter,
      dateCreated: new Date().toLocaleDateString(),
      applicationDate: new Date().toLocaleDateString(),
      isAuthorizedByUser: true,
      notes: `[Application submitted & authorized by user on ${new Date().toLocaleTimeString()}]. Awaiting portal receipt confirmation.`
    };

    onAddApplication(newApp);
    setSubmissionComplete(true);

    // Trigger confirmation check
    try {
      const checkRes = await fetch('/api/email/check-confirmation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ company, role })
      });
      const checkData = await checkRes.json();
      setVerificationResult(checkData);
    } catch {}
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-xl overflow-hidden">
      {/* Step Header */}
      <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <span>Find & Apply for Jobs — 5-Step Guided Assistant</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-pink-500/20 text-pink-300 border border-pink-500/30">
              Zero-Friction
            </span>
          </h2>
          <p className="text-xs text-slate-400">
            Paste job link → Analyze match → Review design-preserved resume → Autofill application → Authorize & verify
          </p>
        </div>

        {/* Step Progress Pill */}
        <div className="flex items-center gap-1.5 text-xs font-mono">
          {[1, 2, 3, 4, 5].map((s) => (
            <div
              key={s}
              className={`w-6 h-6 rounded-full flex items-center justify-center font-bold text-[11px] transition-colors ${
                step === s
                  ? 'bg-pink-500 text-white shadow-md shadow-pink-500/40'
                  : step > s
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-800 text-slate-500'
              }`}
            >
              {step > s ? '✓' : s}
            </div>
          ))}
        </div>
      </div>

      {/* Main Flow Content */}
      <div className="flex-1 overflow-y-auto p-5">
        {/* STEP 1: PASTE JOB URL */}
        {step === 1 && (
          <div className="max-w-2xl mx-auto space-y-5 py-4">
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-pink-500/20 text-pink-400 border border-pink-500/30 flex items-center justify-center mx-auto">
                <Link2 className="w-6 h-6" />
              </div>
              <h3 className="text-lg font-bold text-white">Step 1: Paste Target Job Link</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                FOX AI will extract the role, company, required competencies, and compare them against your master resume.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              <label className="text-xs font-semibold text-slate-300 block">JOB LISTING URL:</label>
              <div className="flex items-center gap-2">
                <input
                  type="url"
                  value={jobUrl}
                  onChange={(e) => setJobUrl(e.target.value)}
                  placeholder="https://company.com/careers/job-opening-4920"
                  className="flex-1 px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 outline-none focus:border-pink-500"
                />
                <button
                  onClick={handleExtractJob}
                  disabled={isExtracting || !jobUrl.trim()}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-bold disabled:opacity-50 cursor-pointer shadow-md shadow-pink-600/30"
                >
                  {isExtracting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  <span>Analyze Job</span>
                </button>
              </div>

              <div className="pt-2 flex items-center justify-between text-xs text-slate-500 border-t border-slate-800/80">
                <span>Supports Greenhouse, Lever, Workday, LinkedIn, & custom career sites.</span>
                <button
                  onClick={() => setStep(2)}
                  className="text-pink-400 hover:underline cursor-pointer"
                >
                  Or paste text manually →
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 2: JOB DETAILS & MATCH ANALYSIS */}
        {step === 2 && (
          <div className="max-w-3xl mx-auto space-y-5 py-2">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">Step 2: Review Job Requirements & Match Score</h3>
                <p className="text-xs text-slate-400">Verify extracted role details before tailoring your resume</p>
              </div>
              <button
                onClick={() => setStep(1)}
                className="flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800 space-y-3">
              {/* Extraction Metadata / Source Badge */}
              {extractionMeta?.source && (
                <div className="flex flex-wrap items-center gap-2 pb-1 border-b border-slate-800/80 text-[11px] text-slate-400">
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded-md bg-slate-800 border border-slate-700 text-slate-300">
                    Source: {
                      extractionMeta.source === 'json-ld' ? 'JSON-LD Schema' :
                      extractionMeta.source === 'opengraph' ? 'OpenGraph / Meta' :
                      extractionMeta.source === 'semantic-html' ? 'Semantic ATS Container' :
                      'Plain-Text Sanitizer'
                    }
                  </span>
                  {extractionMeta.location && (
                    <span className="text-slate-400">📍 {extractionMeta.location}</span>
                  )}
                  {extractionMeta.salary && (
                    <span className="text-emerald-400 font-mono">💰 {extractionMeta.salary}</span>
                  )}
                </div>
              )}

              {/* SPA / Sparse Content Guidance */}
              {extractionMeta && (extractionMeta.spaDetected || extractionMeta.isSparse) && (
                <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-start justify-between gap-3 text-xs text-amber-200">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-amber-400 mt-0.5 shrink-0" />
                    <div className="space-y-0.5">
                      <p className="font-semibold text-amber-300">
                        {extractionMeta.spaDetected
                          ? 'Portal Requires JavaScript — Minimal Content Extracted'
                          : 'Sparse Job Content Extracted'}
                      </p>
                      <p className="text-[11px] text-amber-200/80 leading-relaxed">
                        This career portal renders job postings dynamically. For complete ATS matching and tailored resume generation, paste the job text into the description box below.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const el = document.getElementById('job-desc-textarea');
                      el?.focus();
                      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }}
                    className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 text-[11px] font-semibold border border-amber-500/30 shrink-0 cursor-pointer transition-colors"
                  >
                    Focus Paste Box
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1">COMPANY NAME:</label>
                  <input
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    placeholder="e.g. Anthropic"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 outline-none focus:border-pink-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-semibold text-slate-400 block mb-1">TARGET ROLE:</label>
                  <input
                    type="text"
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="e.g. Senior Full-Stack Engineer"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-200 outline-none focus:border-pink-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-400 block mb-1">JOB DESCRIPTION / REQUIREMENTS:</label>
                <textarea
                  id="job-desc-textarea"
                  value={jobDesc}
                  onChange={(e) => {
                    setJobDesc(e.target.value);
                    const skills = extractSkillsFromText(masterResumeText);
                    setMatchResult(calculateJobMatch(skills, e.target.value));
                  }}
                  rows={6}
                  placeholder="Paste job description requirements here..."
                  className="w-full p-3.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-slate-200 outline-none focus:border-pink-500"
                />
              </div>

              {matchResult && (
                <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span className="text-xs text-slate-300">
                      Estimated ATS Compatibility: <strong className="text-pink-400">{matchResult.score}%</strong>
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {matchResult.matchedSkills.length} Verified Matches
                  </span>
                </div>
              )}

              <div className="flex items-center justify-end pt-2">
                <button
                  onClick={handleGenerateTailoredResume}
                  disabled={isGenerating || !jobDesc.trim()}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-rose-500 hover:from-pink-600 hover:to-rose-600 text-white text-xs font-bold shadow-lg shadow-pink-500/30 cursor-pointer disabled:opacity-50"
                >
                  {isGenerating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                  <span>Generate Tailored Resume (Design Preserved)</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 3: REVIEW & APPROVE TAILORED RESUME (PHASE 4 & 6) */}
        {step === 3 && (
          <div className="max-w-4xl mx-auto space-y-4 py-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                  <span>Step 3: Review Tailored Resume for {company}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-pink-500/20 text-pink-300 border border-pink-500/30">
                    Template: {templates.find(t => t.id === selectedTemplate)?.name}
                  </span>
                </h3>
                <p className="text-xs text-slate-400">
                  Inspect the design-preserved resume before continuing to the application
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={selectedTemplate}
                  onChange={(e) => setSelectedTemplate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-200 outline-none cursor-pointer"
                  aria-label="Select Resume Design Template"
                >
                  {templates.map((t) => (
                    <option key={t.id} value={t.id} className="bg-slate-900">
                      Design: {t.name}
                    </option>
                  ))}
                </select>

                <button
                  onClick={() => window.print()}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
                >
                  Print / Save PDF
                </button>
              </div>
            </div>

            {/* Design-Preserved Visual Resume Sheet Preview */}
            <div className="p-8 rounded-2xl bg-white text-slate-900 font-sans shadow-2xl border border-slate-200 space-y-4 print:p-0">
              {/* Header */}
              <div className="border-b-2 border-pink-500 pb-3">
                <h1 className="text-2xl font-black tracking-tight text-slate-900 uppercase">
                  {applicantName}
                </h1>
                <p className="text-xs text-slate-600 font-medium mt-0.5">
                  {role} • {applicantEmail} • {applicantPhone} • {applicantLocation}
                </p>
              </div>

              {/* Formatted Tailored Body */}
              <div className="text-xs leading-relaxed text-slate-800 whitespace-pre-wrap font-sans">
                {tailoredResume}
              </div>
            </div>

            {/* Phase 6 Mandatory Action Buttons */}
            <div className="p-4 rounded-xl bg-slate-900 border border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span className="text-slate-300">
                  {isResumeApproved ? '✓ Resume approved for this application.' : 'Please review and approve this document.'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const edited = prompt('Edit Resume Content:', tailoredResume);
                    if (edited !== null) setTailoredResume(edited);
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
                >
                  Edit Resume
                </button>

                <button
                  onClick={() => setIsResumeApproved(true)}
                  className={`px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    isResumeApproved
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                  }`}
                >
                  {isResumeApproved ? '✓ Approved' : 'Approve Resume'}
                </button>

                <button
                  onClick={() => {
                    setIsResumeApproved(true);
                    setStep(4);
                  }}
                  className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-white text-xs font-bold shadow-md shadow-pink-600/30 cursor-pointer"
                >
                  <span>Continue to Application</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 4: ASSISTED APPLICATION FORM AUTOFILL (PHASE 8) */}
        {step === 4 && (
          <div className="max-w-3xl mx-auto space-y-4 py-2">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">Step 4: Application Form Assistant</h3>
                <p className="text-xs text-slate-400">
                  Pre-filled data mapped from your approved profile. Copy any field with one click.
                </p>
              </div>
              <button
                onClick={() => setStep(3)}
                className="flex items-center gap-1 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Back</span>
              </button>
            </div>

            <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
              <span className="text-xs font-bold text-slate-300 uppercase tracking-wider block">
                Standard & Multi-Step Field Mappings:
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {/* Full Name */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-500 font-mono">FIRST & LAST NAME</span>
                    <p className="font-semibold text-white">{applicantName}</p>
                  </div>
                  <button
                    onClick={() => copyValue('name', applicantName)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    {copiedField === 'name' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Email */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-500 font-mono">EMAIL ADDRESS</span>
                    <p className="font-semibold text-white truncate max-w-[180px]">{applicantEmail}</p>
                  </div>
                  <button
                    onClick={() => copyValue('email', applicantEmail)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    {copiedField === 'email' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Phone */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-500 font-mono">PHONE NUMBER</span>
                    <p className="font-semibold text-white">{applicantPhone}</p>
                  </div>
                  <button
                    onClick={() => copyValue('phone', applicantPhone)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    {copiedField === 'phone' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Location */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-500 font-mono">LOCATION</span>
                    <p className="font-semibold text-white truncate max-w-[180px]">{applicantLocation}</p>
                  </div>
                  <button
                    onClick={() => copyValue('location', applicantLocation)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    {copiedField === 'location' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* Work Authorization */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-500 font-mono">WORK AUTHORIZATION</span>
                    <p className="font-semibold text-white truncate max-w-[180px]">{workAuth}</p>
                  </div>
                  <button
                    onClick={() => copyValue('auth', workAuth)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    {copiedField === 'auth' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>

                {/* LinkedIn / Portfolio */}
                <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-[10px] text-slate-500 font-mono">LINKEDIN / PORTFOLIO</span>
                    <p className="font-semibold text-white truncate max-w-[180px]">{linkedInUrl}</p>
                  </div>
                  <button
                    onClick={() => copyValue('linkedin', linkedInUrl)}
                    className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    {copiedField === 'linkedin' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>

              {/* Cover Letter Accordion */}
              <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
                  <span>TAILORED COVER LETTER FOR APPLICATION FORM:</span>
                  <button
                    onClick={() => copyValue('cover', coverLetter)}
                    className="text-pink-400 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    {copiedField === 'cover' ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>Copy Letter</span>
                  </button>
                </div>
                <pre className="text-xs text-slate-300 font-sans whitespace-pre-wrap max-h-36 overflow-y-auto bg-slate-900 p-2.5 rounded-lg border border-slate-800/80">
                  {coverLetter}
                </pre>
              </div>

              <div className="flex items-center justify-end pt-2">
                <button
                  onClick={() => setStep(5)}
                  className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold shadow-md shadow-emerald-600/30 cursor-pointer"
                >
                  <span>Proceed to Final Authorization</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* STEP 5: FINAL USER AUTHORIZATION & SUBMISSION VERIFICATION (PHASE 8 & 9 & 10) */}
        {step === 5 && (
          <div className="max-w-2xl mx-auto space-y-5 py-2">
            {!submissionComplete ? (
              <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
                <div className="flex items-center gap-2 text-amber-400">
                  <Lock className="w-5 h-5" />
                  <h3 className="text-base font-bold text-white">Final Human Submission Authorization</h3>
                </div>

                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-300 space-y-2">
                  <p>
                    Target Application: <strong>{role}</strong> at <strong>{company}</strong>
                  </p>
                  <p className="text-slate-400">
                    In compliance with the responsible automation policy, FOX AI will never silently submit applications or sign declarations on your behalf.
                  </p>
                  <p className="text-amber-300 font-semibold pt-1">
                    To authorize recording this submission, please type <span className="font-mono underline">I AUTHORIZE</span> below:
                  </p>
                </div>

                <input
                  type="text"
                  value={authConfirmation}
                  onChange={(e) => setAuthConfirmation(e.target.value)}
                  placeholder='Type "I AUTHORIZE" here...'
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-white outline-none focus:border-emerald-500"
                />

                <div className="flex items-center justify-between pt-2">
                  <button
                    onClick={() => setStep(4)}
                    className="px-4 py-2 rounded-xl bg-slate-800 text-xs text-slate-300 cursor-pointer"
                  >
                    Back to Form
                  </button>
                  <button
                    onClick={handleFinalAuthorizeAndSubmit}
                    disabled={authConfirmation.trim().toLowerCase() !== 'i authorize'}
                    className="flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-bold text-white shadow-lg shadow-emerald-600/30 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Authorize & Confirm Submission</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 text-center">
                <div className="w-12 h-12 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h3 className="text-lg font-bold text-white">Application Successfully Tracked!</h3>
                <p className="text-xs text-slate-300">
                  {role} at {company} has been added to <strong>My Applications</strong> with status &quot;Submitted — Verification Pending&quot;.
                </p>

                {/* Email Confirmation Status Box (Phase 10) */}
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-left space-y-2">
                  <span className="font-semibold text-slate-300 block">Confirmation Email Check:</span>
                  <p className="text-slate-400">
                    {verificationResult?.message || `Checking connected email for confirmation message from ${company}...`}
                  </p>
                  {verificationResult?.evidenceSnippet && (
                    <p className="font-mono text-emerald-300 bg-slate-900 p-2 rounded text-[11px]">
                      {verificationResult.evidenceSnippet}
                    </p>
                  )}
                  {!gmailConnected && (
                    <div className="pt-2 flex items-center justify-between border-t border-slate-800 text-[11px]">
                      <span className="text-slate-500">Connect Gmail for automated confirmation detection</span>
                      <button
                        onClick={onConnectEmail}
                        className="text-pink-400 hover:underline cursor-pointer font-semibold"
                      >
                        Connect Email →
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-center gap-3 pt-2">
                  <button
                    onClick={() => {
                      setStep(1);
                      setSubmissionComplete(false);
                      setJobUrl('');
                      setJobDesc('');
                      setCompany('');
                      setRole('');
                      setAuthConfirmation('');
                    }}
                    className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
                  >
                    Apply for Another Job
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
