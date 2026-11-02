import React, { useState, useEffect } from 'react';
import {
  Mail, Send, CheckCircle2, AlertCircle, RefreshCw, ShieldCheck,
  Lock, Eye, ArrowRight, Clock, HelpCircle, ChevronDown, ChevronRight,
  ExternalLink, Inbox, Check, X, AlertTriangle, FileText
} from 'lucide-react';
import {
  EmailConnectionState,
  JobEmailMatchResult,
  matchJobEmailEvent,
  validateTestEmailRequest
} from '../utils/rules';
import { TrackedApplication } from './ApplicationTracker';
import { apiFetch } from '../utils/api';

interface EmailVerificationCenterProps {
  applications: TrackedApplication[];
  currentUserEmail?: string | null;
  onOpenSettings?: () => void;
}

export const EmailVerificationCenter: React.FC<EmailVerificationCenterProps> = ({
  applications,
  currentUserEmail,
  onOpenSettings
}) => {
  // Connection state
  const [connectionState, setConnectionState] = useState<EmailConnectionState>('Not connected');
  const [providerDetails, setProviderDetails] = useState<string>('FOX AI Safe Sandbox (Local)');
  const [isCheckingStatus, setIsCheckingStatus] = useState(false);

  // Test email state
  const [recipient, setRecipient] = useState(currentUserEmail || 'alex.morgan@example.com');
  const [sender, setSender] = useState('fox-ai-test@sandbox.local');
  const [subject, setSubject] = useState('FOX AI email integration test');
  const [body, setBody] = useState('This is a harmless automated test email from FOX AI to verify provider dispatch, delivery proof, and inbox receipt.');
  const [userApproved, setUserApproved] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [sendResult, setSendResult] = useState<any>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  // Sandbox messages inbox
  const [sandboxMessages, setSandboxMessages] = useState<any[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<any | null>(null);
  const [isRefreshingInbox, setIsRefreshingInbox] = useState(false);

  // Email confirmation matching testing
  const [testEmailSubject, setTestEmailSubject] = useState('Thank you for applying to Anthropic — Application Received (REQ-9912)');
  const [testEmailBody, setTestEmailBody] = useState(`Dear Alex,
Thank you for submitting your application for Full-Stack Systems Engineer at Anthropic.
We have received your resume and application materials. Your reference number is REQ-9912.
Our recruiting team will review your qualifications and reach out if there is a match.`);
  const [matchedResult, setMatchedResult] = useState<JobEmailMatchResult | null>(null);

  // Expandable diagnostics
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Fetch email status and sandbox messages on mount
  useEffect(() => {
    fetchStatus();
    fetchSandboxMessages();
  }, []);

  const fetchStatus = async () => {
    setIsCheckingStatus(true);
    try {
      const res = await apiFetch('/api/email/status');
      if (res.ok) {
        const data = await res.json();
        setConnectionState(data.state || 'Not connected');
        setProviderDetails(data.provider || 'FOX AI Safe Sandbox (Local)');
      }
    } catch {
      setConnectionState('Verification failed');
    } finally {
      setIsCheckingStatus(false);
    }
  };

  const fetchSandboxMessages = async () => {
    setIsRefreshingInbox(true);
    try {
      const res = await apiFetch('/api/email/sandbox-messages');
      if (res.ok) {
        const data = await res.json();
        setSandboxMessages(data.messages || []);
      }
    } catch {
      // ignore
    } finally {
      setIsRefreshingInbox(false);
    }
  };

  const handleSendTestEmail = async () => {
    setSendError(null);
    setSendResult(null);

    const validation = validateTestEmailRequest({
      sender,
      recipient,
      subject,
      body,
      approved: userApproved
    });

    if (!validation.valid) {
      setSendError(validation.error || 'Validation failed');
      return;
    }

    setIsSending(true);
    setConnectionState('Test email sent');

    try {
      const res = await apiFetch('/api/email/send-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sender,
          recipient,
          subject,
          body,
          approved: userApproved,
          mode: connectionState.includes('Google') ? 'gmail' : 'sandbox'
        })
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || 'Failed to dispatch test email');
      }

      setSendResult(data);
      setConnectionState('Delivery confirmed');
      setRetryCount(0);
      fetchSandboxMessages();
    } catch (err: any) {
      setSendError(err.message);
      setConnectionState('Verification failed');
    } finally {
      setIsSending(false);
    }
  };

  const handleMatchTestEmail = () => {
    const result = matchJobEmailEvent(
      {
        subject: testEmailSubject,
        body: testEmailBody,
        sender: 'recruiting@anthropic.com',
        date: new Date().toLocaleDateString()
      },
      applications.map(a => ({
        id: a.id,
        company: a.company,
        role: a.role,
        referenceNumber: a.referenceNumber
      }))
    );
    setMatchedResult(result);
  };

  const getStatusBadge = (state: EmailConnectionState) => {
    switch (state) {
      case 'Connected and verified':
      case 'Delivery confirmed':
      case 'Email received':
        return {
          bg: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
          icon: <CheckCircle2 className="w-4 h-4 text-emerald-400" />
        };
      case 'Test email sent':
      case 'Configuration detected, connection not verified':
        return {
          bg: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
          icon: <Clock className="w-4 h-4 text-blue-400" />
        };
      case 'Authorization required':
        return {
          bg: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
          icon: <AlertTriangle className="w-4 h-4 text-amber-400" />
        };
      case 'Verification failed':
        return {
          bg: 'bg-rose-500/20 text-rose-400 border-rose-500/30',
          icon: <AlertCircle className="w-4 h-4 text-rose-400" />
        };
      default:
        return {
          bg: 'bg-slate-800 text-slate-300 border-slate-700',
          icon: <Mail className="w-4 h-4 text-slate-400" />
        };
    }
  };

  const statusBadge = getStatusBadge(connectionState);

  return (
    <div className="h-full overflow-y-auto space-y-6 max-w-6xl mx-auto w-full pb-12 select-text">
      {/* Header Banner */}
      <div className="p-6 rounded-2xl bg-gradient-to-r from-blue-950/40 via-purple-950/30 to-slate-900 border border-blue-500/20 shadow-xl relative overflow-hidden">
        <div className="relative z-10 max-w-3xl space-y-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-500/30 text-blue-300 text-xs font-semibold">
            <Mail className="w-3.5 h-3.5" />
            <span>Email Testing, Gmail Verification & Confirmation Tracking</span>
          </div>
          <h2 className="text-2xl font-black text-white tracking-tight">
            Safe Email Verification Center
          </h2>
          <p className="text-xs text-slate-300 leading-relaxed font-normal">
            Safely test email dispatch in a harmless sandbox without sending emails to random recipients, verify official Google Workspace read-only authorization, and automatically categorize job application confirmation messages.
          </p>
        </div>
      </div>

      {/* Real Evidence-Based Status Card */}
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Verified Connection Status
            </div>
            <div className="flex items-center gap-2.5">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold border ${statusBadge.bg}`}>
                {statusBadge.icon}
                <span>{connectionState}</span>
              </span>
              <span className="text-xs text-slate-400 font-mono">
                Provider: {providerDetails}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={fetchStatus}
              disabled={isCheckingStatus}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isCheckingStatus ? 'animate-spin' : ''}`} />
              <span>Refresh Status</span>
            </button>
            {onOpenSettings && (
              <button
                onClick={onOpenSettings}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-xs font-bold text-white transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Connect Gmail (OAuth)</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs text-slate-400 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1 leading-relaxed">
            <p className="text-slate-300 font-medium">Privacy & Security Guarantee:</p>
            <p>
              FOX AI strictly requests minimum read-only permissions (<code className="text-pink-300 bg-slate-900 px-1 py-0.5 rounded">gmail.readonly</code>) only when authorized. FOX AI never requests or stores email passwords, never sends unapproved emails, and never shares your resume with testing services.
            </p>
          </div>
        </div>
      </div>

      {/* 2-Column Grid: Send Test Email & Testing Sandbox Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Panel A: Send and Verify a Test Email */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Send className="w-4 h-4 text-pink-400" />
              <h3 className="font-bold text-white text-sm">Send and Verify Test Email</h3>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-pink-500/10 text-pink-300 border border-pink-500/20">
              Harmless Sandbox
            </span>
          </div>

          <p className="text-xs text-slate-400">
            Preview the exact sender, recipient, and message before dispatching. Human authorization is strictly required.
          </p>

          <div className="space-y-3 text-xs">
            <div>
              <label className="text-slate-400 block mb-1 font-medium">SENDER (MTA FROM):</label>
              <input
                type="text"
                value={sender}
                onChange={(e) => setSender(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-pink-500 font-mono text-xs"
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1 font-medium">RECIPIENT (MTA TO):</label>
              <input
                type="email"
                value={recipient}
                onChange={(e) => setRecipient(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-pink-500 font-mono text-xs"
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1 font-medium">SUBJECT:</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-pink-500 text-xs"
              />
            </div>

            <div>
              <label className="text-slate-400 block mb-1 font-medium">MESSAGE BODY:</label>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                rows={3}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-slate-200 focus:outline-none focus:border-pink-500 text-xs"
              />
            </div>

            {/* Approval Gate */}
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 space-y-2">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={userApproved}
                  onChange={(e) => setUserApproved(e.target.checked)}
                  className="rounded border-slate-700 text-pink-600 focus:ring-0 cursor-pointer"
                />
                <span className="text-xs text-slate-300 font-medium">
                  I explicitly approve sending this test email to the safe test sandbox buffer.
                </span>
              </label>
            </div>

            {sendError && (
              <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{sendError}</span>
              </div>
            )}

            {sendResult && (
              <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs space-y-1">
                <div className="flex items-center gap-1.5 font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Delivery Confirmed</span>
                </div>
                <p className="text-[11px] text-emerald-200/90 font-mono">
                  Message ID: {sendResult.messageId}
                </p>
                <p className="text-[11px] text-slate-400">
                  {sendResult.providerResponse?.deliveryProof}
                </p>
              </div>
            )}

            <button
              onClick={handleSendTestEmail}
              disabled={isSending || !userApproved}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-pink-600 hover:bg-pink-500 disabled:opacity-50 text-white font-bold text-xs shadow-lg shadow-pink-600/30 transition-all cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'Dispatching & Verifying...' : 'Send Test Email'}</span>
            </button>
          </div>
        </div>

        {/* Panel B: Safe Test Sandbox Inbox */}
        <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4 flex flex-col h-[520px]">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Inbox className="w-4 h-4 text-blue-400" />
              <h3 className="font-bold text-white text-sm">Safe Test Inbox</h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20">
                Simulation — no real email sent
              </span>
              <button
                onClick={fetchSandboxMessages}
                disabled={isRefreshingInbox}
                className="p-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Refresh Inbox"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingInbox ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2 pr-1">
            {sandboxMessages.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-500 space-y-2">
                <Inbox className="w-8 h-8 opacity-40" />
                <p className="text-xs">Testing mailbox is empty. Dispatch a test email on the left to see it arrive here.</p>
              </div>
            ) : (
              sandboxMessages.map((msg) => (
                <div
                  key={msg.id}
                  onClick={() => setSelectedMessage(msg)}
                  className={`p-3 rounded-xl border transition-all cursor-pointer text-xs space-y-1.5 ${
                    selectedMessage?.id === msg.id
                      ? 'bg-slate-800/90 border-blue-500/50'
                      : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-white truncate max-w-[220px]">
                      {msg.sender}
                    </span>
                    <span className="text-[10px] font-mono text-slate-400">
                      {msg.timestamp}
                    </span>
                  </div>
                  <div className="text-slate-200 font-medium truncate">
                    {msg.subject}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 pt-1">
                    <span className="font-mono text-blue-400">{msg.provider}</span>
                    <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-400 font-semibold uppercase">
                      {msg.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>

          {selectedMessage && (
            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-2 max-h-44 overflow-y-auto">
              <div className="flex items-center justify-between text-[11px] border-b border-slate-800/80 pb-1">
                <span className="font-bold text-slate-300">Message Preview:</span>
                <span className="font-mono text-[10px] text-slate-500">{selectedMessage.id}</span>
              </div>
              <p className="text-slate-300 text-[11px] leading-relaxed whitespace-pre-wrap">
                {selectedMessage.body}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Section 6: Job Application Confirmation & Event Matching */}
      <div className="p-5 rounded-2xl bg-slate-900 border border-slate-800 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div>
            <h3 className="font-bold text-white text-sm">
              Job Application Email Event Matcher
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Identifies 6 notification types (*Application received*, *Application submitted*, *Application confirmation*, *Interview invitation*, *Assessment invitation*, *Rejection / status update*) against your saved applications.
            </p>
          </div>
          <button
            onClick={handleMatchTestEmail}
            className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Test Event Matcher</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div>
            <label className="text-slate-400 block mb-1 font-medium">TEST EMAIL SUBJECT:</label>
            <input
              type="text"
              value={testEmailSubject}
              onChange={(e) => setTestEmailSubject(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-200 focus:outline-none focus:border-purple-500 text-xs"
            />
          </div>

          <div>
            <label className="text-slate-400 block mb-1 font-medium">MATCH AGAINST SAVED JOBS ({applications.length}):</label>
            <div className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-slate-300 font-mono text-[11px] truncate">
              {applications.map(a => `${a.company} (${a.role})`).join(' • ') || 'No saved jobs in tracker'}
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="text-slate-400 block mb-1 font-medium">UNTRUSTED EMAIL BODY SNIPPET:</label>
            <textarea
              value={testEmailBody}
              onChange={(e) => setTestEmailBody(e.target.value)}
              rows={3}
              className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-slate-200 focus:outline-none focus:border-purple-500 text-xs font-mono"
            />
          </div>
        </div>

        {matchedResult && (
          <div className="p-4 rounded-xl bg-slate-950 border border-purple-500/40 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-white">Detected Category:</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  {matchedResult.category}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-400">Match Confidence:</span>
                <span className={`font-bold uppercase text-[10px] px-2 py-0.5 rounded ${
                  matchedResult.confidence === 'high' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'
                }`}>
                  {matchedResult.confidence}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <div>
                <span className="text-slate-500">Matched Company: </span>
                <span className="text-slate-200 font-semibold">{matchedResult.company}</span>
              </div>
              {matchedResult.role && (
                <div>
                  <span className="text-slate-500">Matched Role: </span>
                  <span className="text-slate-200">{matchedResult.role}</span>
                </div>
              )}
              {matchedResult.referenceNumber && (
                <div>
                  <span className="text-slate-500">Extracted Ref #: </span>
                  <span className="text-pink-300 font-mono font-bold">{matchedResult.referenceNumber}</span>
                </div>
              )}
              <div>
                <span className="text-slate-500">Received Date: </span>
                <span className="text-slate-300">{matchedResult.receivedDate}</span>
              </div>
            </div>

            <div className="text-xs space-y-1">
              <span className="text-slate-500">Supporting Evidence: </span>
              <p className="text-[11px] text-slate-300 italic bg-slate-900/80 p-2.5 rounded-lg border border-slate-800">
                {matchedResult.evidenceSnippet}
              </p>
            </div>

            {matchedResult.warning && (
              <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{matchedResult.warning}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Expandable Advanced Diagnostics */}
      <div className="p-4 rounded-2xl bg-slate-900 border border-slate-800">
        <button
          onClick={() => setShowDiagnostics(!showDiagnostics)}
          className="w-full flex items-center justify-between text-xs font-bold uppercase tracking-wider text-slate-400 hover:text-white transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-slate-400" />
            <span>Advanced Diagnostics & OAuth Scopes</span>
          </div>
          <ChevronDown className={`w-4 h-4 transition-transform ${showDiagnostics ? 'rotate-180' : ''}`} />
        </button>

        {showDiagnostics && (
          <div className="mt-4 pt-3 border-t border-slate-800 space-y-2 text-xs font-mono text-slate-400">
            <div><strong>Active Transport:</strong> REST JSON over HTTPS with Bearer OAuth</div>
            <div><strong>Approved Scope:</strong> https://www.googleapis.com/auth/gmail.readonly</div>
            <div><strong>SSRF Protection:</strong> Strict loopback, RFC 1918, and metadata IP filtering active</div>
            <div><strong>Buffer Retention:</strong> In-memory test sandbox with zero external persistence</div>
          </div>
        )}
      </div>
    </div>
  );
};
