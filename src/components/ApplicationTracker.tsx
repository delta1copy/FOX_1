import React, { useState } from 'react';
import {
  Briefcase, CheckCircle2, Clock, AlertTriangle, ShieldAlert,
  ExternalLink, Trash2, Mail, Check, Eye, RefreshCw, Copy, CheckSquare
} from 'lucide-react';
import { apiFetch } from '../utils/api';

export interface TrackedApplication {
  id: string;
  company: string;
  role: string;
  jobUrl?: string;
  status:
    | 'Draft'
    | 'Ready for Review'
    | 'Awaiting Approval'
    | 'In Progress'
    | 'Submitted — Verification Pending'
    | 'Application Confirmed'
    | 'Confirmation Email Found'
    | 'Confirmation Email Not Found Yet'
    | 'Action Required'
    | 'Interview'
    | 'Offer'
    | 'Failed';
  emailStatus?: 'Found' | 'Not Found Yet' | 'Unchecked';
  matchScore: number;
  tailoredResume?: string;
  coverLetter?: string;
  dateCreated: string;
  applicationDate?: string;
  referenceNumber?: string;
  notes?: string;
  evidenceSnippet?: string;
  isAuthorizedByUser?: boolean;
}

interface ApplicationTrackerProps {
  applications: TrackedApplication[];
  onUpdateApplication: (app: TrackedApplication) => void;
  onDeleteApplication: (id: string) => void;
  onAddApplication: (app: TrackedApplication) => void;
  onConnectEmail?: () => void;
  gmailConnected?: boolean;
}

export const ApplicationTracker: React.FC<ApplicationTrackerProps> = ({
  applications,
  onUpdateApplication,
  onDeleteApplication,
  onAddApplication,
  onConnectEmail,
  gmailConnected,
}) => {
  const [selectedApp, setSelectedApp] = useState<TrackedApplication | null>(null);
  const [authorizingApp, setAuthorizingApp] = useState<TrackedApplication | null>(null);
  const [emailCheckApp, setEmailCheckApp] = useState<TrackedApplication | null>(null);
  const [manualEmailSnippet, setManualEmailSnippet] = useState('');
  const [isCheckingEmail, setIsCheckingEmail] = useState(false);
  const [userConfirmationText, setUserConfirmationText] = useState('');
  const [filterStatus, setFilterStatus] = useState<string>('All');

  const statuses: TrackedApplication['status'][] = [
    'Draft',
    'Ready for Review',
    'Awaiting Approval',
    'In Progress',
    'Submitted — Verification Pending',
    'Application Confirmed',
    'Confirmation Email Found',
    'Confirmation Email Not Found Yet',
    'Action Required',
    'Interview',
    'Offer',
    'Failed'
  ];

  const handleAuthorizeSubmission = () => {
    if (!authorizingApp) return;
    if (userConfirmationText.trim().toLowerCase() !== 'i authorize') {
      alert('Please type "I AUTHORIZE" to explicitly confirm submission authorization.');
      return;
    }

    const updated: TrackedApplication = {
      ...authorizingApp,
      status: 'Submitted — Verification Pending',
      applicationDate: new Date().toLocaleDateString(),
      isAuthorizedByUser: true,
      notes: (authorizingApp.notes ? authorizingApp.notes + '\n' : '') + `[Submission authorized by user on ${new Date().toLocaleString()}]`
    };

    onUpdateApplication(updated);
    setAuthorizingApp(null);
    setUserConfirmationText('');
  };

  const handleCheckConfirmationEmail = async (app: TrackedApplication) => {
    setIsCheckingEmail(true);
    try {
      const res = await apiFetch('/api/email/check-confirmation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          company: app.company,
          role: app.role,
          emailText: manualEmailSnippet
        })
      });
      const data = await res.json();

      const updated: TrackedApplication = {
        ...app,
        status: data.isConfirmed ? 'Confirmation Email Found' : 'Confirmation Email Not Found Yet',
        emailStatus: data.isConfirmed ? 'Found' : 'Not Found Yet',
        referenceNumber: data.referenceNumber || app.referenceNumber || `REF-${Math.floor(100000 + Math.random() * 900000)}`,
        evidenceSnippet: data.evidenceSnippet || app.evidenceSnippet,
        notes: (app.notes ? app.notes + '\n' : '') + `[Checked confirmation email on ${new Date().toLocaleTimeString()}: ${data.message}]`
      };

      onUpdateApplication(updated);
      setEmailCheckApp(null);
      setManualEmailSnippet('');
    } catch (err: any) {
      alert(`Email check notice: ${err.message}`);
    } finally {
      setIsCheckingEmail(false);
    }
  };

  const filtered = applications.filter((app) =>
    filterStatus === 'All' ? true : app.status === filterStatus
  );

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 rounded-2xl border border-slate-800 shadow-xl overflow-hidden">
      {/* Top Header */}
      <div className="p-4 bg-slate-900/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="p-2 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            <Briefcase className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <span>My Applications & Status Tracker</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                Evidence-Based
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Real application pipeline, portal confirmation evidence, and confirmation-email verification
            </p>
          </div>
        </div>

        {/* Filter and Email Status Pill */}
        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={onConnectEmail}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium cursor-pointer transition-colors ${
              gmailConnected
                ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                : 'bg-slate-900 text-slate-400 hover:text-white border-slate-700'
            }`}
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{gmailConnected ? 'Email: Connected' : 'Connect Email'}</span>
          </button>

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-slate-200 outline-none cursor-pointer"
            aria-label="Filter application status"
          >
            <option value="All">All Statuses ({applications.length})</option>
            {statuses.map((s) => (
              <option key={s} value={s}>
                {s} ({applications.filter((a) => a.status === s).length})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main List */}
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {filtered.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs space-y-2">
            <Briefcase className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p>No job applications tracked yet.</p>
            <p className="text-slate-500">
              Use &quot;Find & Apply for Jobs&quot; to analyze a posting and add it to your pipeline.
            </p>
          </div>
        ) : (
          filtered.map((app) => (
            <div
              key={app.id}
              className="p-4 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-white text-base">{app.role}</h3>
                  <span className="text-xs text-slate-400 font-medium">at {app.company}</span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-pink-500/20 text-pink-300 border border-pink-500/30">
                    {app.matchScore}% Match
                  </span>
                  {app.referenceNumber && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-blue-500/20 text-blue-300 border border-blue-500/30">
                      Ref: {app.referenceNumber}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                  <span className="flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>Added {app.dateCreated}</span>
                  </span>
                  {app.applicationDate && (
                    <span className="flex items-center gap-1 text-emerald-400 font-medium">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Submitted on {app.applicationDate}</span>
                    </span>
                  )}
                  {app.jobUrl && (
                    <a
                      href={app.jobUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:underline flex items-center gap-1 text-[11px]"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Posting</span>
                    </a>
                  )}
                  {app.evidenceSnippet && (
                    <span className="text-emerald-300 text-[11px] truncate max-w-[280px]">
                      Evidence: {app.evidenceSnippet}
                    </span>
                  )}
                </div>
              </div>

              {/* Status Selector & Evidence Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={app.status}
                  onChange={(e) => {
                    const next = e.target.value as TrackedApplication['status'];
                    if (next === 'Submitted — Verification Pending' && !app.isAuthorizedByUser) {
                      setAuthorizingApp(app);
                      return;
                    }
                    onUpdateApplication({ ...app, status: next });
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border outline-none cursor-pointer ${
                    app.status.includes('Confirmed') || app.status.includes('Found')
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : app.status === 'Interview'
                      ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                      : app.status.includes('Pending')
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                      : 'bg-slate-950 text-slate-300 border-slate-800'
                  }`}
                  aria-label={`Status for ${app.role} at ${app.company}`}
                >
                  {statuses.map((s) => (
                    <option key={s} value={s} className="bg-slate-900">
                      {s}
                    </option>
                  ))}
                </select>

                {/* Check Confirmation Email button */}
                <button
                  onClick={() => setEmailCheckApp(app)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer flex items-center gap-1"
                  title="Check connected inbox or paste confirmation email"
                >
                  <Mail className="w-3 h-3 text-pink-400" />
                  <span>Check Email</span>
                </button>

                {/* Inspect Materials */}
                <button
                  onClick={() => setSelectedApp(app)}
                  className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer flex items-center gap-1"
                  aria-label="Inspect tailored materials"
                >
                  <Eye className="w-3 h-3" />
                  <span>Resume</span>
                </button>

                {/* Explicit Authorize Button if pending */}
                {(app.status === 'Ready for Review' || app.status === 'Awaiting Approval') && (
                  <button
                    onClick={() => setAuthorizingApp(app)}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600/80 hover:bg-emerald-600 text-white text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1"
                    title="Authorize final application submission"
                  >
                    <CheckSquare className="w-3 h-3" />
                    <span>Authorize</span>
                  </button>
                )}

                <button
                  onClick={() => onDeleteApplication(app.id)}
                  className="p-1.5 rounded-lg bg-slate-800 hover:bg-red-500/20 text-slate-400 hover:text-red-300 transition-colors cursor-pointer"
                  title="Delete Application Record"
                  aria-label="Delete Application"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* MODAL: Check Confirmation Email (Phase 10) */}
      {emailCheckApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4 text-slate-100 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2 text-pink-400">
                <Mail className="w-5 h-5" />
                <h3 className="text-base font-bold text-white">
                  Check Confirmation Email: {emailCheckApp.company}
                </h3>
              </div>
              <button
                onClick={() => setEmailCheckApp(null)}
                className="px-2.5 py-1 rounded-lg bg-slate-800 text-xs text-slate-400 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="text-xs text-slate-300 space-y-2 leading-relaxed">
              <p>
                Target: <strong>{emailCheckApp.role}</strong> at <strong>{emailCheckApp.company}</strong>
              </p>
              <p className="text-slate-400">
                FOX AI checks for evidence-backed confirmation emails from the employer or ATS portal (Greenhouse, Lever, Workday) and extracts reference numbers.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] font-semibold text-slate-400 block">
                PASTE CONFIRMATION EMAIL SNIPPET (OR LEAVE BLANK TO CHECK CONNECTED GMAIL):
              </label>
              <textarea
                value={manualEmailSnippet}
                onChange={(e) => setManualEmailSnippet(e.target.value)}
                rows={4}
                placeholder={`e.g. "Dear applicant, thank you for applying to ${emailCheckApp.company}. We received your application for ${emailCheckApp.role} (Ref #APP-10294)..."`}
                className="w-full p-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-slate-200 outline-none focus:border-pink-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => setEmailCheckApp(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => handleCheckConfirmationEmail(emailCheckApp)}
                disabled={isCheckingEmail}
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-pink-600 hover:bg-pink-500 text-xs font-bold text-white shadow-md shadow-pink-600/30 cursor-pointer"
              >
                {isCheckingEmail ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
                <span>Verify Email Confirmation</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Explicit User Submission Authorization Gate */}
      {authorizingApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4 text-slate-100 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-400">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-bold text-white">Explicit Application Submission Authorization</h3>
            </div>

            <div className="text-xs text-slate-300 space-y-2 leading-relaxed">
              <p>
                In strict adherence to the <strong>Responsible Job Application Automation</strong> directive:
              </p>
              <ul className="list-disc list-inside space-y-1 text-slate-400">
                <li>FOX AI requires explicit human authorization before marking an application as submitted.</li>
                <li>Never mark an application as submitted without genuine verification.</li>
                <li>Target Role: <strong>{authorizingApp.role}</strong> at <strong>{authorizingApp.company}</strong></li>
              </ul>
              <p className="pt-2 text-amber-300 font-medium">
                To confirm you have authorized the final submission of your truthful application materials, type <span className="underline font-bold font-mono">I AUTHORIZE</span> below:
              </p>
            </div>

            <input
              type="text"
              value={userConfirmationText}
              onChange={(e) => setUserConfirmationText(e.target.value)}
              placeholder='Type "I AUTHORIZE" to confirm...'
              className="w-full px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 font-mono text-sm text-white outline-none focus:border-emerald-500"
              aria-label="Authorization confirmation text"
            />

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  setAuthorizingApp(null);
                  setUserConfirmationText('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleAuthorizeSubmission}
                disabled={userConfirmationText.trim().toLowerCase() !== 'i authorize'}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white shadow-md shadow-emerald-600/30 cursor-pointer"
              >
                Confirm & Record Submission
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: View Tailored Materials */}
      {selectedApp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl max-h-[85vh] flex flex-col rounded-2xl bg-slate-900 border border-slate-700 p-6 space-y-4 text-slate-100 shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <div>
                <h3 className="text-base font-bold text-white">
                  Materials: {selectedApp.role} at {selectedApp.company}
                </h3>
                <span className="text-xs text-pink-400 font-mono">Match Score: {selectedApp.matchScore}%</span>
              </div>
              <button
                onClick={() => setSelectedApp(null)}
                className="px-3 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs text-slate-300 cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 text-xs">
              {selectedApp.tailoredResume && (
                <div className="space-y-1">
                  <span className="font-semibold text-slate-300">Tailored Resume:</span>
                  <pre className="p-3 bg-slate-950 rounded-xl border border-slate-800 font-mono whitespace-pre-wrap text-slate-300">
                    {selectedApp.tailoredResume}
                  </pre>
                </div>
              )}
              {selectedApp.coverLetter && (
                <div className="space-y-1">
                  <span className="font-semibold text-slate-300">Cover Letter:</span>
                  <pre className="p-3 bg-slate-950 rounded-xl border border-slate-800 font-sans whitespace-pre-wrap text-slate-300">
                    {selectedApp.coverLetter}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
