import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSafePublicUrl,
  extractSkillsFromText,
  calculateJobMatch,
  validateScienceIdentifier,
  getMochiPuffPresets
} from './rules';

test('SSRF Guard: blocks localhost and loopback addresses', () => {
  assert.equal(isSafePublicUrl('http://localhost:3000').safe, false);
  assert.equal(isSafePublicUrl('http://127.0.0.1:8080').safe, false);
  assert.equal(isSafePublicUrl('http://169.254.169.254/latest/meta-data').safe, false);
  assert.equal(isSafePublicUrl('http://192.168.1.1').safe, false);
  assert.equal(isSafePublicUrl('http://10.0.0.1').safe, false);
});

test('SSRF Guard: permits valid public HTTPS URLs', () => {
  assert.equal(isSafePublicUrl('https://careers.google.com/jobs/results/123').safe, true);
  assert.equal(isSafePublicUrl('https://pubchem.ncbi.nlm.nih.gov').safe, true);
});

test('Skill Extraction: identifies known keywords accurately', () => {
  const sample = 'We are looking for a senior React engineer with strong TypeScript, Node.js, and Three.js experience.';
  const skills = extractSkillsFromText(sample);
  assert.ok(skills.includes('React'));
  assert.ok(skills.includes('Typescript'));
  assert.ok(skills.includes('Node.js'));
  assert.ok(skills.includes('Three.js'));
  assert.equal(skills.includes('Genomics'), false);
});

test('Job Matching: scores match percentage and flags missing requirements', () => {
  const resumeSkills = ['React', 'Typescript', 'Node.js', 'Git'];
  const jobText = 'Requires React, TypeScript, Python, and Docker.';
  const result = calculateJobMatch(resumeSkills, jobText);

  assert.ok(result.score > 0 && result.score <= 100);
  assert.ok(result.matchedSkills.some(s => s.toLowerCase() === 'react'));
  assert.ok(result.missingSkills.some(s => s.toLowerCase() === 'python' || s.toLowerCase() === 'docker'));
  assert.ok(result.truthfulNotice.includes('Truthfulness'));
});

test('Science Identifier: validates PDB, UniProt, and PubChem codes', () => {
  assert.equal(validateScienceIdentifier('pdb', '1cbs').valid, true);
  assert.equal(validateScienceIdentifier('pdb', '1CBS').normalized, '1CBS');
  assert.equal(validateScienceIdentifier('pdb', 'invalid_pdb_code').valid, false);

  assert.equal(validateScienceIdentifier('uniprot', 'P04637').valid, true);
  assert.equal(validateScienceIdentifier('pubchem', '2244').valid, true);
  assert.equal(validateScienceIdentifier('pubchem', 'aspirin').valid, true);
});

test('Mochi-Puff Presets: returns all 8 required themes', () => {
  const presets = getMochiPuffPresets();
  assert.equal(presets.length, 8);
  const ids = presets.map(p => p.id);
  assert.ok(ids.includes('golden-fluff'));
  assert.ok(ids.includes('midnight-velvet'));
  assert.ok(ids.includes('matcha-puff'));
  assert.ok(ids.includes('sakura-mochi'));
  assert.ok(ids.includes('cloud-sky'));
  assert.ok(ids.includes('studio-cyclorama'));
  assert.ok(ids.includes('cozy-desk'));
  assert.ok(ids.includes('live-ar-view'));
});
