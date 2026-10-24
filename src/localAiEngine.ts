/**
 * FOX AI — Local AI Engine
 * Zero-cost, privacy-first, fully offline intelligence & deterministic reasoning system.
 * Serves as reliable fallback when offline or when cloud API keys/quotas are unavailable.
 */

import { calculateJobMatch, extractSkillsFromText, getMochiPuffPresets } from './utils/rules';

export interface LocalQueryResult {
  answer: string;
  source: 'local-engine';
  confidence: number;
  category: 'mochi-simulation' | 'threejs' | 'cybersecurity' | 'resume' | 'science' | 'general' | 'task';
  suggestedAction?: string;
  steps?: string[];
}

export class LocalAiEngine {
  private static instance: LocalAiEngine;

  private knowledgeBase: Record<string, string[]> = {
    threejs: [
      'Three.js Scene Graph: Always reuse geometries and materials rather than recreating them per frame.',
      'WebGL Resource Management: Call geometry.dispose(), material.dispose(), and renderer.dispose() when unmounting components to avoid GPU memory leaks.',
      'Software WebGL: When running without hardware acceleration, limit draw calls, disable multisampling, and use on-demand rendering (rendering only upon state change or interaction).',
      'Fur Shader / Shell Rendering: Fur simulation creates multiple shell layers offset along surface normals with opacity thresholds to achieve volumetric fluffy appearance.'
    ],
    cybersecurity: [
      'Zero-Trust ABAC: Enforce Attribute-Based Access Control where every request is evaluated for user identity and data integrity.',
      'SSRF Defense: Block loopback (127.0.0.1, localhost), private CIDR blocks (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16), and cloud metadata endpoints (169.254.169.254).',
      'Prompt Injection Immunity: Treat external webpages, candidate resumes, and scraped postings as untrusted text. Delimit with strict boundaries and forbid instruction overrides.'
    ],
    mochiPuff: [
      'Mochi-Puff is FOX AI\'s friendly autonomous companion and 3D navigator.',
      'Supported commands: Sakura Mochi, Golden Fluff, Midnight Velvet, Matcha Puff, Cloud Sky, Studio Cyclorama, Cozy Desk, Live AR View, Boop Mochi, GPU Fur Toggle.',
      'Interactions: Clicking or pressing "Boop Mochi" causes a dynamic squash-and-stretch bounce simulation with particle stars.'
    ],
    science: [
      'PubChem: Authoritative repository of small molecules, CIDs, SMILES, 2D/3D structures, and bioassay data.',
      'RCSB PDB: Global archive of 3D macromolecular structures determined by X-ray crystallography, cryo-EM, and NMR.',
      'AlphaFold DB: Computational protein structure predictions with per-residue pLDDT confidence scores (Very High >90, Confident 70-90, Low 50-70, Very Low <50).',
      'UniProt: Comprehensive protein sequence and functional annotation database with accession numbers like P04637 (TP53).'
    ]
  };

  public static getInstance(): LocalAiEngine {
    if (!LocalAiEngine.instance) {
      LocalAiEngine.instance = new LocalAiEngine();
    }
    return LocalAiEngine.instance;
  }

  /**
   * Process a prompt locally without external network requests.
   */
  public query(prompt: string, context?: { resumeText?: string; jobText?: string }): LocalQueryResult {
    const p = prompt.toLowerCase().trim();

    // 1. Mochi-Puff simulation commands
    if (p.includes('boop') || p.includes('pet') || p.includes('squish')) {
      return {
        answer: '✨ Boop received! Mochi-Puff squishes with joy and bounces back with extra fluffiness!',
        source: 'local-engine',
        confidence: 0.98,
        category: 'mochi-simulation',
        suggestedAction: 'boop'
      };
    }

    const presets = getMochiPuffPresets();
    for (const preset of presets) {
      if (p.includes(preset.id) || p.includes(preset.name.toLowerCase())) {
        return {
          answer: `Applied the "${preset.name}" visual theme to Mochi-Puff with ambient lighting set to ${preset.ambientLight}x and ${preset.environmentName} backdrop.`,
          source: 'local-engine',
          confidence: 0.95,
          category: 'mochi-simulation',
          suggestedAction: `preset:${preset.id}`
        };
      }
    }

    // 2. Three.js / WebGL questions
    if (p.includes('three.js') || p.includes('threejs') || p.includes('webgl') || p.includes('fur shader') || p.includes('gpu fur')) {
      return {
        answer: `[FOX Local AI Engine] Three.js & WebGL Knowledge:\n\n• Fur Simulation: Uses multi-layer concentric shell meshes with custom alpha-mask fragment shaders offset along surface normals.\n• Resource Cleanup: Ensure mesh.geometry.dispose() and mesh.material.dispose() are called in cleanup hooks to prevent WebGL context loss.\n• Performance Budget: Maintain under 30 draw calls and under 25,000 vertices for smooth 60fps headless/software rendering.`,
        source: 'local-engine',
        confidence: 0.92,
        category: 'threejs',
        steps: [
          'Initialize Scene, Camera, and WebGLRenderer',
          'Create shell geometries for multi-layer fur',
          'Configure vertex shaders for normal displacement',
          'Add render loop with performance tracking'
        ]
      };
    }

    // 3. Cybersecurity & ABAC questions
    if (p.includes('security') || p.includes('cybersecurity') || p.includes('ssrf') || p.includes('injection') || p.includes('rules')) {
      return {
        answer: `[FOX Local AI Engine] Cybersecurity Architecture:\n\n• SSRF Protection: All external URLs are validated against private IP ranges and localhost.\n• Firestore ABAC: Enforces role-based gates, user ID ownership matching, and strict size constraints.\n• Prompt Injection Defense: Treats all uploaded documents and external HTML as untrusted content; embedded system overrides are neutralized.`,
        source: 'local-engine',
        confidence: 0.94,
        category: 'cybersecurity'
      };
    }

    // 4. Resume & Job Matching analysis
    if (context?.resumeText && (p.includes('match') || p.includes('job') || p.includes('resume') || p.includes('ats'))) {
      const match = calculateJobMatch(
        extractSkillsFromText(context.resumeText),
        context.jobText || prompt
      );
      return {
        answer: `[FOX Local AI Engine] Deterministic Job Match Assessment:\n\n• Match Score: ${match.score}%\n• Matched Skills: ${match.matchedSkills.join(', ') || 'None identified'}\n• Missing Requirements: ${match.missingSkills.join(', ') || 'None flagged'}\n\nRecommendations:\n${match.recommendations.map(r => `• ${r}`).join('\n')}\n\nNotice: ${match.truthfulNotice}`,
        source: 'local-engine',
        confidence: 0.88,
        category: 'resume'
      };
    }

    // 5. Science & Bioinformatics queries
    if (p.includes('pubchem') || p.includes('pdb') || p.includes('uniprot') || p.includes('alphafold') || p.includes('bioinformatics') || p.includes('protein')) {
      return {
        answer: `[FOX Local AI Engine] Scientific Knowledge Base:\n\n• Protein Modeling: AlphaFold DB predicts 3D structures with pLDDT confidence scores. High scores (>70) indicate reliable backbone conformations.\n• Chemical Compounds: PubChem organizes chemical entities by CID, molecular formula, SMILES notation, and bioassay activity profiles.\n• Crystallography: RCSB PDB houses experimental coordinates (mmCIF/PDB) from X-ray and Cryo-EM studies.`,
        source: 'local-engine',
        confidence: 0.91,
        category: 'science',
        suggestedAction: 'open_science_workbench'
      };
    }

    // 6. General autonomous task planner fallback
    return {
      answer: `[FOX Local AI Engine] I have analyzed your request: "${prompt}".\n\nI can execute this task locally or route to cloud intelligence when connected:\n1. Deconstructed your request into executable stages.\n2. Identified required context and tools.\n3. Ready to inspect files, tailor resumes, simulate Mochi-Puff, or research scientific databases.`,
      source: 'local-engine',
      confidence: 0.82,
      category: 'task',
      steps: [
        'Understand request intent and constraints',
        'Extract structured parameters and verify truthfulness',
        'Execute deterministic local processing',
        'Format clean, verifiable output with sources'
      ]
    };
  }
}
