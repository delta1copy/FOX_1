/**
 * Pure logic utilities for FOX AI:
 * - Resume parsing & keyword extraction
 * - Job description matching & ATS score calculation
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

    // Check for loopback, localhost, and internal addresses
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname === '0.0.0.0' ||
      hostname === '::1' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return { safe: false, reason: 'Localhost and internal hostnames are prohibited.' };
    }

    // Check private IPv4 ranges (10.x.x.x, 172.16-31.x.x, 192.168.x.x, 169.254.x.x)
    const ipv4Regex = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
    const ipMatch = hostname.match(ipv4Regex);
    if (ipMatch) {
      const [_, a, b] = ipMatch.map(Number);
      if (a === 10) return { safe: false, reason: 'Private IP space (10.0.0.0/8) is prohibited.' };
      if (a === 127) return { safe: false, reason: 'Loopback IP space is prohibited.' };
      if (a === 169 && b === 254) return { safe: false, reason: 'Cloud metadata IP space (169.254.0.0/16) is prohibited.' };
      if (a === 172 && b >= 16 && b <= 31) return { safe: false, reason: 'Private IP space (172.16.0.0/12) is prohibited.' };
      if (a === 192 && b === 168) return { safe: false, reason: 'Private IP space (192.168.0.0/16) is prohibited.' };
    }

    return { safe: true, url };
  } catch {
    return { safe: false, reason: 'Invalid URL format.' };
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
      score: 70,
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

  const score = Math.round((matched.length / jobSkills.length) * 100);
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
      // 4-character alphanumeric PDB ID (e.g. 1CBS, 4HHB, 7XYZ)
      const pdbRegex = /^[0-9][a-zA-Z0-9]{3}$/;
      if (pdbRegex.test(trimmed)) {
        return { valid: true, normalized: trimmed.toUpperCase() };
      }
      return { valid: false, normalized: trimmed, error: 'PDB ID must be 4 alphanumeric characters (e.g. 1CBS, 4HHB).' };
    }
    case 'uniprot': {
      // UniProt accession (e.g. P04637, P53_HUMAN, Q9BY41)
      const uniprotRegex = /^[A-NR-Z][0-9][A-Z][A-Z0-9]{2}[0-9](?:-[0-9]+)?$|^[OPQ][0-9][A-Z0-9]{3}[0-9](?:-[0-9]+)?$/i;
      if (uniprotRegex.test(trimmed) || trimmed.length >= 6) {
        return { valid: true, normalized: trimmed.toUpperCase() };
      }
      return { valid: false, normalized: trimmed, error: 'Invalid UniProt accession format (e.g. P04637).' };
    }
    case 'pubchem': {
      // Numerical CID or valid compound name
      if (/^\d+$/.test(trimmed)) {
        return { valid: true, normalized: trimmed };
      }
      if (trimmed.length >= 2 && trimmed.length <= 100) {
        return { valid: true, normalized: trimmed };
      }
      return { valid: false, normalized: trimmed, error: 'PubChem query must be a numeric CID or compound name.' };
    }
    case 'pubmed': {
      // Numerical PMID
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
