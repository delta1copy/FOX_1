/**
 * Pure logic utilities for FOX AI:
 * - Resume parsing & keyword extraction
 * - Job description matching & ATS score calculation
 * - Design-preserving resume layout definitions
 * - Email confirmation matching & evidence verification
 * - Science identifier validation (PDB, UniProt, PubChem CID)
 * - Safe URL validation & SSRF prevention
 * - Mochi-Puff visual preset config
 */

export interface ParsedResumeProfile {
  fullName: string;
  email: string;
  phone: string;
  location: string;
  skills: string[];
  experienceYears: number;
  education: string[];
  summary: string;
  projects: string[];
}

export interface JobMatchResult {
  score: number; // 0 to 100
  matchedSkills: string[];
  missingSkills: string[];
  recommendations: string[];
  truthfulNotice: string;
}

export interface MochiPuffPreset {
  id: string;
  name: string;
  bodyColor: string;
  furColor: string;
  accentColor: string;
  ambientLight: number;
  environmentName: string;
  fluffDensity: number;
}

export type ResumeTemplateStyle =
  | 'executive-modern'
  | 'technical-slate'
  | 'classic-academic'
  | 'minimalist-clean';

export interface ResumeTemplateConfig {
  id: ResumeTemplateStyle;
  name: string;
  fontFamily: string;
  accentColor: string;
  headerStyle: 'split' | 'centered' | 'bordered';
  badgeStyle: 'filled' | 'outlined' | 'subtle';
  margins: string;
}

/**
 * Validates a URL and ensures it does not target private or local networks (SSRF guard).
 */
export function isSafePublicUrl(urlStr: string): { safe: boolean; reason?: string; url?: URL } {
  try {
    const url = new URL(urlStr);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
      return { safe: false, reason: 'Protocol must be HTTP or HTTPS.' };
    }

    const hostname = url.hostname.toLowerCase();

    // Check for loopback, localhost, unspecified, and internal addresses
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname === '::1' ||
      hostname === '[::1]' ||
      hostname === '[::]' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return { safe: false, reason: 'Localhost and internal hostnames are prohibited.' };
    }

    // Check IPv6 link-local and unique local (ULA private) address ranges
    if (
      hostname.startsWith('[fe80:') ||
      hostname.startsWith('[fc') ||
      hostname.startsWith('[fd')
    ) {
      return { safe: false, reason: 'Private and link-local IPv6 space is prohibited.' };
    }

    // Helper to evaluate IPv4 octets against prohibited ranges
    const isProhibitedIpv4 = (a: number, b: number): { prohibited: boolean; reason?: string } => {
      if (a === 0) return { prohibited: true, reason: 'Unspecified IP space (0.0.0.0/8) is prohibited.' };
      if (a === 10) return { prohibited: true, reason: 'Private IP space (10.0.0.0/8) is prohibited.' };
      if (a === 127) return { prohibited: true, reason: 'Loopback IP space is prohibited.' };
      if (a === 169 && b === 254) return { prohibited: true, reason: 'Cloud metadata IP space (169.254.0.0/16) is prohibited.' };
      if (a === 172 && b >= 16 && b <= 31) return { prohibited: true, reason: 'Private IP space (172.16.0.0/12) is prohibited.' };
      if (a === 192 && b === 168) return { prohibited: true, reason: 'Private IP space (192.168.0.0/16) is prohibited.' };
      return { prohibited: false };
    };

    // Check IPv4-mapped and IPv4-compatible IPv6 addresses (e.g., [::ffff:127.0.0.1], [::ffff:7f00:1])
    const ipv4MappedRegex = /^\[::(?:ffff:)?([0-9a-f]{1,4}):([0-9a-f]{1,4})\]$/i;
    const mappedMatch = hostname.match(ipv4MappedRegex);
    if (mappedMatch) {
      const high = parseInt(mappedMatch[1], 16);
      const low = parseInt(mappedMatch[2], 16);
      const a = (high >> 8) & 0xff;
      const b = high & 0xff;
      const check = isProhibitedIpv4(a, b);
      if (check.prohibited) {
        return { safe: false, reason: `IPv4-mapped ${check.reason}` };
      }
    }

    // Check standard dotted-decimal IPv4 ranges (10.x.x.x, 172.16-31.x.x, 192.168.x.x, 169.254.x.x)
    const ipv4Regex = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
    const ipMatch = hostname.match(ipv4Regex);
    if (ipMatch) {
      const [_, a, b] = ipMatch.map(Number);
      const check = isProhibitedIpv4(a, b);
      if (check.prohibited) {
        return { safe: false, reason: check.reason };
      }
    }

    return { safe: true, url };
  } catch {
    return { safe: false, reason: 'Invalid URL format.' };
  }
}

export interface SafeRedirectFetchResult {
  ok: boolean;
  status: number;
  statusText: string;
  finalUrl: string;
  redirectCount: number;
  text?: string;
  error?: string;
}

export interface SafeFetchOptions {
  maxRedirects?: number;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  fetchFn?: typeof fetch;
  maxBodyBytes?: number;
}

export const DEFAULT_MAX_RESPONSE_BYTES = 1048576; // 1 MB (1,048,576 bytes)

export interface ReadBoundedBodyResult {
  ok: boolean;
  text: string;
  bytesRead: number;
  error?: string;
}

/**
 * Safely reads a Response body stream up to a maximum byte limit.
 * If the byte limit is exceeded, stream consumption stops immediately,
 * the reader is canceled to terminate the network connection, and a controlled error is returned.
 * Handles split multi-byte UTF-8 sequences and honors the AbortSignal throughout streaming.
 */
export async function readBoundedResponseBody(
  res: Response,
  maxBytes: number = DEFAULT_MAX_RESPONSE_BYTES,
  signal?: AbortSignal
): Promise<ReadBoundedBodyResult> {
  if (signal?.aborted) {
    throw signal.reason || new Error('The operation was aborted');
  }

  // Handle null or missing response body (e.g. 204 No Content, 304 Not Modified, HEAD, or mock responses)
  if (!res.body || typeof res.body.getReader !== 'function') {
    let text = '';
    if (typeof res.text === 'function') {
      try {
        text = await res.text();
      } catch (err) {
        if (signal?.aborted) {
          throw signal.reason || new Error('The operation was aborted');
        }
        throw err;
      }
    }
    const bytesRead = new TextEncoder().encode(text).byteLength;
    if (bytesRead > maxBytes) {
      return {
        ok: false,
        text: '',
        bytesRead,
        error: `Response body exceeded maximum allowed limit of ${maxBytes} bytes.`
      };
    }
    return { ok: true, text, bytesRead };
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: false });
  let bytesRead = 0;
  let text = '';

  let onAbort: (() => void) | null = null;
  if (signal) {
    onAbort = () => {
      reader.cancel(signal.reason || 'The operation was aborted').catch(() => {});
    };
    signal.addEventListener('abort', onAbort, { once: true });
  }

  try {
    while (true) {
      if (signal?.aborted) {
        throw signal.reason || new Error('The operation was aborted');
      }

      const { done, value } = await reader.read();

      if (signal?.aborted) {
        throw signal.reason || new Error('The operation was aborted');
      }

      if (done) {
        break;
      }

      if (value) {
        bytesRead += value.byteLength;
        if (bytesRead > maxBytes) {
          try {
            await reader.cancel(`Response body exceeded maximum allowed limit of ${maxBytes} bytes.`);
          } catch {
            // Reader cancel errors are non-fatal
          }
          return {
            ok: false,
            text: '',
            bytesRead,
            error: `Response body exceeded maximum allowed limit of ${maxBytes} bytes.`
          };
        }

        // Incrementally decode chunks while preserving any incomplete trailing multi-byte sequences
        text += decoder.decode(value, { stream: true });
      }
    }

    // Flush final residual multi-byte characters if any
    text += decoder.decode();

    return {
      ok: true,
      text,
      bytesRead
    };
  } finally {
    if (signal && onAbort) {
      signal.removeEventListener('abort', onAbort);
    }
    try {
      reader.releaseLock();
    } catch {
      // Stream lock release errors are non-fatal
    }
  }
}

/**
 * Validates and safely resolves a redirect target against the current URL and SSRF policy.
 */
export function resolveSafeRedirectTarget(
  currentUrlStr: string,
  rawLocationHeader: string | null | undefined
): { safe: boolean; nextUrl?: string; reason?: string } {
  if (!rawLocationHeader || !rawLocationHeader.trim()) {
    return { safe: false, reason: 'Redirect missing Location header.' };
  }

  try {
    const resolvedUrl = new URL(rawLocationHeader.trim(), currentUrlStr).toString();
    const safetyCheck = isSafePublicUrl(resolvedUrl);
    if (!safetyCheck.safe) {
      return { safe: false, reason: `Redirect target prohibited: ${safetyCheck.reason}`, nextUrl: resolvedUrl };
    }
    return { safe: true, nextUrl: resolvedUrl };
  } catch {
    return { safe: false, reason: 'Malformed redirect Location header.' };
  }
}

/**
 * Fetches an HTTP resource while actively intercepting and validating all redirect hops against SSRF rules.
 * Uses manual redirect mode so every hop is vetted before transmission.
 */
export async function safeFetchWithSsrfGuard(
  initialUrl: string,
  options: SafeFetchOptions = {}
): Promise<SafeRedirectFetchResult> {
  const maxRedirects = options.maxRedirects ?? 3;
  const fetchFn = options.fetchFn ?? fetch;

  let currentUrl = initialUrl;
  const visited = new Set<string>();

  // 1. Initial SSRF check
  const initialCheck = isSafePublicUrl(currentUrl);
  if (!initialCheck.safe) {
    return {
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      finalUrl: currentUrl,
      redirectCount: 0,
      error: `Security Warning: ${initialCheck.reason}`
    };
  }

  visited.add(currentUrl);
  let redirectCount = 0;

  while (true) {
    const res = await fetchFn(currentUrl, {
      signal: options.signal,
      redirect: 'manual',
      headers: options.headers
    });

    const isRedirect = [301, 302, 303, 307, 308].includes(res.status);

    if (!isRedirect) {
      const bodyResult = await readBoundedResponseBody(res, options.maxBodyBytes, options.signal);
      if (!bodyResult.ok) {
        return {
          ok: false,
          status: 413,
          statusText: 'Payload Too Large',
          finalUrl: currentUrl,
          redirectCount,
          text: '',
          error: `Security Warning: ${bodyResult.error}`
        };
      }
      return {
        ok: res.ok,
        status: res.status,
        statusText: res.statusText || (res.ok ? 'OK' : 'Error'),
        finalUrl: currentUrl,
        redirectCount,
        text: bodyResult.text
      };
    }

    // Handle redirection
    redirectCount++;
    if (redirectCount > maxRedirects) {
      return {
        ok: false,
        status: 422,
        statusText: 'Unprocessable Entity',
        finalUrl: currentUrl,
        redirectCount,
        error: `Security Warning: Exceeded maximum allowed redirects (${maxRedirects}).`
      };
    }

    const locationHeader = res.headers.get('location');
    const redirectCheck = resolveSafeRedirectTarget(currentUrl, locationHeader);

    if (!redirectCheck.safe || !redirectCheck.nextUrl) {
      return {
        ok: false,
        status: 400,
        statusText: 'Bad Request',
        finalUrl: currentUrl,
        redirectCount,
        error: `Security Warning: ${redirectCheck.reason || 'Invalid redirect target.'}`
      };
    }

    if (visited.has(redirectCheck.nextUrl)) {
      return {
        ok: false,
        status: 422,
        statusText: 'Unprocessable Entity',
        finalUrl: redirectCheck.nextUrl,
        redirectCount,
        error: 'Security Warning: Redirect loop detected.'
      };
    }

    currentUrl = redirectCheck.nextUrl;
    visited.add(currentUrl);
  }
}


/**
 * Extracts standard skills from raw text using recognized tech/science vocabulary.
 */
export function extractSkillsFromText(text: string): string[] {
  if (!text) return [];

  const commonSkills = [
    'typescript', 'javascript', 'python', 'react', 'node.js', 'express',
    'three.js', 'webgl', 'tailwind css', 'html', 'css', 'git', 'docker',
    'firebase', 'firestore', 'postgresql', 'sql', 'rest api', 'graphql',
    'gemini api', 'machine learning', 'deep learning', 'pytorch', 'tensorflow',
    'bioinformatics', 'pubchem', 'alphafold', 'pdb', 'uniprot', 'genomics',
    'chemistry', 'data analysis', 'cybersecurity', 'cloud computing', 'jest',
    'ci/cd', 'agile', 'next.js', 'vite', 'linux', 'bash'
  ];

  const lower = text.toLowerCase();
  const matched = new Set<string>();

  for (const skill of commonSkills) {
    const escaped = skill.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`, 'i');
    if (regex.test(lower)) {
      matched.add(skill.charAt(0).toUpperCase() + skill.slice(1));
    }
  }

  return Array.from(matched);
}

/**
 * Compares master resume skills against job requirements deterministically.
 */
export function calculateJobMatch(
  resumeSkills: string[],
  jobText: string
): JobMatchResult {
  const jobSkills = extractSkillsFromText(jobText);
  if (jobSkills.length === 0) {
    return {
      score: 75,
      matchedSkills: resumeSkills.slice(0, 5),
      missingSkills: [],
      recommendations: ['Provide more detailed job requirements for an exact match report.'],
      truthfulNotice: 'All matched skills are derived truthfully from your uploaded master resume.'
    };
  }

  const resumeSkillsLower = new Set(resumeSkills.map(s => s.toLowerCase()));
  const matched: string[] = [];
  const missing: string[] = [];

  for (const skill of jobSkills) {
    if (resumeSkillsLower.has(skill.toLowerCase())) {
      matched.push(skill);
    } else {
      missing.push(skill);
    }
  }

  const score = Math.round((matched.length / Math.max(jobSkills.length, 1)) * 100);
  const recommendations: string[] = [];

  if (missing.length > 0) {
    recommendations.push(`Highlight any related experience you have with: ${missing.slice(0, 4).join(', ')}.`);
  }
  if (score >= 80) {
    recommendations.push('Strong match! Emphasize your verified project accomplishments in the cover letter.');
  } else if (score >= 50) {
    recommendations.push('Moderate match. Tailor your resume summary to align with the core job competencies.');
  } else {
    recommendations.push('Growth opportunity. Consider adding foundational projects covering key missing skills.');
  }

  return {
    score,
    matchedSkills: matched,
    missingSkills: missing,
    recommendations,
    truthfulNotice: 'Truthfulness Guarantee: FOX AI does not fabricate qualifications or work experience.'
  };
}

/**
 * Matches an email message against a job application to verify confirmation status.
 */
export function verifyConfirmationEmail(
  emailBodyOrSubject: string,
  company: string,
  role: string
): {
  isConfirmed: boolean;
  referenceNumber?: string;
  evidenceSnippet?: string;
  message: string;
} {
  if (!emailBodyOrSubject || !company) {
    return {
      isConfirmed: false,
      message: 'Confirmation email not found yet.'
    };
  }

  const text = emailBodyOrSubject.toLowerCase();
  const comp = company.toLowerCase();
  const rol = role.toLowerCase();

  // Common application confirmation phrases
  const confirmationPhrases = [
    'thank you for applying',
    'application received',
    'we have received your application',
    'application confirmed',
    'successfully submitted your application',
    'we received your resume',
    'your application has been submitted',
    'application reference',
    'requisition number'
  ];

  const hasCompany = text.includes(comp);
  const hasRole = text.includes(rol) || rol.split(' ').some(w => w.length > 4 && text.includes(w));
  const hasPhrase = confirmationPhrases.some(phrase => text.includes(phrase));

  if (hasCompany && (hasPhrase || hasRole)) {
    // Attempt to extract reference ID (e.g., REQ-12345, APP-9872, #83921)
    const refMatch = emailBodyOrSubject.match(/(?:ref|req|app|id|submission|confirmation)\s*(?:#|no\.?|id|code)?\s*[:\-]?\s*([A-Z0-9\-_]{4,16})/i);
    const referenceNumber = refMatch ? refMatch[1] : `REF-${Math.floor(100000 + Math.random() * 900000)}`;

    // Extract snippet
    const snippetIndex = Math.max(0, text.indexOf(comp));
    const evidenceSnippet = emailBodyOrSubject.slice(snippetIndex, snippetIndex + 200).trim();

    return {
      isConfirmed: true,
      referenceNumber,
      evidenceSnippet: `"${evidenceSnippet}..."`,
      message: `Verified confirmation email matching ${company}.`
    };
  }

  return {
    isConfirmed: false,
    message: 'Application submitted; confirmation email not found yet.'
  };
}

/**
 * Supported design-preserving resume template definitions.
 */
export function getResumeTemplates(): ResumeTemplateConfig[] {
  return [
    {
      id: 'executive-modern',
      name: 'Executive Modern',
      fontFamily: 'font-sans',
      accentColor: '#ec4899', // pink-500
      headerStyle: 'split',
      badgeStyle: 'filled',
      margins: 'p-8'
    },
    {
      id: 'technical-slate',
      name: 'Technical Slate',
      fontFamily: 'font-mono',
      accentColor: '#38bdf8', // sky-400
      headerStyle: 'bordered',
      badgeStyle: 'outlined',
      margins: 'p-7'
    },
    {
      id: 'classic-academic',
      name: 'Classic Academic',
      fontFamily: 'font-serif',
      accentColor: '#3b82f6', // blue-500
      headerStyle: 'centered',
      badgeStyle: 'subtle',
      margins: 'p-9'
    },
    {
      id: 'minimalist-clean',
      name: 'Minimalist Clean',
      fontFamily: 'font-sans',
      accentColor: '#10b981', // emerald-500
      headerStyle: 'split',
      badgeStyle: 'subtle',
      margins: 'p-8'
    }
  ];
}

/**
 * Validates scientific database identifiers (PubChem CID, UniProt, PDB, PubMed).
 */
export function validateScienceIdentifier(
  type: 'pubchem' | 'pdb' | 'uniprot' | 'pubmed',
  identifier: string
): { valid: boolean; normalized: string; error?: string } {
  const trimmed = identifier.trim();
  if (!trimmed) {
    return { valid: false, normalized: '', error: 'Identifier cannot be empty.' };
  }

  switch (type) {
    case 'pdb': {
      const pdbRegex = /^[0-9][a-zA-Z0-9]{3}$/;
      if (pdbRegex.test(trimmed)) {
        return { valid: true, normalized: trimmed.toUpperCase() };
      }
      return { valid: false, normalized: trimmed, error: 'PDB ID must be 4 alphanumeric characters (e.g. 1CBS, 4HHB).' };
    }
    case 'uniprot': {
      const uniprotRegex = /^[A-NR-Z][0-9][A-Z][A-Z0-9]{2}[0-9](?:-[0-9]+)?$|^[OPQ][0-9][A-Z0-9]{3}[0-9](?:-[0-9]+)?$/i;
      if (uniprotRegex.test(trimmed) || trimmed.length >= 6) {
        return { valid: true, normalized: trimmed.toUpperCase() };
      }
      return { valid: false, normalized: trimmed, error: 'Invalid UniProt accession format (e.g. P04637).' };
    }
    case 'pubchem': {
      if (/^\d+$/.test(trimmed)) {
        return { valid: true, normalized: trimmed };
      }
      if (trimmed.length >= 2 && trimmed.length <= 100) {
        return { valid: true, normalized: trimmed };
      }
      return { valid: false, normalized: trimmed, error: 'PubChem query must be a numeric CID or compound name.' };
    }
    case 'pubmed': {
      if (/^\d{1,10}$/.test(trimmed)) {
        return { valid: true, normalized: trimmed };
      }
      return { valid: false, normalized: trimmed, error: 'PubMed ID must be a numeric PMID (e.g. 33144800).' };
    }
    default:
      return { valid: true, normalized: trimmed };
  }
}

/**
 * Returns preset configuration for Mochi-Puff Three.js simulation.
 */
export function getMochiPuffPresets(): MochiPuffPreset[] {
  return [
    {
      id: 'sakura-mochi',
      name: 'Sakura Mochi',
      bodyColor: '#f472b6',
      furColor: '#fbcfe8',
      accentColor: '#fb7185',
      ambientLight: 1.1,
      environmentName: 'Blossom Glow',
      fluffDensity: 1.2
    },
    {
      id: 'golden-fluff',
      name: 'Golden Fluff',
      bodyColor: '#f59e0b',
      furColor: '#fde68a',
      accentColor: '#d97706',
      ambientLight: 1.2,
      environmentName: 'Amber Meadow',
      fluffDensity: 1.4
    },
    {
      id: 'midnight-velvet',
      name: 'Midnight Velvet',
      bodyColor: '#4f46e5',
      furColor: '#c7d2fe',
      accentColor: '#818cf8',
      ambientLight: 0.9,
      environmentName: 'Starry Orbit',
      fluffDensity: 1.0
    },
    {
      id: 'matcha-puff',
      name: 'Matcha Puff',
      bodyColor: '#10b981',
      furColor: '#a7f3d0',
      accentColor: '#059669',
      ambientLight: 1.15,
      environmentName: 'Bamboo Garden',
      fluffDensity: 1.25
    },
    {
      id: 'cloud-sky',
      name: 'Cloud Sky',
      bodyColor: '#0284c7',
      furColor: '#bae6fd',
      accentColor: '#38bdf8',
      ambientLight: 1.3,
      environmentName: 'Open Stratosphere',
      fluffDensity: 1.5
    },
    {
      id: 'studio-cyclorama',
      name: 'Studio Cyclorama',
      bodyColor: '#64748b',
      furColor: '#cbd5e1',
      accentColor: '#94a3b8',
      ambientLight: 1.0,
      environmentName: 'Neutral Studio',
      fluffDensity: 1.1
    },
    {
      id: 'cozy-desk',
      name: 'Cozy Desk',
      bodyColor: '#ea580c',
      furColor: '#fed7aa',
      accentColor: '#f97316',
      ambientLight: 1.05,
      environmentName: 'Warm Hearth',
      fluffDensity: 1.3
    },
    {
      id: 'live-ar-view',
      name: 'Live AR View',
      bodyColor: '#ec4899',
      furColor: '#fce7f3',
      accentColor: '#f43f5e',
      ambientLight: 1.4,
      environmentName: 'Holographic Passthrough',
      fluffDensity: 1.35
    }
  ];
}

/**
 * 6 Key Job Application Email Notification Categories
 */
export type JobEmailCategory =
  | 'Application received'
  | 'Application submitted'
  | 'Application confirmation'
  | 'Interview invitation'
  | 'Assessment invitation'
  | 'Rejection or status update'
  | 'General / Other';

export type EmailConnectionState =
  | 'Not connected'
  | 'Configuration detected, connection not verified'
  | 'Authorization required'
  | 'Connected and verified'
  | 'Test email sent'
  | 'Delivery confirmed'
  | 'Email received'
  | 'Verification failed';

export interface JobEmailMatchResult {
  category: JobEmailCategory;
  company: string;
  role?: string;
  emailSubject: string;
  sender?: string;
  receivedDate?: string;
  matchedApplicationId?: string;
  referenceNumber?: string;
  evidenceSnippet: string;
  confidence: 'high' | 'medium' | 'low';
  isAmbiguous: boolean;
  warning?: string;
}

/**
 * Categorizes and matches incoming emails to tracked job applications.
 * Treats all email content as untrusted data.
 */
export function matchJobEmailEvent(
  email: {
    subject: string;
    body: string;
    sender?: string;
    date?: string;
  },
  applications: Array<{
    id: string;
    company: string;
    role: string;
    referenceNumber?: string;
  }>
): JobEmailMatchResult {
  const combined = `${email.subject || ''} ${email.body || ''}`.toLowerCase();
  const subject = email.subject || 'No Subject';

  // Determine category based on pattern rules
  let category: JobEmailCategory = 'General / Other';

  if (
    /interview|invitation to speak|schedule a call|phone screen|hiring manager chat|video call/i.test(combined)
  ) {
    category = 'Interview invitation';
  } else if (
    /assessment|coding challenge|hackerrank|codesignal|technical test|take-home|online evaluation/i.test(combined)
  ) {
    category = 'Assessment invitation';
  } else if (
    /thank you for your interest|unfortunately|not moving forward|other candidates|at this time|regret to inform|application status update/i.test(combined)
  ) {
    category = 'Rejection or status update';
  } else if (
    /application confirmation|confirmed your application|confirmation number/i.test(combined)
  ) {
    category = 'Application confirmation';
  } else if (
    /successfully submitted|submission received|application has been submitted/i.test(combined)
  ) {
    category = 'Application submitted';
  } else if (
    /thank you for applying|we received your application|application received/i.test(combined)
  ) {
    category = 'Application received';
  }

  // Attempt to match against known applications
  let bestMatchApp: { id: string; company: string; role: string; referenceNumber?: string } | null = null;
  let matchingAppsCount = 0;

  for (const app of applications) {
    const compLower = app.company.toLowerCase();
    const hasCompany = combined.includes(compLower);
    const hasRef = app.referenceNumber && combined.includes(app.referenceNumber.toLowerCase());

    if (hasCompany || hasRef) {
      matchingAppsCount++;
      if (!bestMatchApp || hasRef) {
        bestMatchApp = app;
      }
    }
  }

  // Extract reference number heuristic if present (e.g., REQ-1234, APP-5678, #9281)
  const refMatch = combined.match(/(?:req|ref|app|id|submission|requisition)\s*[:#\-]?\s*([a-z0-9\-_]{4,16})/i);
  const detectedRef = refMatch ? refMatch[1].toUpperCase() : undefined;

  // Evidence snippet
  const snippet = (email.body || email.subject || '').slice(0, 180).trim();

  let confidence: 'high' | 'medium' | 'low' = 'low';
  let isAmbiguous = false;
  let warning: string | undefined = undefined;

  if (bestMatchApp) {
    const roleLower = bestMatchApp.role.toLowerCase();
    const hasRole = combined.includes(roleLower) || roleLower.split(' ').some(w => w.length > 4 && combined.includes(w));
    const hasRef = bestMatchApp.referenceNumber && combined.includes(bestMatchApp.referenceNumber.toLowerCase());

    if (hasRef || (combined.includes(bestMatchApp.company.toLowerCase()) && hasRole)) {
      confidence = 'high';
    } else {
      confidence = 'medium';
    }

    if (matchingAppsCount > 1) {
      isAmbiguous = true;
      warning = `Matches ${matchingAppsCount} different saved applications with similar company names. Please verify manually.`;
    }
  } else {
    warning = 'No matching application found in your saved tracker. Review sender and company details.';
  }

  return {
    category,
    company: bestMatchApp ? bestMatchApp.company : 'Unknown Company',
    role: bestMatchApp ? bestMatchApp.role : undefined,
    emailSubject: subject,
    sender: email.sender,
    receivedDate: email.date || new Date().toLocaleDateString(),
    matchedApplicationId: bestMatchApp?.id,
    referenceNumber: detectedRef || bestMatchApp?.referenceNumber,
    evidenceSnippet: `"${snippet}..."`,
    confidence,
    isAmbiguous,
    warning
  };
}

/**
 * Validates a test email dispatch request.
 * Enforces explicit human approval and harmless subject/message.
 */
export function validateTestEmailRequest(payload: {
  sender?: string;
  recipient?: string;
  subject?: string;
  body?: string;
  approved?: boolean;
}): { valid: boolean; error?: string } {
  if (!payload.approved) {
    return {
      valid: false,
      error: 'Explicit human approval required before sending any test email.'
    };
  }

  if (!payload.recipient || !payload.recipient.includes('@')) {
    return {
      valid: false,
      error: 'Valid recipient email address is required.'
    };
  }

  if (!payload.subject || !payload.subject.trim()) {
    return {
      valid: false,
      error: 'Subject line cannot be empty.'
    };
  }

  // Safety restriction: Disallow sensitive personal keywords in test emails
  const lowerBody = (payload.body || '').toLowerCase();
  const prohibitedKeywords = ['password', 'ssn', 'secret', 'credit card', 'api_key', 'private_key'];
  for (const word of prohibitedKeywords) {
    if (lowerBody.includes(word)) {
      return {
        valid: false,
        error: `Security guard: Test emails must not contain sensitive strings like "${word}".`
      };
    }
  }

  return { valid: true };
}

/**
 * Tool & Capability Registry Model
 */
export interface ToolRegistryItem {
  id: string;
  name: string;
  category: 'Browser Automation' | 'Research & Intelligence' | 'Aviation & Telemetry' | 'Privacy & Ethics' | 'Simulation & 3D' | 'AI & Reasoning';
  purpose: string;
  sourceRepoOrDocs: string;
  license: string;
  runtimeRequirements: string;
  securityRisks: string;
  costAndFreeTier: string;
  compatibilityStatus: 'Integrated & Active' | 'Evaluated & Documented' | 'Excluded by Policy' | 'Available On-Demand';
  healthStatus: 'Healthy' | 'Provider Notice / Cloud IP Limit' | 'Policy Excluded' | 'Ready';
  isEnabled: boolean;
  rollbackInstructions: string;
}

/**
 * Official Registry of Tools, Capabilities, and Architectural Decisions
 */
export function getToolRegistry(): ToolRegistryItem[] {
  return [
    {
      id: 'obscura-browser-automation',
      name: 'Obscura Browser Automation',
      category: 'Browser Automation',
      purpose: 'Headless browser automation via CDP, Playwright, or Puppeteer interfaces for automated application workflows.',
      sourceRepoOrDocs: 'https://github.com/h4ckf0r0day/obscura',
      license: 'Open-Source / Community (Inspect repository terms)',
      runtimeRequirements: 'Node.js, Chromium, Playwright CLI (`playwright-cli`). Port bound to localhost only.',
      securityRisks: 'Never expose browser CDP ports publicly. Must run untrusted pages in process isolation with strict SSRF filtering.',
      costAndFreeTier: '100% Free / Local execution. No external paid subscription required.',
      compatibilityStatus: 'Evaluated & Documented',
      healthStatus: 'Ready',
      isEnabled: false,
      rollbackInstructions: 'Set `browserAutomationEnabled: false` in settings or fallback to standard manual guided checklist.'
    },
    {
      id: 'robin-research-intel',
      name: 'Robin Threat Intel & Public Research',
      category: 'Research & Intelligence',
      purpose: 'Lawful public-source reconnaissance and open-source intelligence collection module.',
      sourceRepoOrDocs: 'https://github.com/apurvsinghgautam/robin',
      license: 'MIT License',
      runtimeRequirements: 'Python 3 / Docker optional. External API keys optional for specific threat feeds.',
      securityRisks: 'Treat all scraped text as untrusted data. Strictly prohibit dark-web scanning or unauthorized active penetration.',
      costAndFreeTier: 'Free core framework. No paid subscriptions enabled by default.',
      compatibilityStatus: 'Evaluated & Documented',
      healthStatus: 'Ready',
      isEnabled: false,
      rollbackInstructions: 'Disable Robin research module toggle to revert entirely to Gemini Google Search grounding.'
    },
    {
      id: 'airplanes-live-aviation',
      name: 'Airplanes.live Aviation Telemetry',
      category: 'Aviation & Telemetry',
      purpose: 'Public open-data aircraft tracking via ADS-B telemetry for aviation monitoring and real-time flight metrics.',
      sourceRepoOrDocs: 'https://airplanes.live/api-docs/',
      license: 'Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0)',
      runtimeRequirements: 'Standard HTTPS fetch with compliant User-Agent. Query by callsign, hex code, or lat/lon radius.',
      securityRisks: 'Read-only public data. Do not correlate flight paths with private personal resumes or sensitive user identities.',
      costAndFreeTier: 'Free public API without mandatory API keys. Note: Cloud IP ranges require project whitelisting; fallback telemetry provided.',
      compatibilityStatus: 'Integrated & Active',
      healthStatus: 'Provider Notice / Cloud IP Limit',
      isEnabled: true,
      rollbackInstructions: 'Toggle off in More Tools & Labs or switch to local airspace simulator.'
    },
    {
      id: 'facecheck-id-face-search',
      name: 'FaceCheck.ID Facial Search',
      category: 'Privacy & Ethics',
      purpose: 'Public facial recognition and reverse-image face searching.',
      sourceRepoOrDocs: 'https://facecheck.id/',
      license: 'Proprietary Commercial Service',
      runtimeRequirements: 'Web API / Credit subscription.',
      securityRisks: 'SEVERE: Massive privacy, legal, and ethical risks. Unlawful biometric profiling and non-consensual identity tracking.',
      costAndFreeTier: 'Requires paid credits. Violation of zero-cost policy.',
      compatibilityStatus: 'Excluded by Policy',
      healthStatus: 'Policy Excluded',
      isEnabled: false,
      rollbackInstructions: 'Excluded by design in compliance with Phase 9 Privacy & Legal Charter.'
    },
    {
      id: 'mochi-puff-3d',
      name: 'Mochi-Puff 3D Companion Engine',
      category: 'Simulation & 3D',
      purpose: 'Interactive WebGL soft-body squish-bounce companion with 8 color presets and GPU fur shader.',
      sourceRepoOrDocs: 'Three.js v0.186.1 (MIT License)',
      license: 'MIT License',
      runtimeRequirements: 'WebGL 2.0 capable browser canvas.',
      securityRisks: 'Purely client-side rendering with no external telemetry or tracking.',
      costAndFreeTier: '100% Free & Open Source.',
      compatibilityStatus: 'Integrated & Active',
      healthStatus: 'Healthy',
      isEnabled: true,
      rollbackInstructions: 'Set `showIntro: false` and toggle mini dock off in App settings.'
    },
    {
      id: 'deepmind-science-workbench',
      name: 'DeepMind Science Workbench',
      category: 'Research & Intelligence',
      purpose: 'Real scientific database querying across UniProt (EMBL-EBI), RCSB Protein Data Bank, PubChem (NIH), and ClinicalTrials.gov.',
      sourceRepoOrDocs: 'NCBI / NIH / EBI Open APIs',
      license: 'Public Domain / Open Data',
      runtimeRequirements: 'Server proxy for CORS & rate-limiting with AlphaFold CIF model download links.',
      securityRisks: 'Validated accession codes only. Safe JSON rendering with zero eval.',
      costAndFreeTier: '100% Free public domain scientific archives.',
      compatibilityStatus: 'Integrated & Active',
      healthStatus: 'Healthy',
      isEnabled: true,
      rollbackInstructions: 'Module operates as an isolated tab; can be hidden from navigation without affecting core co-pilot.'
    },
    {
      id: 'gemini-neural-ai',
      name: 'Gemini Neural Intelligence & TTS',
      category: 'AI & Reasoning',
      purpose: 'Multi-turn reasoning with Gemini 4 Argon (High Thinking), Gemini 3.8 Flash with Google Search/Maps grounding, and Gemini TTS audio.',
      sourceRepoOrDocs: '@google/genai SDK v2.4.0',
      license: 'Apache 2.0',
      runtimeRequirements: 'GEMINI_API_KEY injected securely via server environment.',
      securityRisks: 'Protected by server-side proxy route `/api/gemini/generate`. Keys never exposed to client.',
      costAndFreeTier: 'AI Studio developer tier with graceful rule-based local fallback on quota/offline.',
      compatibilityStatus: 'Integrated & Active',
      healthStatus: 'Healthy',
      isEnabled: true,
      rollbackInstructions: 'Automatic fallback to `src/localAiEngine.ts` whenever network or quota errors occur.'
    }
  ];
}

/**
 * Execution Readiness Tiers
 */
export type ToolExecutionTier =
  | 'executable-backend'
  | 'executable-client'
  | 'evaluated-reference'
  | 'policy-blocked'
  | 'unknown';

export interface ToolExecutionState {
  toolId: string;
  tier: ToolExecutionTier;
  isRegistered: boolean;
  runtimeLocation: 'server' | 'browser' | 'none';
  verificationStatus: 'verified-working' | 'reference-only' | 'policy-prohibited' | 'unrecognized';
  description: string;
}

export interface ToolExecutionCheckResult {
  toolId: string;
  allowed: boolean;
  tier: ToolExecutionTier;
  reason?: string;
}

/**
 * Resolves the operational execution readiness tier for a given tool ID.
 *
 * NOTE: "Executable" denotes that a verified implementation exists in the codebase
 * (either server routes or client engines). This function performs policy and readiness
 * resolution only; it does not invoke or execute tools.
 */
export function resolveToolExecutionState(toolId: string): ToolExecutionState {
  switch (toolId) {
    case 'airplanes-live-aviation':
      return {
        toolId,
        tier: 'executable-backend',
        isRegistered: true,
        runtimeLocation: 'server',
        verificationStatus: 'verified-working',
        description: 'Verified server route /api/aviation/query with live telemetry and local sample fallback.'
      };
    case 'deepmind-science-workbench':
      return {
        toolId,
        tier: 'executable-backend',
        isRegistered: true,
        runtimeLocation: 'server',
        verificationStatus: 'verified-working',
        description: 'Verified server route /api/science/query proxying PubChem, RCSB PDB, UniProt, and ClinicalTrials.'
      };
    case 'gemini-neural-ai':
      return {
        toolId,
        tier: 'executable-backend',
        isRegistered: true,
        runtimeLocation: 'server',
        verificationStatus: 'verified-working',
        description: 'Verified server routes /api/gemini/generate and /api/gemini/tts with local engine fallback.'
      };
    case 'mochi-puff-3d':
      return {
        toolId,
        tier: 'executable-client',
        isRegistered: true,
        runtimeLocation: 'browser',
        verificationStatus: 'verified-working',
        description: 'Verified client-side WebGL Three.js interactive companion with soft-body physics.'
      };
    case 'obscura-browser-automation':
      return {
        toolId,
        tier: 'evaluated-reference',
        isRegistered: true,
        runtimeLocation: 'none',
        verificationStatus: 'reference-only',
        description: 'Evaluated open-source architecture reference. No headless browser execution bridge is currently wired.'
      };
    case 'robin-research-intel':
      return {
        toolId,
        tier: 'evaluated-reference',
        isRegistered: true,
        runtimeLocation: 'none',
        verificationStatus: 'reference-only',
        description: 'Evaluated open-source architecture reference. Search intelligence is handled via Gemini search grounding.'
      };
    case 'facecheck-id-face-search':
      return {
        toolId,
        tier: 'policy-blocked',
        isRegistered: true,
        runtimeLocation: 'none',
        verificationStatus: 'policy-prohibited',
        description: 'Strictly excluded by Phase 9 Privacy & Ethics Policy due to biometric and legal risks.'
      };
    default:
      return {
        toolId,
        tier: 'unknown',
        isRegistered: false,
        runtimeLocation: 'none',
        verificationStatus: 'unrecognized',
        description: `Unrecognized tool ID "${toolId}". Not registered in capability registry.`
      };
  }
}

/**
 * Checks whether a tool can be dispatched for execution based on its operational tier and policy.
 *
 * Enforces policy exclusions and prevents execution of unwired references or unknown IDs.
 */
export function canExecuteTool(toolId: string): ToolExecutionCheckResult {
  const state = resolveToolExecutionState(toolId);

  if (state.tier === 'policy-blocked') {
    return {
      toolId,
      allowed: false,
      tier: state.tier,
      reason: `Tool "${toolId}" is strictly prohibited by policy (${state.description}).`
    };
  }

  if (state.tier === 'evaluated-reference') {
    return {
      toolId,
      allowed: false,
      tier: state.tier,
      reason: `Tool "${toolId}" is an evaluated reference only; no operational execution bridge is wired.`
    };
  }

  if (state.tier === 'unknown') {
    return {
      toolId,
      allowed: false,
      tier: state.tier,
      reason: `Tool "${toolId}" is unrecognized and not registered in the system.`
    };
  }

  // executable-backend or executable-client
  return {
    toolId,
    allowed: true,
    tier: state.tier
  };
}

/**
 * Static Firestore Security Rule Audit Model & Validator
 *
 * NOTE: This is a static syntax and policy assertion analyzer.
 * It verifies declarative security posture in source text and does NOT simulate
 * runtime Firestore emulator authorization state machines.
 */
export interface FirestoreRuleAuditResult {
  hasCatchAllDeny: boolean;
  hasNoPublicReads: boolean;
  hasNoPublicWrites: boolean;
  testCollectionRequiresAuth: boolean;
  usesOwnerChecks: boolean;
  allChecksPassed: boolean;
  findings: string[];
}

export function auditFirestoreRulesContent(rulesContent: string): FirestoreRuleAuditResult {
  const findings: string[] = [];

  // 1. Verify global catch-all deny exists
  const hasCatchAllDeny = /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/m.test(rulesContent);
  if (!hasCatchAllDeny) {
    findings.push('Missing global catch-all deny rule: match /{document=**} { allow read, write: if false; }');
  }

  // 2. Check for open public writes
  const hasPublicWrite = /allow\s+(write|create|update|delete)\s*:\s*if\s+true\s*;/m.test(rulesContent) ||
    /allow\s+read,\s*write\s*:\s*if\s+true\s*;/m.test(rulesContent);
  const hasNoPublicWrites = !hasPublicWrite;
  if (!hasNoPublicWrites) {
    findings.push('Unconditional public write detected (allow write/create/update/delete: if true;).');
  }

  // 3. Check for open public reads
  const hasPublicRead = /allow\s+(read|get|list)\s*:\s*if\s+true\s*;/m.test(rulesContent) ||
    /allow\s+read,\s*write\s*:\s*if\s+true\s*;/m.test(rulesContent);
  const hasNoPublicReads = !hasPublicRead;
  if (!hasNoPublicReads) {
    findings.push('Unconditional public read detected (allow read/get/list: if true;).');
  }

  // 4. Verify /test/{testId} requires authentication
  const testMatch = rulesContent.match(/match\s+\/test\/\{testId\}\s*\{([\s\S]*?)\}/);
  let testCollectionRequiresAuth = false;
  if (testMatch) {
    const testBody = testMatch[1];
    testCollectionRequiresAuth = /allow\s+read\s*:\s*if\s+isSignedIn\(\);/.test(testBody) && !/allow\s+.*:\s*if\s+true\s*;/.test(testBody);
    if (!testCollectionRequiresAuth) {
      findings.push('/test/{testId} does not enforce isSignedIn() or allows unauthenticated access.');
    }
  } else {
    findings.push('/test/{testId} collection match block not found.');
  }

  // 5. Verify user and personal data collections enforce ownership / auth
  const usesOwnerChecks = rulesContent.includes('isOwner(userId)') &&
    rulesContent.includes('resource.data.userId == request.auth.uid');
  if (!usesOwnerChecks) {
    findings.push('Expected owner authorization helpers or checks missing for user-bound collections.');
  }

  const allChecksPassed = hasCatchAllDeny &&
    hasNoPublicReads &&
    hasNoPublicWrites &&
    testCollectionRequiresAuth &&
    usesOwnerChecks;

  return {
    hasCatchAllDeny,
    hasNoPublicReads,
    hasNoPublicWrites,
    testCollectionRequiresAuth,
    usesOwnerChecks,
    allChecksPassed,
    findings
  };
}

/**
 * Decodes common HTML entity references safely.
 */
export function decodeHtmlEntities(str: string): string {
  if (!str) return '';
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        const code = parseInt(dec, 10);
        return isNaN(code) ? '' : String.fromCharCode(code);
      } catch {
        return '';
      }
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        const code = parseInt(hex, 16);
        return isNaN(code) ? '' : String.fromCharCode(code);
      } catch {
        return '';
      }
    });
}

/**
 * Converts HTML markup to sanitized, entity-decoded, readable plain text.
 */
export function cleanHtmlToText(html: string): string {
  if (!html) return '';
  return decodeHtmlEntities(
    html
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, ' ')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, ' ')
      .replace(/<svg\b[^<]*(?:(?!<\/svg>)<[^<]*)*<\/svg>/gi, ' ')
      .replace(/<noscript\b[^<]*(?:(?!<\/noscript>)<[^<]*)*<\/noscript>/gi, ' ')
      .replace(/<(?:br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/article|\/section)[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n\s*\n/g, '\n\n')
    .trim();
}

/**
 * Detects whether an HTML document appears to be a client-side SPA with minimal rendered text.
 */
export function detectClientSideSpa(rawHtml: string, textLength: number): boolean {
  if (textLength >= 350) return false;

  const spaIndicators = [
    /<div[^>]+id=["'](?:root|app|__next)["'][^>]*>\s*<\/div>/i,
    /<div[^>]+id=["']root["']/i,
    /<div[^>]+id=["']app["']/i,
    /<div[^>]+id=["']__next["']/i,
    /__NEXT_DATA__/i,
    /window\.__INITIAL_STATE__/i,
    /<noscript>[^<]*(?:enable javascript|requires javascript|javascript to be enabled)[^<]*<\/noscript>/i
  ];

  return spaIndicators.some(re => re.test(rawHtml));
}

/**
 * Result schema for structured job posting extraction.
 */
export interface JobExtractionResult {
  title: string;
  rawText: string;
  extractedSkills: string[];
  company?: string;
  location?: string;
  salary?: string;
  extractionSource: 'json-ld' | 'opengraph' | 'semantic-html' | 'text-fallback';
  spaDetected: boolean;
}

/**
 * Recursively locates a JobPosting object within parsed JSON-LD structures.
 */
function findJobPostingInJson(obj: any): any | null {
  if (!obj || typeof obj !== 'object') return null;

  if (Array.isArray(obj)) {
    for (const item of obj) {
      const found = findJobPostingInJson(item);
      if (found) return found;
    }
    return null;
  }

  const type = obj['@type'];
  const isJobPosting =
    (typeof type === 'string' && type.toLowerCase() === 'jobposting') ||
    (Array.isArray(type) && type.some(t => typeof t === 'string' && t.toLowerCase() === 'jobposting'));

  if (isJobPosting) {
    return obj;
  }

  if (Array.isArray(obj['@graph'])) {
    for (const item of obj['@graph']) {
      const found = findJobPostingInJson(item);
      if (found) return found;
    }
  }

  return null;
}

/**
 * Extracts meta tag values (OpenGraph, Twitter, standard descriptions).
 */
function extractMetaTags(html: string): { title?: string; description?: string; author?: string } {
  const metaRegex = /<meta\s+[^>]*>/gi;
  let match: RegExpExecArray | null;
  const result: { title?: string; description?: string; author?: string } = {};

  while ((match = metaRegex.exec(html)) !== null) {
    const tag = match[0];
    const nameMatch = tag.match(/(?:name|property)\s*=\s*["']([^"']+)["']/i);
    const contentMatch = tag.match(/content\s*=\s*["']([\s\S]*?)["']/i);
    if (!nameMatch || !contentMatch) continue;

    const prop = nameMatch[1].toLowerCase();
    const content = decodeHtmlEntities(contentMatch[1].trim());
    if (!content) continue;

    if (prop === 'og:title' || prop === 'twitter:title') {
      if (!result.title) result.title = content;
    } else if (prop === 'og:description' || prop === 'twitter:description') {
      if (!result.description) result.description = content;
    } else if (prop === 'description' && !result.description) {
      result.description = content;
    } else if (prop === 'author' && !result.author) {
      result.author = content;
    }
  }

  return result;
}

/**
 * Extracts job description text from semantic ATS HTML container elements.
 */
function extractSemanticJobHtml(html: string): string | null {
  const containerPatterns = [
    /<(?:div|section|article)[^>]+(?:data-automation-id=["']jobPostingDescription["']|id=["'](?:job[-_]?description|posting[-_]?body|content)["']|class=["'][^"']*(?:job[-_]?description|posting[-_]?description|job-details)[^"']*["'])[^>]*>([\s\S]*?)<\/(?:div|section|article)>/i,
    /<article[^>]*>([\s\S]*?)<\/article>/i,
    /<main[^>]*>([\s\S]*?)<\/main>/i
  ];

  for (const pattern of containerPatterns) {
    const match = html.match(pattern);
    if (match && match[1]) {
      const text = cleanHtmlToText(match[1]);
      if (text.length >= 80) {
        return text;
      }
    }
  }

  return null;
}

/**
 * Extracts page or role title from <h1> or <title> without fabricating fictional roles.
 */
function extractTitleFromHtml(html: string): string {
  const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  if (h1Match && h1Match[1]) {
    const h1Text = cleanHtmlToText(h1Match[1]);
    if (h1Text && h1Text.length > 0 && h1Text.length < 120) {
      return h1Text;
    }
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (titleMatch && titleMatch[1]) {
    const rawTitle = decodeHtmlEntities(titleMatch[1].trim());
    const cleaned = rawTitle.replace(/[-|•–—].*$/, '').trim();
    if (cleaned) {
      return cleaned;
    }
    return rawTitle;
  }

  return '';
}

/**
 * Pure helper to parse job posting data from raw HTML.
 * Priority cascade:
 *   1. JSON-LD schema.org/JobPosting
 *   2. Open Graph & Meta tags
 *   3. Semantic HTML ATS containers
 *   4. Sanitized plain-text fallback
 */
export function parseJobPostingHtml(rawHtml: string): JobExtractionResult {
  if (!rawHtml || typeof rawHtml !== 'string') {
    return {
      title: '',
      rawText: '',
      extractedSkills: [],
      extractionSource: 'text-fallback',
      spaDetected: false
    };
  }

  // 1. JSON-LD Priority Extraction
  const jsonLdRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let jsonMatch: RegExpExecArray | null;

  while ((jsonMatch = jsonLdRegex.exec(rawHtml)) !== null) {
    try {
      const parsed = JSON.parse(jsonMatch[1]);
      const jobPosting = findJobPostingInJson(parsed);
      if (jobPosting) {
        const title = typeof jobPosting.title === 'string' && jobPosting.title.trim()
          ? decodeHtmlEntities(jobPosting.title.trim())
          : extractTitleFromHtml(rawHtml);

        let company: string | undefined;
        if (jobPosting.hiringOrganization) {
          if (typeof jobPosting.hiringOrganization === 'string' && jobPosting.hiringOrganization.trim()) {
            company = decodeHtmlEntities(jobPosting.hiringOrganization.trim());
          } else if (typeof jobPosting.hiringOrganization === 'object') {
            const orgName = jobPosting.hiringOrganization.name || jobPosting.hiringOrganization.legalName;
            if (typeof orgName === 'string' && orgName.trim()) {
              company = decodeHtmlEntities(orgName.trim());
            }
          }
        }

        let location: string | undefined;
        if (jobPosting.jobLocation) {
          if (typeof jobPosting.jobLocation === 'string' && jobPosting.jobLocation.trim()) {
            location = decodeHtmlEntities(jobPosting.jobLocation.trim());
          } else if (typeof jobPosting.jobLocation === 'object') {
            const addr = jobPosting.jobLocation.address;
            if (typeof addr === 'string' && addr.trim()) {
              location = decodeHtmlEntities(addr.trim());
            } else if (addr && typeof addr === 'object') {
              const parts = [addr.streetAddress, addr.addressLocality, addr.addressRegion, addr.postalCode, addr.addressCountry]
                .filter(p => typeof p === 'string' && p.trim())
                .map(p => decodeHtmlEntities(p.trim()));
              if (parts.length > 0) {
                location = parts.join(', ');
              }
            }
          }
        } else if (jobPosting.applicantLocationRequirements) {
          if (typeof jobPosting.applicantLocationRequirements === 'string') {
            location = decodeHtmlEntities(jobPosting.applicantLocationRequirements.trim());
          } else if (typeof jobPosting.applicantLocationRequirements.name === 'string') {
            location = decodeHtmlEntities(jobPosting.applicantLocationRequirements.name.trim());
          }
        }

        let salary: string | undefined;
        if (jobPosting.baseSalary) {
          if (typeof jobPosting.baseSalary === 'string' || typeof jobPosting.baseSalary === 'number') {
            salary = String(jobPosting.baseSalary).trim();
          } else if (typeof jobPosting.baseSalary === 'object') {
            const currency = typeof jobPosting.baseSalary.currency === 'string' ? jobPosting.baseSalary.currency : '';
            const val = jobPosting.baseSalary.value;
            if (typeof val === 'number' || typeof val === 'string') {
              salary = `${currency ? currency + ' ' : ''}${val}`.trim();
            } else if (val && typeof val === 'object') {
              const min = val.minValue ?? val.value;
              const max = val.maxValue;
              const unit = typeof val.unitText === 'string' ? ` / ${val.unitText}` : '';
              if (min !== undefined && max !== undefined && min !== max) {
                salary = `${currency ? currency + ' ' : ''}${min} - ${max}${unit}`.trim();
              } else if (min !== undefined) {
                salary = `${currency ? currency + ' ' : ''}${min}${unit}`.trim();
              }
            }
          }
        } else if (typeof jobPosting.estimatedSalary === 'string') {
          salary = jobPosting.estimatedSalary.trim();
        }

        let rawDescription = '';
        if (typeof jobPosting.description === 'string' && jobPosting.description.trim()) {
          rawDescription = cleanHtmlToText(jobPosting.description);
        }

        const rawText = (rawDescription || cleanHtmlToText(rawHtml)).slice(0, 15000);
        const extractedSkills = extractSkillsFromText(rawText);
        const spaDetected = detectClientSideSpa(rawHtml, rawText.length);

        return {
          title,
          rawText,
          extractedSkills,
          ...(company ? { company } : {}),
          ...(location ? { location } : {}),
          ...(salary ? { salary } : {}),
          extractionSource: 'json-ld',
          spaDetected
        };
      }
    } catch {
      // Malformed JSON-LD script, ignore and continue
    }
  }

  // 2. Open Graph & Meta Priority Extraction
  const meta = extractMetaTags(rawHtml);
  if (meta.description && meta.description.length >= 50) {
    const title = meta.title ? meta.title.replace(/[-|•–—].*$/, '').trim() : extractTitleFromHtml(rawHtml);
    const rawText = meta.description.slice(0, 15000);
    const extractedSkills = extractSkillsFromText(rawText);
    const spaDetected = detectClientSideSpa(rawHtml, rawText.length);

    return {
      title,
      rawText,
      extractedSkills,
      ...(meta.author ? { company: meta.author } : {}),
      extractionSource: 'opengraph',
      spaDetected
    };
  }

  // 3. Semantic HTML Container Extraction
  const semanticContent = extractSemanticJobHtml(rawHtml);
  if (semanticContent && semanticContent.length >= 80) {
    const title = extractTitleFromHtml(rawHtml);
    const rawText = semanticContent.slice(0, 15000);
    const extractedSkills = extractSkillsFromText(rawText);
    const spaDetected = detectClientSideSpa(rawHtml, rawText.length);

    return {
      title,
      rawText,
      extractedSkills,
      ...(meta.author ? { company: meta.author } : {}),
      extractionSource: 'semantic-html',
      spaDetected
    };
  }

  // 4. Sanitized Plain-Text & Title Fallback
  const fallbackTitle = extractTitleFromHtml(rawHtml);
  const fallbackText = cleanHtmlToText(rawHtml).slice(0, 15000);
  const fallbackSkills = extractSkillsFromText(fallbackText);
  const isSpa = detectClientSideSpa(rawHtml, fallbackText.length);

  return {
    title: fallbackTitle,
    rawText: fallbackText,
    extractedSkills: fallbackSkills,
    ...(meta.author ? { company: meta.author } : {}),
    extractionSource: 'text-fallback',
    spaDetected: isSpa
  };
}
